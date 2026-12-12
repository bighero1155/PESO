<?php

namespace App\Http\Controllers;

use App\Models\Applicant;
use App\Models\Application;
use App\Models\AuditLog;
use App\Services\EmployerService;
use App\Services\JobApplicantService as J;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Admin view of applicants + applications (replaces the Referral&Placement
 * tab of the Master Dashboard). Routes are behind auth:sanctum + EnsureAdmin.
 * Filters (all optional): search, education (1-8), employment, job_id,
 * referral_status, hire_status, from / to (YYYY-MM-DD, Manila time).
 */
class ApplicantAdminController extends Controller
{
    private const EXPORT_PURPOSES = [
        'DOLE / regional office report',
        'Employer request',
        'Internal review / planning',
        'Referral or placement follow-up',
        'Other',
    ];

    /** "Applied through" filter: Job Matching, or an event kind. */
    private const SOURCES = ['jobs', 'fair', 'lra', 'sra'];
    private const KIND_LABEL = ['fair' => 'Job Fair', 'lra' => 'LRA', 'sra' => 'SRA'];

    /** Everything the list, the View window and the CSV show (one query per relation, no N+1). */
    private const WITH = ['applications', 'eventRegistrations.event', 'eventRegistrations.positions'];

    public function __construct(private J $jobs)
    {
    }

    // ── GET /api/admin/applicants ─────────────────────────────────────────────
    public function index(Request $request): JsonResponse
    {
        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $page = $this->filtered($request)->with(self::WITH)->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'success'    => true,
            'applicants' => $page->getCollection()->map(fn ($a) => $this->listArray($a))->values(),
            'total'      => $page->total(),
            'page'       => $page->currentPage(),
            'lastPage'   => $page->lastPage(),
        ]);
    }

    // ── GET /api/admin/applicants/{id} ────────────────────────────────────────
    public function show(int $id): JsonResponse
    {
        $a = Applicant::with(self::WITH)->find($id) ?? J::refuse('Applicant not found.', 404);

        return response()->json(['success' => true, 'applicant' => $this->fullArray($a)]);
    }

    // ── DELETE /api/admin/applicants/{id} : permanent deletion ────────────────
    // Removes the applicant row for good. The database also deletes, by cascade, their job
    // applications, event registrations (Job Fair / LRA / SRA) and the positions picked there.
    // Nothing is kept: the audit log only records WHO deleted WHICH id, not the person's details.
    public function destroy(Request $request, int $id): JsonResponse
    {
        $a = Applicant::find($id) ?? J::refuse('Applicant not found. It may have been deleted already.', 404);

        $applications  = $a->applications()->count();
        $registrations = DB::table('event_registrations')->where('applicant_id', $a->id)->count();

        DB::transaction(fn () => $a->delete());

        AuditLog::create([
            'actor'  => mb_substr((string) ($request->user()->username ?: $request->user()->email), 0, 100),
            'action' => 'applicant_delete',
            'target' => "applicant #{$id}",
            'status' => 'ok',
            'detail' => "permanently deleted with {$applications} job application(s) and {$registrations} event registration(s)",
        ]);

        return response()->json(['success' => true]);
    }

    // ── GET /api/admin/applicants/stats : numbers for the dashboard ───────────
    public function stats(Request $request): JsonResponse
    {
        $base  = $this->filtered($request);
        $count = fn (string $col) => (clone $base)
            ->select($col, DB::raw('COUNT(*) as n'))->groupBy($col)->pluck('n', $col)->all();

        $education = [];
        foreach ($count('education_rank') as $rank => $n) {
            $education[J::EDUCATION[(int) $rank] ?? "Rank $rank"] = (int) $n;
        }

        $apps = Application::whereIn('applicant_id', (clone $base)->select('applicants.id'));

        $positions = (clone $apps)
            ->select('company', 'position', DB::raw('COUNT(*) as n'))
            ->groupBy('company', 'position')->orderByDesc('n')->limit(10)->get()
            ->map(fn ($r) => ['label' => "{$r->company} - {$r->position}", 'count' => (int) $r->n])
            ->values();

        $referrals = (clone $apps)
            ->select('referral_status', DB::raw('COUNT(*) as n'))
            ->groupBy('referral_status')->pluck('n', 'referral_status')->all();

        // Employer hiring status per application; anything unknown / empty counts as "New".
        $hiring = array_fill_keys(EmployerService::HIRE_STATUSES, 0);
        foreach ((clone $apps)->select('hire_status', DB::raw('COUNT(*) as n'))->groupBy('hire_status')->get() as $r) {
            $key = in_array($r->hire_status, EmployerService::HIRE_STATUSES, true) ? $r->hire_status : 'New';
            $hiring[$key] += (int) $r->n;
        }

        // Age groups and per-day counts are worked out in PHP (Manila time).
        $groups = ['15-19' => [15, 19], '20-24' => [20, 24], '25-34' => [25, 34], '35-44' => [35, 44],
                   '45-54' => [45, 54], '55-64' => [55, 64], '65 and above' => [65, 200]];
        $ages  = array_fill_keys(array_keys($groups), 0);
        $byDay = [];

        foreach ((clone $base)->get(['birthday', 'created_at']) as $r) {
            $age = $r->birthday ? $r->birthday->age : null;
            foreach ($groups as $label => [$lo, $hi]) {
                if ($age !== null && $age >= $lo && $age <= $hi) {
                    $ages[$label]++;
                    break;
                }
            }
            $day = $r->created_at?->copy()->timezone('Asia/Manila')->toDateString();
            if ($day) {
                $byDay[$day] = ($byDay[$day] ?? 0) + 1;
            }
        }
        ksort($byDay);

        $employment = $count('employment_status');

        return response()->json([
            'success' => true,
            'stats'   => [
                'total'               => (clone $base)->count(),
                'unemployed'          => (int) ($employment['Unemployed'] ?? 0),
                'returning'           => (clone $base)->has('applications', '>', 1)->count(),
                'applications'        => (clone $apps)->count(),
                'byEmployment'        => $employment,
                'byGender'            => $count('gender'),
                'byEducation'         => $education,
                'byAgeGroup'          => $ages,
                'ofw'                 => (clone $base)->where('ofw_status', 'Yes')->count(),
                'fourPs'              => (clone $base)->where('four_ps_beneficiary', 'Yes')->count(),
                'pwd'                 => (clone $base)->where('has_disability', 'Yes')->count(),
                'topPositions'        => $positions,
                'referralStatus'      => $referrals,
                'hireStatus'          => $hiring,
                'byDay'               => $byDay,
            ],
        ]);
    }

    // ── POST /api/admin/applications/{id}/retry-referral ──────────────────────
    // Re-sends the employer email for a "failed" or "no-employer" application.
    public function retryReferral(int $id): JsonResponse
    {
        $app = Application::with(['applicant', 'job'])->find($id) ?? J::refuse('Application not found.', 404);

        if (! in_array($app->referral_status, ['failed', 'no-employer'], true)) {
            J::refuse('Only failed referrals can be retried.');
        }

        $this->jobs->retryEmployer($app);
        $app->refresh();

        return response()->json([
            'success' => $app->referral_status === 'sent',
            'status'  => $app->referral_status,
            'error'   => $app->referral_status === 'sent' ? null
                : ($app->referral_status === 'no-employer'
                    ? 'This job has no valid employer email. Edit the job and add one, then retry.'
                    : 'The email still could not be sent: ' . ($app->referral_error ?? 'unknown error')),
        ]);
    }

    // ── GET /api/admin/applicants/export : CSV, purpose required + logged ─────
    public function export(Request $request): StreamedResponse|JsonResponse
    {
        $purpose = trim($request->string('purpose')->toString());
        if (! in_array($purpose, self::EXPORT_PURPOSES, true)) {
            J::refuse('Please choose the purpose of this download.');
        }
        if ($purpose === 'Other') {
            $detail = mb_substr(trim($request->string('purpose_detail')->toString()), 0, 100);
            if ($detail === '') {
                J::refuse('Please specify the purpose of this download.');
            }
            $purpose = "Other: $detail";
        }

        $q     = $this->filtered($request)->with(self::WITH);
        $rows  = (clone $q)->count();
        $stamp = now('Asia/Manila')->format('Y-m-d');

        AuditLog::create([
            'actor'  => mb_substr((string) ($request->user()->username ?: $request->user()->email), 0, 100),
            'action' => 'export_csv',
            'target' => 'applicants',
            'status' => 'ok',
            'detail' => "purpose: $purpose | rows: $rows | filters: " . json_encode($request->only(
                ['search', 'education', 'employment', 'job_id', 'referral_status', 'hire_status', 'source', 'from', 'to']
            )),
        ]);

        $headers = ['Submitted', 'First Name', 'Middle Name', 'Last Name', 'Email', 'Contact', 'Address', 'Birthday',
            'Gender', 'Civil Status', 'Has Disability', 'Disability Details', 'Employment Status', 'Employment Type',
            'Employment Details', 'Months Looking For Work', 'Unemployed Reason', 'Unemployed Details', 'OFW Status',
            '4Ps Beneficiary', 'Preferred Occupation', 'Preferred Work Location', 'Languages', 'School',
            'Degree / Course', 'Educational Attainment', 'Skills', 'Positions Applied For', 'Resume Link', 'Event Registrations'];

        return response()->streamDownload(function () use ($q, $headers) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");   // BOM so Excel reads Ñ correctly
            fputcsv($out, $headers);

            $q->chunkById(500, function ($chunk) use ($out) {
                foreach ($chunk as $a) {
                    fputcsv($out, array_map(fn ($v) => $this->cell($v), [
                        $a->created_at?->copy()->timezone('Asia/Manila')->format('Y-m-d H:i'),
                        $a->first_name, $a->middle_name, $a->last_name, $a->email,
                    ]) + [5 => $this->cell($a->contact, true)] + array_map(fn ($v) => $this->cell($v), [
                        6 => $a->address,
                        7 => $a->birthday?->toDateString(),
                        8 => $a->gender, 9 => $a->civil_status, 10 => $a->has_disability, 11 => $a->disability_details,
                        12 => $a->employment_status, 13 => $a->employment_type, 14 => $a->employment_type_detail,
                        15 => $a->months_looking_for_work, 16 => $a->unemployed_reason, 17 => $a->unemployed_reason_detail,
                        18 => $a->ofw_status, 19 => $a->four_ps_beneficiary,
                        20 => $a->preferred_occupation, 21 => $a->preferred_work_location,
                        22 => implode(', ', $a->languages ?? []) . ($a->other_language ? " ({$a->other_language})" : ''),
                        23 => $a->school, 24 => $a->degree,
                        25 => J::EDUCATION[(int) $a->education_rank] ?? '',
                        26 => implode(', ', $a->skills ?? []),
                        27 => $a->applications->map(fn ($x) => "{$x->company} - {$x->position} ({$this->hireStatus($x)})")->implode(', '),
                        28 => $a->resume_link,
                        29 => $this->registrationsText($a),
                    ]));
                }
            });

            fclose($out);
        }, "Applicants_{$stamp}.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function filtered(Request $r): Builder
    {
        $q = Applicant::query();

        $s = trim($r->string('search')->toString());
        if ($s !== '') {
            $like = '%' . addcslashes($s, '%_\\') . '%';
            $q->where(function ($w) use ($like) {
                $w->whereRaw("CONCAT_WS(' ', first_name, middle_name, last_name) LIKE ?", [$like])
                  ->orWhere('email', 'like', $like)
                  ->orWhereHas('applications', fn ($a) => $a->where('position', 'like', $like)->orWhere('company', 'like', $like))
                  ->orWhereHas('eventRegistrations.positions', fn ($p) => $p->where('position', 'like', $like)->orWhere('company', 'like', $like));
            });
        }

        if ($edu = (int) $r->input('education')) {
            $q->where('education_rank', $edu);
        }
        if (($emp = $r->string('employment')->toString()) !== '') {
            $q->where('employment_status', $emp);
        }
        if (($job = $r->string('job_id')->toString()) !== '') {
            $q->whereHas('applications', fn ($a) => $a->where('job_id', $job));
        }
        if (($st = $r->string('referral_status')->toString()) !== '') {
            $q->whereHas('applications', fn ($a) => $a->where('referral_status', $st));
        }
        if (($hs = $r->string('hire_status')->toString()) !== '' && in_array($hs, EmployerService::HIRE_STATUSES, true)) {
            $q->whereHas('applications', fn ($a) => $hs === 'New'
                ? $a->where(fn ($w) => $w->where('hire_status', 'New')->orWhereNull('hire_status'))
                : $a->where('hire_status', $hs));
        }
        if (($src = $r->string('source')->toString()) !== '' && in_array($src, self::SOURCES, true)) {
            $src === 'jobs'
                ? $q->whereHas('applications')
                : $q->whereHas('eventRegistrations.event', fn ($e) => $e->where('kind', $src));
        }
        if ($from = $this->day($r->input('from'))) {
            $q->where('created_at', '>=', $from);
        }
        if ($to = $this->day($r->input('to'), true)) {
            $q->where('created_at', '<=', $to);
        }

        return $q;
    }

    /** A Manila calendar day as a Carbon in the app timezone (what created_at is stored in). */
    private function day(mixed $v, bool $end = false): ?Carbon
    {
        if (! is_string($v) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
            return null;
        }
        $d = Carbon::createFromFormat('!Y-m-d', $v, 'Asia/Manila');

        return ($end ? $d->endOfDay() : $d->startOfDay())->setTimezone(config('app.timezone'));
    }

    /** One CSV cell. Text starting with = + - @ is neutralised; phone numbers keep their leading zero in Excel. */
    private function cell(mixed $v, bool $phone = false): string
    {
        $s = is_scalar($v) ? (string) $v : '';
        if ($phone && $s !== '' && strlen($s) <= 30 && preg_match('/^[+0-9][0-9 ()+\-]*$/', $s)) {
            return '="' . $s . '"';
        }

        return preg_match('/^[=+\-@\t\r]/', $s) ? "'" . $s : $s;
    }

    private function name(Applicant $a): string
    {
        return trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->middle_name} {$a->last_name}") ?? '');
    }

    private function applicationsArray(Applicant $a): array
    {
        return $a->applications->map(fn ($x) => [
            'id'             => $x->id,
            'jobId'          => $x->job_id,
            'company'        => $x->company,
            'position'       => $x->position,
            'status'         => $x->referral_status,
            'error'          => $x->referral_error,
            'referredAt'     => $x->referred_at?->timezone('Asia/Manila')->toDateTimeString(),
            'appliedAt'      => $x->created_at?->timezone('Asia/Manila')->toDateTimeString(),
            'hireStatus'     => $this->hireStatus($x),
            'employerNote'   => $x->employer_note,
            'hireUpdatedAt'  => $x->hire_status_updated_at?->copy()->timezone('Asia/Manila')->toDateTimeString(),
            'hireUpdatedBy'  => $x->hire_status_updated_by,
        ])->values()->all();
    }

    /** Job Fair / LRA / SRA registrations, newest event first. Events have no hiring status (employers only see a read-only list). */
    private function registrationsArray(Applicant $a): array
    {
        $today = now('Asia/Manila')->toDateString();

        return $a->eventRegistrations
            ->filter(fn ($r) => $r->event !== null)
            ->sortByDesc(fn ($r) => $r->event->event_date?->toDateString() ?? '')
            ->map(fn ($r) => [
                'id'           => $r->id,
                'kind'         => $r->event->kind,
                'kindLabel'    => self::KIND_LABEL[$r->event->kind] ?? 'Event',
                'eventName'    => $r->event->name,
                'eventDate'    => $r->event->event_date?->toDateString(),
                'past'         => $r->event->event_date !== null && $r->event->event_date->toDateString() < $today,
                'registeredAt' => $r->created_at?->copy()->timezone('Asia/Manila')->toDateTimeString(),
                'positions'    => $r->positions->map(fn ($p) => ['company' => $p->company, 'position' => $p->position])->values()->all(),
            ])->values()->all();
    }

    /** CSV cell: "LRA - Name (2026-12-30): Position @ Company, ..." for each registration. */
    private function registrationsText(Applicant $a): string
    {
        return collect($this->registrationsArray($a))->map(function ($r) {
            $pos = collect($r['positions'])->map(fn ($p) => "{$p['position']} @ {$p['company']}")->implode(', ');

            return "{$r['kindLabel']} - {$r['eventName']} ({$r['eventDate']}): " . ($pos !== '' ? $pos : 'Registered - no position chosen');
        })->implode(' | ');
    }

    /** The employer's hiring status for one application (New / Interview / Hired / Not selected). */
    private function hireStatus(Application $x): string
    {
        return in_array($x->hire_status, EmployerService::HIRE_STATUSES, true) ? $x->hire_status : 'New';
    }

    private function listArray(Applicant $a): array
    {
        return [
            'id'               => $a->id,
            'submittedAt'      => $a->created_at?->timezone('Asia/Manila')->toDateTimeString(),
            'name'             => $this->name($a),
            'email'            => $a->email,
            'contact'          => $a->contact,
            'education'        => J::EDUCATION[(int) $a->education_rank] ?? '',
            'employmentStatus' => $a->employment_status,
            'resumeLink'       => $a->resume_link,
            'applications'     => $this->applicationsArray($a),
            'registrations'    => $this->registrationsArray($a),
        ];
    }

    private function fullArray(Applicant $a): array
    {
        return $this->listArray($a) + [
            'firstName' => $a->first_name, 'middleName' => $a->middle_name, 'lastName' => $a->last_name,
            'address' => $a->address, 'birthday' => $a->birthday?->toDateString(),
            'gender' => $a->gender, 'civilStatus' => $a->civil_status,
            'hasDisability' => $a->has_disability, 'disabilityDetails' => $a->disability_details,
            'employmentType' => $a->employment_type, 'employmentTypeDetail' => $a->employment_type_detail,
            'monthsLookingForWork' => $a->months_looking_for_work,
            'unemployedReason' => $a->unemployed_reason, 'unemployedReasonDetail' => $a->unemployed_reason_detail,
            'ofwStatus' => $a->ofw_status, 'fourPsBeneficiary' => $a->four_ps_beneficiary,
            'preferredOccupation' => $a->preferred_occupation, 'preferredWorkLocation' => $a->preferred_work_location,
            'languages' => $a->languages ?? [], 'otherLanguage' => $a->other_language,
            'school' => $a->school, 'degree' => $a->degree, 'skills' => $a->skills ?? [],
            'consentGivenAt' => $a->consent_given_at?->timezone('Asia/Manila')->toDateTimeString(),
        ];
    }
}