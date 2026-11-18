<?php

namespace App\Http\Controllers;

use App\Models\Job;
use App\Services\JobApplicantService as J;
use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Admin job management. Routes are behind auth:sanctum + EnsureAdmin, except
 * publicIndex() (GET /api/jobs, the open positions for the applicant form).
 * Answers { success, error } like the rest of the Jobs API.
 */
class JobAdminController extends Controller
{
    private const MAX_POSITIONS_PER_SAVE = 20;
    private const DUPLICATE_ERROR = 'That company and position already exist.';

    // ── GET /api/jobs : PUBLIC list of open positions ─────────────────────────
    public function publicIndex(): JsonResponse
    {
        $jobs = Cache::remember(Job::PUBLIC_CACHE_KEY, 60, fn () => Job::open()
            ->orderBy('company')
            ->orderBy('position')
            ->get()
            ->map(fn ($j) => $j->toPublicArray())
            ->values()
            ->all());

        return response()->json(['success' => true, 'jobs' => $jobs]);
    }

    // ── GET /api/admin/jobs : every job, with employer email ──────────────────
    public function index(): JsonResponse
    {
        $jobs = Job::withCount('applications')
            ->orderBy('company')->orderBy('position')
            ->get()
            ->map(fn ($j) => $this->adminArray($j))
            ->values();

        return response()->json(['success' => true, 'jobs' => $jobs, 'total' => $jobs->count()]);
    }

    // ── GET /api/admin/jobs/companies : picker for "add positions" ────────────
    public function companies(): JsonResponse
    {
        $companies = Job::orderBy('created_at')->get()
            ->groupBy(fn ($j) => mb_strtolower($j->company))
            ->map(fn ($g) => [
                'company'       => $g->first()->company,
                'location'      => $g->first()->location,
                'employerEmail' => (string) $g->first()->employer_email,
                'positions'     => $g->count(),
            ])
            ->sortBy('company', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();

        return response()->json(['success' => true, 'companies' => $companies]);
    }

    // ── POST /api/admin/jobs : new company with 1–20 positions ────────────────
    public function store(Request $request): JsonResponse
    {
        $shared    = $this->sharedFields($request->all());
        $positions = $this->positionList($request->input('positions'), $request->all());

        if (Job::whereRaw('LOWER(company) = ?', [mb_strtolower($shared['company'])])->exists()) {
            J::refuse("{$shared['company']} already exists. Use \"Add positions\" on that company instead.");
        }

        try {
            $created = DB::transaction(fn () => $positions->map(
                fn (array $p) => Job::create($shared + $p + ['is_active' => true])
            ));
        } catch (QueryException $e) {
            $this->refuseIfDuplicate($e);
            throw $e;
        }

        return response()->json([
            'success' => true,
            'ids'     => $created->pluck('id')->values(),
            'count'   => $created->count(),
        ], 201);
    }

    // ── POST /api/admin/jobs/add-positions : add to an existing company ───────
    public function addPositions(Request $request): JsonResponse
    {
        $company = J::clean($request->input('company'));
        if ($company === '') {
            J::refuse('Please choose a company.');
        }

        $existing = Job::whereRaw('LOWER(company) = ?', [mb_strtolower($company)])->orderBy('created_at')->get();
        if ($existing->isEmpty()) {
            J::refuse('Company not found.', 404);
        }
        $base = $existing->first();

        $positions = $this->positionList($request->input('positions'), []);
        $taken     = $existing->map(fn ($j) => mb_strtolower($j->position))->all();

        foreach ($positions as $p) {
            if (in_array(mb_strtolower($p['position']), $taken, true)) {
                J::refuse("\"{$p['position']}\" already exists for {$base->company}. Edit or re-activate it instead.");
            }
        }

        try {
            $created = DB::transaction(fn () => $positions->map(fn (array $p) => Job::create($p + [
                'company'        => $base->company,
                'location'       => $base->location,
                'salary_range'   => $base->salary_range,
                'min_age'        => $base->min_age,
                'max_age'        => $base->max_age,
                'employer_email' => $base->employer_email,
                'is_active'      => true,
            ])));
        } catch (QueryException $e) {
            $this->refuseIfDuplicate($e);
            throw $e;
        }

        return response()->json([
            'success' => true,
            'ids'     => $created->pluck('id')->values(),
            'count'   => $created->count(),
        ], 201);
    }

    // ── PUT /api/admin/jobs/{id} : edit one position ──────────────────────────
    // Company / location / employer email are company-level: changing them here
    // also updates the company's other positions so they never drift apart.
    public function update(Request $request, string $id): JsonResponse
    {
        $job = Job::find($id) ?? J::refuse('Job not found.', 404);

        $data   = $request->all();
        $shared = $this->sharedFields($data);
        $src    = (is_array($data['positions'] ?? null) && ! empty($data['positions'][0]) && is_array($data['positions'][0]))
            ? $data['positions'][0]
            : $data;

        // An old expiry date that is left unchanged must still save.
        $p = $this->cleanPosition($src, $job->expiresOnString());

        $oldCompany     = $job->company;
        $companyChanged = mb_strtolower($oldCompany) !== mb_strtolower($shared['company']);

        if ($companyChanged && Job::whereRaw('LOWER(company) = ?', [mb_strtolower($shared['company'])])->exists()) {
            J::refuse("{$shared['company']} already exists. Add positions to that company instead.");
        }

        $dupe = Job::whereRaw('LOWER(company) = ?', [mb_strtolower($shared['company'])])
            ->whereRaw('LOWER(position) = ?', [mb_strtolower($p['position'])])
            ->where('id', '!=', $job->id)
            ->exists();
        if ($dupe) {
            J::refuse("\"{$p['position']}\" already exists for {$shared['company']}.");
        }

        try {
            DB::transaction(function () use ($job, $shared, $p, $oldCompany) {
                $job->update($shared + $p);

                Job::whereRaw('LOWER(company) = ?', [mb_strtolower($oldCompany)])
                    ->where('id', '!=', $job->id)
                    ->update($shared);   // bulk update: no model events
            });
        } catch (QueryException $e) {
            $this->refuseIfDuplicate($e);
            throw $e;
        }

        Cache::forget(Job::PUBLIC_CACHE_KEY);

        return response()->json(['success' => true, 'job' => $this->adminArray($job->fresh()->loadCount('applications'))]);
    }

    // ── PATCH /api/admin/jobs/{id}/active : switch on / off ───────────────────
    public function setActive(Request $request, string $id): JsonResponse
    {
        $job = Job::find($id) ?? J::refuse('Job not found.', 404);

        // A missing value must NOT switch the job off.
        $raw    = $request->input('active');
        $active = is_bool($raw) ? $raw : match (strtolower(trim((string) (is_scalar($raw) ? $raw : '')))) {
            'true', '1'  => true,
            'false', '0' => false,
            default      => null,
        };
        if ($active === null) {
            J::refuse('Please say whether the job should be active.');
        }

        $job->update(['is_active' => $active]);

        return response()->json(['success' => true, 'job' => $this->adminArray($job->fresh()->loadCount('applications'))]);
    }

    // ── Cleaning / validation ─────────────────────────────────────────────────

    private function refuseIfDuplicate(QueryException $e): void
    {
        // 23000 = MySQL integrity violation, 23505 = PostgreSQL unique violation.
        if (in_array((string) $e->getCode(), ['23000', '23505'], true)) {
            J::refuse(self::DUPLICATE_ERROR);
        }
    }

    /** Company, location, employer email. */
    private function sharedFields(array $data): array
    {
        $d = [
            'company'       => J::clean($data['company'] ?? ''),
            'location'      => J::clean($data['location'] ?? ''),
            'employerEmail' => J::clean($data['employerEmail'] ?? ''),
        ];

        $v = Validator::make($d, [
            'company'       => ['required', 'string', 'max:150'],
            'location'      => ['required', 'string', 'max:100'],
            'employerEmail' => ['required', 'string', 'max:254', J::pattern(J::EMAIL_RE, 'A valid employer email is required.')],
        ], [
            'company.required'       => 'Company is required.',
            'location.required'      => 'Location is required.',
            'employerEmail.required' => 'A valid employer email is required.',
        ]);
        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }

        return [
            'company'        => $d['company'],
            'location'       => $d['location'],
            'employer_email' => strtolower($d['employerEmail']),
        ];
    }

    /**
     * 1–20 cleaned positions, no duplicate names (case-insensitive).
     * $fallback is used when "positions" is missing (a single flat position).
     *
     * @return Collection<int, array>
     */
    private function positionList(mixed $raw, array $fallback): Collection
    {
        $list = is_array($raw) ? array_values($raw) : ($fallback ? [$fallback] : []);

        if (! $list) {
            J::refuse('Please add at least one position.');
        }
        if (count($list) > self::MAX_POSITIONS_PER_SAVE) {
            J::refuse('Please add at most ' . self::MAX_POSITIONS_PER_SAVE . ' positions at a time.');
        }

        $out  = collect();
        $seen = [];
        foreach ($list as $i => $item) {
            $n = $i + 1;
            try {
                $p = $this->cleanPosition(is_array($item) ? $item : []);
            } catch (HttpResponseException $e) {
                $msg = json_decode($e->getResponse()->getContent(), true)['error'] ?? 'Invalid position.';
                J::refuse("Position $n: $msg");
            }

            $key = mb_strtolower($p['position']);
            if (isset($seen[$key])) {
                J::refuse("Position \"{$p['position']}\" is listed more than once.");
            }
            $seen[$key] = true;
            $out->push($p);
        }

        return $out;
    }

    /** One position's columns. Expiry is optional (blank = never) and open through the end of that day (Manila). */
    private function cleanPosition(array $p, ?string $existingExpiry = null): array
    {
        $skills = $p['requiredSkills'] ?? [];
        if (is_string($skills)) {
            $skills = preg_split('/\r?\n/', $skills) ?: [];
        }
        $skills = is_array($skills)
            ? array_values(array_unique(array_filter(array_map(fn ($s) => J::clean($s), $skills), fn ($s) => $s !== '')))
            : [];

        $desc = $p['description'] ?? '';
        $desc = is_string($desc) ? trim($desc) : '';

        $d = [
            'position'         => J::clean($p['position'] ?? ''),
            'minEducationRank' => $p['minEducationRank'] ?? null,
            'description'      => $desc,
            'expiresOn'        => J::clean($p['expiresOn'] ?? ''),
            'skills'           => $skills,
        ];

        $v = Validator::make($d, [
            'position'         => ['required', 'string', 'max:150'],
            'minEducationRank' => ['required', 'integer', Rule::in(array_keys(J::EDUCATION))],
            'description'      => ['nullable', 'string', 'max:2000'],
            'skills'           => ['array', 'max:30'],
            'skills.*'         => ['string', 'max:80'],
        ], [
            'position.required'         => 'Position is required.',
            'minEducationRank.required' => 'Please choose a minimum Educational Attainment.',
            'minEducationRank.integer'  => 'Please choose a minimum Educational Attainment.',
            'minEducationRank.in'       => 'Please choose a minimum Educational Attainment.',
            'description.max'           => 'Description is too long (maximum 2000 characters).',
            'skills.max'                => 'Too many required skills (maximum 30).',
            'skills.*.max'              => 'A required skill is too long (maximum 80 characters).',
        ]);
        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }

        $expires = null;
        if ($d['expiresOn'] !== '') {
            $dt = \DateTime::createFromFormat('!Y-m-d', $d['expiresOn']);
            if (! $dt || $dt->format('Y-m-d') !== $d['expiresOn']) {
                J::refuse('Expiry date is not valid.');
            }
            $unchanged = $existingExpiry !== null && $existingExpiry === $d['expiresOn'];
            if (! $unchanged && $d['expiresOn'] < now('Asia/Manila')->toDateString()) {
                J::refuse("The expiry date can't be in the past.");
            }
            $expires = $d['expiresOn'];
        }

        return [
            'position'           => $d['position'],
            'min_education_rank' => (int) $d['minEducationRank'],
            'required_skills'    => $skills,
            'description'        => $desc !== '' ? $desc : null,
            'expires_on'         => $expires,
        ];
    }

    /** Admin shape: the public fields plus everything the dashboard table needs. */
    private function adminArray($j): array
    {
        return $j->toPublicArray() + [
            'employerEmail'    => (string) $j->employer_email,
            'active'           => (bool) $j->is_active,
            'expired'          => $j->isExpired(),
            'open'             => $j->isOpen(),
            'applicationCount' => (int) ($j->applications_count ?? $j->applications()->count()),
            'createdAt'        => $j->created_at?->timezone('Asia/Manila')->toDateTimeString(),
        ];
    }
}