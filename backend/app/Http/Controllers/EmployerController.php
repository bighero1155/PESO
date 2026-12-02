<?php

namespace App\Http\Controllers;

use App\Models\Application;
use App\Models\Company;
use App\Models\Job;
use App\Models\User;
use App\Services\EmployerEventService;
use App\Services\EmployerService;
use App\Services\JobApplicantService as J;
use App\Services\RelayMailer;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Throwable;

/**
 * Everything an APPROVED employer does once signed in (full token, status checked
 * against the database on every request by the "employer:approved" middleware):
 * dashboard, own companies, own positions, hiring status, events (Job Fair / LRA / SRA).
 * Every lookup goes through company ownership.
 */
class EmployerController extends Controller
{
    private const NAME_TAKEN = 'This company name is already in use. If it is your company, please contact PESO Capiz to have it linked to your email.';
    private const DUPLICATE  = 'That position already exists for this company.';

    public function __construct(
        private EmployerService $employer,
        private EmployerEventService $events,
        private RelayMailer $relay
    )
    {
    }

    // ── Dashboard ─────────────────────────────────────────────────────────────

    // GET /api/employer/dashboard
    public function dashboard(Request $request): JsonResponse
    {
        return response()->json(['success' => true, 'dashboard' => $this->employer->build($request->user())]);
    }

    // ── Companies ─────────────────────────────────────────────────────────────

    // POST /api/employer/companies  { company, location, positions: [...] }
    // The company goes live right away: PESO approves the ACCOUNT, not each company.
    public function createCompany(Request $request): JsonResponse
    {
        $user = $request->user();

        $d = ['company' => J::clean($request->input('company')), 'location' => J::clean($request->input('location'))];
        $v = Validator::make($d, [
            'company'  => ['required', 'string', 'max:150'],
            'location' => ['required', 'string', 'max:100'],
        ], [
            'company.required'  => 'Company is required.',
            'location.required' => 'Location is required.',
        ]);
        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }

        $key = Company::keyFor($d['company']);
        if (mb_strlen($key) < 2) {
            J::refuse('Please enter a valid company name.');
        }

        $positions = $this->employer->list($request->input('positions'));

        // Where to post: Job Matching (default when the form doesn't say) and/or open events.
        $postJobs = filter_var($request->input('postJobs', true), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? true;
        $picks    = $this->events->cleanPicks($request->input('events'));
        if (! $postJobs && ! $picks) {
            J::refuse('Please choose where to post: Job Matching, or at least one event.');
        }
        $targets = $this->events->resolveTargets($user, $picks, $positions->count());

        // A name that anyone else already uses is refused, and the attempt is traced.
        if (Company::where('name_key', $key)->exists() || $this->events->nameUsedInEvents($d['company'])) {
            $this->employer->audit($user->email, 'company_create', $d['company'], 'blocked', 'name already used');
            J::refuse(self::NAME_TAKEN);
        }

        try {
            DB::transaction(function () use ($user, $d, $key, $positions, $postJobs, $targets) {
                // Serialise this employer's creations so two clicks can't pass the cap together.
                User::whereKey($user->getKey())->lockForUpdate()->first();

                if ($this->employer->createdCompanyCount($user) >= EmployerService::MAX_COMPANIES) {
                    J::refuse('You can have at most ' . EmployerService::MAX_COMPANIES . ' companies on one account. Please contact PESO Capiz to add more.');
                }

                $company = Company::create([
                    'name'          => $d['company'],
                    'name_key'      => $key,
                    'location'      => $d['location'],
                    'contact_email' => strtolower($user->email),
                    'owner_user_id' => $user->getKey(),
                    'self_created'  => true,
                ]);

                if ($postJobs) {
                    foreach ($positions as $p) {
                        Job::create($p + [
                            'company_id'     => $company->id,
                            'company'        => $company->name,
                            'location'       => $company->location,
                            'employer_email' => strtolower($user->email),
                            'is_active'      => true,
                        ]);
                    }
                }

                foreach ($targets as $event) {
                    $this->events->addNewCompanyPositions($event, $company, $positions, $user);
                }
            });
        } catch (QueryException $e) {
            if ($this->isDuplicateKey($e)) {
                $this->employer->audit($user->email, 'company_create', $d['company'], 'blocked', 'name taken at the same moment');
                J::refuse(self::NAME_TAKEN);
            }
            throw $e;
        }

        $this->employer->audit($user->email, 'company_create', $d['company'], 'ok', $positions->count() . ' position(s)'
            . ($postJobs ? ', jobs' : '') . ($targets->isNotEmpty() ? ', ' . $targets->count() . ' event(s)' : ''));

        return response()->json(['success' => true, 'count' => $positions->count(), 'dashboard' => $this->employer->build($user)], 201);
    }

    // ── Positions ─────────────────────────────────────────────────────────────

    // POST /api/employer/jobs/add-positions  { companyId, positions: [...] }
    public function addPositions(Request $request): JsonResponse
    {
        $user    = $request->user();
        $company = $this->ownedCompany($user, J::clean($request->input('companyId')));

        $new   = $this->employer->list($request->input('positions'));
        $taken = $company->jobs()->pluck('position')->map(fn ($p) => mb_strtolower($p))->all();

        foreach ($new as $p) {
            if (in_array(mb_strtolower($p['position']), $taken, true)) {
                J::refuse("\"{$p['position']}\" already exists for {$company->name}. Edit it instead.");
            }
        }

        try {
            DB::transaction(function () use ($new, $company, $user) {
                foreach ($new as $p) {
                    Job::create($p + [
                        'company_id'     => $company->id,
                        'company'        => $company->name,
                        'location'       => (string) $company->location,
                        'employer_email' => strtolower($user->email),
                        'is_active'      => true,
                    ]);
                }
            });
        } catch (QueryException $e) {
            $this->refuseIfDuplicate($e);
            throw $e;
        }

        return response()->json(['success' => true, 'count' => $new->count(), 'dashboard' => $this->employer->build($user)], 201);
    }

    // PUT /api/employer/jobs/{id}  { position, minEducationRank, requiredSkills, description, expiresOn }
    public function updateJob(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $job  = $this->ownedJob($user, $id);

        $p = $this->employer->clean($request->all(), $job->expiresOnString());

        $dupe = Job::where('company_id', $job->company_id)
            ->where('id', '!=', $job->id)
            ->whereRaw('LOWER(position) = ?', [mb_strtolower($p['position'])])
            ->exists();
        if ($dupe) {
            J::refuse("\"{$p['position']}\" already exists for {$job->company}.");
        }

        try {
            $job->update($p);
        } catch (QueryException $e) {
            $this->refuseIfDuplicate($e);
            throw $e;
        }

        return response()->json(['success' => true, 'dashboard' => $this->employer->build($user)]);
    }

    // PATCH /api/employer/jobs/{id}/active  { active: true|false }
    public function setJobActive(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $job  = $this->ownedJob($user, $id);

        // A missing value must NOT switch the job off.
        $raw    = $request->input('active');
        $active = is_bool($raw) ? $raw : match (strtolower(trim((string) (is_scalar($raw) ? $raw : '')))) {
            'true', '1'  => true,
            'false', '0' => false,
            default      => null,
        };
        if ($active === null) {
            J::refuse('Please say whether the position should be active.');
        }

        $job->update(['is_active' => $active]);

        return response()->json(['success' => true, 'dashboard' => $this->employer->build($user)]);
    }

    // ── Applications (hiring status + private note) ───────────────────────────

    // PATCH /api/employer/applications/{id}/status  { status, note?, notify? }
    // Any status can change to any other.
    public function setApplicationStatus(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        $app = Application::with(['applicant', 'job'])->find($id);

        // job_listings has a `company` text column (the name) that shadows the company() relation,
        // so look the company up by id instead of reading $job->company.
        $company = $app?->job?->company_id ? Company::find($app->job->company_id) : null;

        // Same answer for "does not exist" and "not yours".
        if (! $app || ! $company || (string) $company->owner_user_id !== (string) $user->getKey() || ! $app->applicant) {
            J::refuse('That application was not found.', 404);
        }

        $status = J::clean($request->input('status'));
        if (! in_array($status, EmployerService::HIRE_STATUSES, true)) {
            J::refuse('Please choose a status.');
        }

        $note = J::clean($request->input('note'));
        if (mb_strlen($note) > 300) {
            J::refuse('Note is too long (maximum 300 characters).');
        }

        $notify  = filter_var($request->input('notify', true), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? true;
        $changed = $app->hire_status !== $status;

        $app->update([
            'hire_status'            => $status,
            'employer_note'          => $note !== '' ? $note : null,
            'hire_status_updated_at' => now(),
            'hire_status_updated_by' => strtolower($user->email),
        ]);

        $this->employer->audit($user->email, 'application_status', (string) $app->id, 'ok', "{$app->position}: $status");

        // Email the applicant only on a REAL change to Interview / Hired / Not selected, after the response.
        // The private note is never part of the email.
        if ($changed && $notify && $status !== 'New') {
            $a        = $app->applicant;
            $to       = $a->email;
            $fullName = trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->middle_name} {$a->last_name}") ?? '');
            $co       = $company->name;
            $pos      = $app->position;

            app()->terminating(function () use ($to, $fullName, $co, $pos, $status) {
                try {
                    $res = $this->relay->sendApplicantStatus($to, $fullName, $co, $pos, $status);
                    if (! ($res['success'] ?? false)) {
                        Log::warning('[Employer] Applicant status email not sent: ' . ($res['error'] ?? 'unknown'));
                    }
                } catch (Throwable $e) {
                    Log::error('[Employer] Applicant status email failed: ' . $e->getMessage());
                }
            });
        }

        return response()->json(['success' => true, 'dashboard' => $this->employer->build($user)]);
    }

    // ── Events (Job Fair / LRA / SRA) ─────────────────────────────────────────
    // The dashboard only carries a registrant COUNT; the read-only list is fetched on demand (eventRegistrants).

    // POST /api/employer/events/join  { kind, eventId, company, position, minEducationRank, requiredSkills, description }
    public function eventJoin(Request $request): JsonResponse
    {
        $user = $request->user();
        [$kind, $eventId, $company] = $this->eventTarget($request);

        $this->events->join($user, $kind, $eventId, $company, $this->employer->clean($request->all()));
        $this->employer->audit($user->email, 'event_join', $eventId, 'ok', $company);

        return response()->json(['success' => true, 'dashboard' => $this->employer->build($user)], 201);
    }

    // POST /api/employer/events/positions  { kind, eventId, company, position, ... }
    public function eventAddPosition(Request $request): JsonResponse
    {
        $user = $request->user();
        [$kind, $eventId, $company] = $this->eventTarget($request);

        $this->events->addPosition($user, $kind, $eventId, $company, $this->employer->clean($request->all()));

        return response()->json(['success' => true, 'dashboard' => $this->employer->build($user)], 201);
    }

    // PUT /api/employer/events/positions  { kind, eventId, company, originalPosition, position, ... }
    public function eventUpdatePosition(Request $request): JsonResponse
    {
        $user = $request->user();
        [$kind, $eventId, $company] = $this->eventTarget($request);

        $original = J::clean($request->input('originalPosition'));
        if ($original === '') {
            J::refuse('That position was not found.');
        }

        $this->events->updatePosition($user, $kind, $eventId, $company, $original, $this->employer->clean($request->all()));

        return response()->json(['success' => true, 'dashboard' => $this->employer->build($user)]);
    }

    // POST /api/employer/events/positions/remove  { kind, eventId, company, position }
    public function eventRemovePosition(Request $request): JsonResponse
    {
        $user = $request->user();
        [$kind, $eventId, $company] = $this->eventTarget($request);

        $position = J::clean($request->input('position'));
        if ($position === '') {
            J::refuse('That position was not found.');
        }

        $this->events->removePosition($user, $kind, $eventId, $company, $position);

        return response()->json(['success' => true, 'dashboard' => $this->employer->build($user)]);
    }

    // GET /api/employer/events/registrants?kind=fair&eventId=...   READ-ONLY, limited details
    public function eventRegistrants(Request $request): JsonResponse
    {
        $user    = $request->user();
        $kind    = J::clean($request->query('kind'));
        $eventId = J::clean($request->query('eventId'));
        if ($kind === '' || $eventId === '') {
            J::refuse('That event was not found.');
        }

        return response()->json([
            'success'     => true,
            'registrants' => $this->events->registrants($user, $kind, $eventId),
        ]);
    }

    /** @return array{0: string, 1: string, 2: string} kind, event id, company name */
    private function eventTarget(Request $request): array
    {
        $kind    = J::clean($request->input('kind'));
        $eventId = J::clean($request->input('eventId'));
        $company = J::clean($request->input('company'));

        if ($kind === '' || $eventId === '' || $company === '') {
            J::refuse('That event was not found.');
        }

        return [$kind, $eventId, $company];
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function ownedCompany(User $user, string $id): Company
    {
        return Company::where('id', $id)->where('owner_user_id', $user->getKey())->first()
            ?? J::refuse('Company not found.', 404);
    }

    private function ownedJob(User $user, string $id): Job
    {
        return Job::where('id', $id)
            ->whereHas('company', fn ($q) => $q->where('owner_user_id', $user->getKey()))
            ->first()
            ?? J::refuse('That position was not found.', 404);
    }

    private function isDuplicateKey(QueryException $e): bool
    {
        return in_array((string) $e->getCode(), ['23000', '23505'], true);
    }

    private function refuseIfDuplicate(QueryException $e): void
    {
        if ($this->isDuplicateKey($e)) {
            J::refuse(self::DUPLICATE);
        }
    }
}