<?php

namespace App\Http\Controllers;

use App\Models\Applicant;
use App\Models\Application;
use App\Models\Job;
use App\Services\JobApplicantService as J;
use App\Services\OtpService;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Applicant submission (replaces doPostJobs / doAddPositions / doUpdateDetails from Jobs.gs).
 * Every endpoint: clean input -> check OTP token (scope "jobs") -> validate -> do the work.
 */
class JobApplicantController extends Controller
{
    private const OTP_SCOPE = 'jobs';

    private const DUPLICATE_EMAIL_ERROR =
        'This email already has an application. Please verify your email again to see your past application and add new positions.';

    private const NOT_FOUND_ERROR =
        "We couldn't find your previous application. Please refresh the page and verify your email again.";

    private const CONSENT_ERROR = 'You must agree to the data privacy consent before submitting.';

    public function __construct(private OtpService $otp, private J $jobs)
    {
    }

    // ── POST /api/jobs/apply : NEW applicant ──────────────────────────────────
    public function apply(Request $request): JsonResponse
    {
        $d = $this->validated($this->guard($request), $this->applyRules(), $this->applyMessages(), function ($v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $d = $v->getData();

            $age = J::ageFrom($d['birthday']);
            if ($age < 0 || $age > 100) {
                $v->errors()->add('birthday', 'Please enter a valid birthday.');
            } elseif ($age < 18) {
                $v->errors()->add('birthday', 'You must be at least 18 years old to apply.');
            }

            if ($msg = J::employmentError($d)) {
                $v->errors()->add('employmentStatus', $msg);
            }

            if (in_array('Others', $d['languages'], true) && ($d['otherLanguage'] ?? '') === '') {
                $v->errors()->add('otherLanguage', 'Please specify your other language(s).');
            }
        });

        J::refuseEmployerEmail($d['email'] ?? '');

        $attrs = $this->applicantAttributes($d);

        // One email = one applicant. Existing emails use the returning flow.
        if (Applicant::where('email', $attrs['email'])->exists()) {
            J::refuse(self::DUPLICATE_EMAIL_ERROR);
        }

        // Jobs come from the database, never from the browser.
        $jobs = $this->resolveJobs($d['chosenJobIds'], $attrs['education_rank']);
        $attrs['skills'] = $this->requiredSkills($jobs, $d['skills'] ?? []);

        try {
            [$applicant, $applications] = DB::transaction(function () use ($attrs, $jobs) {
                $applicant = Applicant::create($attrs);

                return [$applicant, $this->createApplications($applicant, $jobs)];
            });
        } catch (QueryException $e) {
            if ($this->isDuplicate($e)) {   // double click: unique(email) is the lock
                J::refuse(self::DUPLICATE_EMAIL_ERROR);
            }
            throw $e;
        }

        $this->sendReferralsAfterResponse($applicant, $applications);

        // The frontend switches to "returning" mode with this, so a second
        // submit in the same visit goes through add-positions.
        return response()->json([
            'success'            => true,
            'returningApplicant' => $this->jobs->summary($applicant->fresh()),
        ]);
    }

    // ── POST /api/jobs/add-positions : RETURNING applicant ────────────────────
    public function addPositions(Request $request): JsonResponse
    {
        $d = $this->validated($this->guard($request), [
            'email'          => ['required', 'string', 'max:254'],
            'chosenJobIds'   => ['required', 'array', 'min:1', 'max:60'],
            'chosenJobIds.*' => ['string', 'max:100'],
            'skills'         => ['nullable', 'array', 'max:30'],
            'skills.*'       => ['string', 'max:80'],
            'consentGiven'   => ['accepted'],
        ], [
            'chosenJobIds.required' => 'Please select at least one position to apply for.',
            'chosenJobIds.min'      => 'Please select at least one position to apply for.',
            'chosenJobIds.max'      => 'Too many positions selected.',
            'skills.max'            => 'Too many skills selected.',
            'consentGiven.accepted' => self::CONSENT_ERROR,
        ]);

        J::refuseEmployerEmail($d['email'] ?? '');

        try {
            [$applicant, $applications] = DB::transaction(function () use ($d) {
                // Lock the applicant row so two requests can't add the same job.
                $applicant = Applicant::where('email', $d['email'])->lockForUpdate()->first();
                if (! $applicant) {
                    J::refuse(self::NOT_FOUND_ERROR);
                }

                // Education comes from the saved row, not from the browser.
                $jobs = $this->resolveJobs($d['chosenJobIds'], (int) $applicant->education_rank);

                $existing = $applicant->applications()->pluck('job_id')->all();
                foreach ($jobs as $job) {
                    if (in_array($job->id, $existing, true)) {
                        J::refuse("You've already applied to {$job->position} at {$job->company}.");
                    }
                }

                $newSkills = $this->requiredSkills($jobs, $d['skills'] ?? []);
                $applicant->skills = array_values(array_unique(array_merge($applicant->skills ?? [], $newSkills)));
                $applicant->save();

                return [$applicant, $this->createApplications($applicant, $jobs)];
            });
        } catch (QueryException $e) {
            if ($this->isDuplicate($e)) {
                J::refuse("You've already applied to one of the selected positions.");
            }
            throw $e;
        }

        $this->sendReferralsAfterResponse($applicant, $applications);

        return response()->json([
            'success'            => true,
            'returningApplicant' => $this->jobs->summary($applicant->fresh()),
        ]);
    }

    // ── POST /api/jobs/update-details : contact and/or resume only ────────────
    public function updateDetails(Request $request): JsonResponse
    {
        $d = $this->validated($this->guard($request), [
            'email'      => ['required', 'string', 'max:254'],
            'contact'    => ['nullable', 'string', 'max:20', J::pattern(J::PHONE_RE, 'Please enter a valid contact number.')],
            'resumeLink' => ['nullable', 'string', 'max:500', J::driveLink()],
        ], [], function ($v) {
            $d = $v->getData();
            if ($v->errors()->isEmpty() && ($d['contact'] ?? '') === '' && ($d['resumeLink'] ?? '') === '') {
                $v->errors()->add('contact', 'Enter a new contact number or resume link to update.');
            }
        });

        $applicant = Applicant::where('email', $d['email'])->first();
        if (! $applicant) {
            J::refuse(self::NOT_FOUND_ERROR);
        }

        if (! empty($d['contact'])) {
            $applicant->contact = $d['contact'];
        }
        if (! empty($d['resumeLink'])) {
            $applicant->resume_link = $d['resumeLink'];
        }
        $applicant->save();

        // Employers who already got the application are NOT emailed again.
        return response()->json([
            'success'            => true,
            'returningApplicant' => $this->jobs->summary($applicant->fresh()),
        ]);
    }

    // ── Emails ────────────────────────────────────────────────────────────────

    /**
     * Sends the employer + confirmation emails AFTER the response has gone out,
     * so the applicant is not kept waiting on the mail relay. sendReferrals()
     * never throws and records the result on each application.
     *
     * @param Collection<int, Application> $applications
     */
    private function sendReferralsAfterResponse(Applicant $applicant, Collection $applications): void
    {
        app()->terminating(fn () => $this->jobs->sendReferrals($applicant, $applications));
    }

    // ── Request guard + validation ────────────────────────────────────────────

    /** Cleans the body, then requires a valid OTP token (scope "jobs") for that email. */
    private function guard(Request $request): array
    {
        $data  = J::cleanInput($request->all());
        $token = $data['verificationToken'] ?? null;

        if (! $this->otp->isVerifiedToken((string) ($data['email'] ?? ''), self::OTP_SCOPE, is_string($token) ? $token : null)) {
            J::refuse(J::NO_VERIFY_MESSAGE, 401);
        }

        return $data;
    }

    /** Validates and answers with the FIRST error only (the frontend shows one message). */
    private function validated(array $data, array $rules, array $messages = [], ?\Closure $after = null): array
    {
        $validator = Validator::make($data, $rules, $messages);

        if ($after) {
            $validator->after($after);
        }
        if ($validator->fails()) {
            J::refuse($validator->errors()->first());
        }

        return $validator->validated();
    }

    private function applyRules(): array
    {
        $name = fn (string $label) => J::pattern(J::NAME_RE, "$label contains invalid characters.");

        return [
            'email'      => ['required', 'string', 'max:254', J::pattern(J::EMAIL_RE, 'Please enter a valid email address.')],
            'firstName'  => ['required', 'string', 'max:60', $name('First name')],
            'middleName' => ['nullable', 'string', 'max:60', $name('Middle name')],
            'lastName'   => ['required', 'string', 'max:60', $name('Last name')],
            'contact'    => ['required', 'string', 'max:20', J::pattern(J::PHONE_RE, 'Please enter a valid contact number.')],
            'address'    => ['required', 'string', 'max:300'],
            'birthday'   => ['required', 'date_format:Y-m-d'],

            'gender'            => ['required', Rule::in(J::GENDER)],
            'civilStatus'       => ['required', Rule::in(J::CIVIL)],
            'hasDisability'     => ['required', Rule::in(J::DISABILITY)],
            'disabilityDetails' => ['nullable', 'string', 'max:300'],
            'employmentStatus'  => ['required', Rule::in(J::EMPLOYMENT)],
            'ofwStatus'         => ['required', Rule::in(J::YES_NO)],
            'fourPsBeneficiary' => ['required', Rule::in(J::YES_NO)],

            // Detailed employment rules run in J::employmentError().
            'employmentType'         => ['nullable', 'string', 'max:50'],
            'employmentTypeDetail'   => ['nullable', 'string', 'max:' . J::MAX_FREE_TEXT_CHARS],
            'monthsLookingForWork'   => ['nullable', 'string', 'max:10'],
            'unemployedReason'       => ['nullable', 'string', 'max:60'],
            'unemployedReasonDetail' => ['nullable', 'string', 'max:' . J::MAX_FREE_TEXT_CHARS],

            'preferredOccupation'   => ['required', 'string', 'max:100'],
            'preferredWorkLocation' => ['required', 'string', 'max:100'],

            'languages'     => ['required', 'array', 'min:1', 'max:15'],
            'languages.*'   => ['string', 'max:40', Rule::in(J::LANGUAGES)],
            'otherLanguage' => ['nullable', 'string', 'max:40'],

            'school'     => ['required', 'string', 'max:150'],
            'degree'     => ['required', 'string', 'max:150'],
            'education'  => ['required', 'integer', 'between:1,8'],
            'resumeLink' => ['required', 'string', 'max:500', J::driveLink()],

            'skills'         => ['nullable', 'array', 'max:30'],
            'skills.*'       => ['string', 'max:80'],
            'chosenJobIds'   => ['required', 'array', 'min:1', 'max:60'],
            'chosenJobIds.*' => ['string', 'max:100'],

            'consentGiven' => ['accepted'],
        ];
    }

    private function applyMessages(): array
    {
        return [
            'birthday.date_format'  => 'Please enter a valid birthday.',
            'languages.required'    => 'Please select at least one language.',
            'languages.min'         => 'Please select at least one language.',
            'languages.*.in'        => 'A selected language is not valid.',
            'education.required'    => 'Educational attainment is required.',
            'education.integer'     => 'Educational attainment is required.',
            'education.between'     => 'Educational attainment is required.',
            'chosenJobIds.required' => 'Please select at least one position to apply for.',
            'chosenJobIds.min'      => 'Please select at least one position to apply for.',
            'chosenJobIds.max'      => 'Too many positions selected.',
            'skills.max'            => 'Too many skills selected.',
            'consentGiven.accepted' => self::CONSENT_ERROR,
        ];
    }

    /** Columns for the applicants table. Only the answers for the chosen status are kept. */
    private function applicantAttributes(array $d): array
    {
        $employed   = $d['employmentStatus'] === 'Employed';
        $unemployed = $d['employmentStatus'] === 'Unemployed';

        $empNeedsDetail   = $employed && in_array($d['employmentType'] ?? '', J::EMPLOYED_NEEDS_DETAIL, true);
        $unempNeedsDetail = $unemployed && in_array($d['unemployedReason'] ?? '', J::UNEMPLOYED_NEEDS_DETAIL, true);

        return [
            'email'          => $d['email'],
            'first_name'     => $d['firstName'],
            'middle_name'    => $d['middleName'] ?? '',
            'last_name'      => $d['lastName'],
            'contact'        => $d['contact'],
            'address'        => $d['address'],
            'birthday'       => $d['birthday'],
            'gender'         => $d['gender'],
            'civil_status'   => $d['civilStatus'],
            'has_disability' => $d['hasDisability'],
            'disability_details' => $d['hasDisability'] === 'Yes' ? (($d['disabilityDetails'] ?? '') ?: null) : null,

            'employment_status'       => $d['employmentStatus'],
            'employment_type'         => $employed ? $d['employmentType'] : null,
            'employment_type_detail'  => $empNeedsDetail ? $d['employmentTypeDetail'] : null,
            'months_looking_for_work' => $unemployed ? (int) $d['monthsLookingForWork'] : null,
            'unemployed_reason'        => $unemployed ? $d['unemployedReason'] : null,
            'unemployed_reason_detail' => $unempNeedsDetail ? $d['unemployedReasonDetail'] : null,

            'ofw_status'              => $d['ofwStatus'],
            'four_ps_beneficiary'     => $d['fourPsBeneficiary'],
            'preferred_occupation'    => $d['preferredOccupation'],
            'preferred_work_location' => $d['preferredWorkLocation'],
            'languages'      => array_values($d['languages']),
            'other_language' => in_array('Others', $d['languages'], true) ? $d['otherLanguage'] : null,
            'school'         => $d['school'],
            'degree'         => $d['degree'],
            'education_rank' => (int) $d['education'],
            'resume_link'    => $d['resumeLink'],
            'consent_given_at' => now(),
        ];
    }

    // ── Job helpers ───────────────────────────────────────────────────────────

    /**
     * Every chosen job must exist, be switched on, not be past its expiry date,
     * and be within the applicant's education.
     *
     * @return Collection<int, Job>
     */
    private function resolveJobs(array $ids, int $educationRank): Collection
    {
        $found = Job::whereIn('id', $ids)->get()->keyBy('id');
        $out   = collect();

        foreach ($ids as $id) {
            $job = $found->get($id);

            if (! $job || ! $job->is_active) {
                J::refuse('One or more of the selected positions is no longer available. Please refresh the page and try again.');
            }
            if ($job->isExpired()) {
                J::refuse("Applications for {$job->position} at {$job->company} have closed. Please refresh the page and remove it from your selection.");
            }
            if ($educationRank < (int) $job->min_education_rank) {
                J::refuse("You don't meet the education requirement for {$job->position} at {$job->company}.");
            }

            $out->push($job);
        }

        return $out;
    }

    /**
     * Every skill a chosen job requires must be ticked. Returns only skills that
     * belong to the chosen jobs.
     *
     * @return list<string>
     */
    private function requiredSkills(Collection $jobs, array $ticked): array
    {
        $wanted = [];

        foreach ($jobs as $job) {
            $missing = [];

            foreach (($job->required_skills ?? []) as $raw) {
                $skill = J::clean($raw);
                if ($skill === '') {
                    continue;
                }
                $wanted[$skill] = true;
                if (! in_array($skill, $ticked, true)) {
                    $missing[] = $skill;
                }
            }

            if ($missing) {
                J::refuse("Please confirm the required skills for {$job->position} at {$job->company}: " . implode(', ', $missing) . '.');
            }
        }

        return array_values(array_filter($ticked, fn ($s) => isset($wanted[$s])));
    }

    /** @return Collection<int, Application> */
    private function createApplications(Applicant $applicant, Collection $jobs): Collection
    {
        return $jobs->map(fn (Job $job) => $applicant->applications()->create([
            'job_id'          => $job->id,
            'company'         => $job->company,     // snapshots survive later renames
            'position'        => $job->position,
            'employer_email'  => $job->employer_email ?: null,
            'referral_status' => 'pending',
        ]))->values();
    }

    private function isDuplicate(QueryException $e): bool
    {
        // 23000 = MySQL integrity violation, 23505 = PostgreSQL unique violation.
        return in_array((string) $e->getCode(), ['23000', '23505'], true);
    }
}