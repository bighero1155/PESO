<?php

namespace App\Services;

use App\Models\Application;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\EmployerProfile;
use App\Models\Job;
use App\Models\User;
use App\Services\JobApplicantService as J;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Throwable;

/**
 * Everything the employer module needs besides the controllers:
 * account rules, claiming companies, position cleaning, the dashboard, audit.
 */
class EmployerService
{
    // ── Limits ────────────────────────────────────────────────────────────────
    public const MAX_COMPANIES     = 3;    // companies an employer may create themselves
    public const MAX_DOCUMENTS     = 6;
    public const MAX_PER_SAVE      = 20;   // positions per save
    public const PW_MIN            = 10;
    public const PW_MAX_BYTES      = 72;   // bcrypt's real limit is bytes, not characters
    public const APPROVED_TTL_HOURS = 8;
    public const PENDING_TTL_HOURS  = 1;

    public const HIRE_STATUSES = ['New', 'Interview', 'Hired', 'Not selected'];

    // ══ Account ═══════════════════════════════════════════════════════════════

    public function profileFor(User $user): EmployerProfile
    {
        return EmployerProfile::firstOrCreate(
            ['user_id' => $user->getKey()],
            ['position' => '', 'status' => 'pending']
        );
    }

    /** New password rule (registration, reset, change). Sign-in never calls this. Returns the password. */
    public function checkPassword(mixed $pw, string $email): string
    {
        $pw = is_string($pw) ? $pw : '';

        if (mb_strlen($pw) < self::PW_MIN) {
            J::refuse('Password must be at least ' . self::PW_MIN . ' characters.');
        }
        if (strlen($pw) > self::PW_MAX_BYTES) {
            J::refuse('Password is too long (maximum ' . self::PW_MAX_BYTES . ' bytes; some characters count as more than one).');
        }
        if (! preg_match('/[A-Z]/', $pw))          J::refuse('Password must include an uppercase letter.');
        if (! preg_match('/[a-z]/', $pw))          J::refuse('Password must include a lowercase letter.');
        if (! preg_match('/[0-9]/', $pw))          J::refuse('Password must include a number.');
        if (! preg_match('/[^A-Za-z0-9\s]/', $pw)) J::refuse('Password must include a special character, like ! @ # $ %.');

        $mail = strtolower(trim($email));
        $name = explode('@', $mail)[0];
        if ($mail !== '' && strtolower($pw) === $mail) {
            J::refuse("Password can't be the same as your email.");
        }
        if (strlen($name) >= 4 && str_contains(strtolower($pw), $name)) {
            J::refuse("Password can't contain your email name.");
        }

        return $pw;
    }

    /** PESO already linked this email to a company or a job (entered by an admin). */
    public function isKnownEmployer(string $email): bool
    {
        $e = strtolower(trim($email));
        if ($e === '') {
            return false;
        }

        return Company::whereRaw('LOWER(contact_email) = ?', [$e])->exists()
            || Job::whereRaw('LOWER(employer_email) = ?', [$e])->exists();
    }

    /** Gives this employer the admin-entered companies that carry their email. Returns how many. */
    public function claimLinked(User $user): int
    {
        $e = strtolower((string) $user->email);

        $viaJobs = Job::whereRaw('LOWER(employer_email) = ?', [$e])
            ->whereNotNull('company_id')
            ->pluck('company_id')
            ->unique()
            ->all();

        $ids = Company::whereNull('owner_user_id')
            ->where(function ($q) use ($e, $viaJobs) {
                $q->whereRaw('LOWER(contact_email) = ?', [$e]);
                if ($viaJobs) {
                    $q->orWhereIn('id', $viaJobs);
                }
            })
            ->pluck('id')
            ->all();

        if ($ids) {
            Company::whereIn('id', $ids)->update(['owner_user_id' => $user->getKey()]);
            $this->audit($user->email, 'company_claim', implode(',', $ids), 'ok', count($ids) . ' company(ies) claimed by matching email');
        }

        return count($ids);
    }

    /** Called when an admin saves a company for an email: if an approved employer already has that email, link it now. */
    public function claimForEmail(string $email): void
    {
        $user = User::where('email', strtolower(trim($email)))->where('role', 'employer')->first();
        if (! $user) {
            return;
        }

        $profile = EmployerProfile::where('user_id', $user->getKey())->first();
        if ($profile && $profile->status === 'approved') {
            $this->claimLinked($user);
        }
    }

    public function createdCompanyCount(User $user): int
    {
        return Company::where('owner_user_id', $user->getKey())->where('self_created', true)->count();
    }

    public function statusMessage(string $status, ?string $note = null): string
    {
        return match ($status) {
            'pending'  => 'Your account is waiting for approval from PESO Capiz. Please make sure your documents are added. We\'ll review them soon.',
            'rejected' => 'PESO Capiz could not approve your account.' . ($note ? " Reason: $note" : '') . ' You may add new documents to be reviewed again.',
            default    => 'This account is not active. Please contact PESO Capiz.',
        };
    }

    /** Approved = full token (8 h). Pending / rejected = limited token (1 h) that only works for documents and status. */
    public function issueToken(User $user, bool $approved): string
    {
        $token = $user->createToken(
            $approved ? 'employer' : 'employer-pending',
            [$approved ? 'employer' : 'employer:pending'],
            now()->addHours($approved ? self::APPROVED_TTL_HOURS : self::PENDING_TTL_HOURS)
        );

        return $token->plainTextToken;
    }

    public function userArray(User $user, EmployerProfile $profile): array
    {
        return [
            'email'      => $user->email,
            'firstName'  => $user->first_name,
            'middleName' => $user->middle_name,
            'lastName'   => $user->last_name,
            'position'   => $profile->position,
            'status'     => $profile->status,
        ];
    }

    /** One line in audit_logs. Never throws. */
    public function audit(string $actor, string $action, ?string $target, string $status, ?string $detail = null): void
    {
        try {
            AuditLog::create([
                'actor'  => mb_substr($actor, 0, 100),
                'action' => mb_substr($action, 0, 60),
                'target' => $target !== null ? mb_substr($target, 0, 100) : null,
                'status' => $status,
                'detail' => $detail !== null ? mb_substr($detail, 0, 300) : null,
            ]);
        } catch (Throwable) {
            // an audit problem must never break the request
        }
    }

    // ══ Positions (same rules as the admin's JobAdminController) ══════════════

    /** @return Collection<int, array> 1–20 cleaned positions, no duplicate names. */
    public function list(mixed $raw): Collection
    {
        $list = is_array($raw) ? array_values($raw) : [];

        if (! $list) {
            J::refuse('Please add at least one position.');
        }
        if (count($list) > self::MAX_PER_SAVE) {
            J::refuse('Please add at most ' . self::MAX_PER_SAVE . ' positions at a time.');
        }

        $out  = collect();
        $seen = [];
        foreach ($list as $i => $item) {
            try {
                $p = $this->clean(is_array($item) ? $item : []);
            } catch (HttpResponseException $e) {
                $msg = json_decode($e->getResponse()->getContent(), true)['error'] ?? 'Invalid position.';
                J::refuse('Position ' . ($i + 1) . ': ' . $msg);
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

    /** One position's columns. Expiry is optional (blank = never); an unchanged old date still saves. */
    public function clean(array $p, ?string $existingExpiry = null): array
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

    // ══ Dashboard (applicant data goes through explicit field lists only) ═════

    public function build(User $user): array
    {
        $companies = Company::where('owner_user_id', $user->getKey())
            ->with(['jobs' => fn ($q) => $q->orderBy('position'), 'jobs.applications.applicant'])
            ->orderBy('name')
            ->get();

        $created = $companies->where('self_created', true)->count();

        // Job Fair / LRA / SRA. A problem here must never break the jobs dashboard.
        $events = ['events' => [], 'joinableEvents' => [], 'joinCompanies' => [], 'createEvents' => [], 'eventsError' => ''];
        try {
            $events = app(EmployerEventService::class)->overview($user) + ['eventsError' => ''];
        } catch (Throwable $e) {
            report($e);
            $events['eventsError'] = 'Events could not be loaded right now. Please try again later.';
        }

        return [
            'companies' => $companies->map(fn (Company $c) => [
                'id'       => $c->id,
                'company'  => $c->name,
                'location' => (string) $c->location,
                'jobs'     => $c->jobs->map(fn (Job $j) => $this->jobArray($j))->values()->all(),
            ])->values()->all(),

            'companyCount'     => $companies->count(),
            'maxCompanies'     => self::MAX_COMPANIES,
            'canCreateCompany' => $created < self::MAX_COMPANIES,
        ] + $events;
    }

    private function jobArray(Job $j): array
    {
        $state = ! $j->is_active ? 'inactive' : ($j->isExpired() ? 'expired' : 'open');

        return [
            'id'               => $j->id,
            'company'          => $j->company,
            'position'         => $j->position,
            'location'         => (string) $j->location,
            'minEducationRank' => (int) $j->min_education_rank,
            'requiredSkills'   => $j->required_skills ?? [],
            'description'      => (string) $j->description,
            'expiresOn'        => $j->expiresOnString(),
            'active'           => (bool) $j->is_active,
            'state'            => $state,
            'applicants'       => $j->applications
                ->filter(fn (Application $a) => $a->applicant !== null)
                ->sortByDesc('created_at')
                ->map(fn (Application $a) => $this->applicantArray($a))
                ->values()
                ->all(),
        ];
    }

    /** Only what the applicant's consent covers. Birthday, disability, 4Ps, OFW and the rest are never sent. */
    private function applicantArray(Application $app): array
    {
        $a = $app->applicant;

        return [
            'applicationId' => $app->id,
            'name'          => trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->middle_name} {$a->last_name}") ?? ''),
            'email'         => $a->email,
            'contact'       => $a->contact,
            'address'       => $a->address,
            'education'     => J::EDUCATION[(int) $a->education_rank] ?? '',
            'resumeLink'    => $a->resume_link,
            'appliedOn'     => $app->created_at?->copy()->timezone('Asia/Manila')->toDateString(),
            'status'        => in_array($app->hire_status, self::HIRE_STATUSES, true) ? $app->hire_status : 'New',
            'note'          => (string) $app->employer_note,
        ];
    }
}