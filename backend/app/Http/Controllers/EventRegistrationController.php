<?php

namespace App\Http\Controllers;

use App\Models\Applicant;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Services\JobApplicantService as J;
use App\Services\JobFairService;
use App\Services\OtpService;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Public pre-registration for ONE kind of event (Job Fair, LRA, SRA). Subclasses only say which kind.
 * People live in the shared `applicants` table; a registration is a row in
 * event_registrations. Every write needs an email token with this kind's OTP scope.
 */
abstract class EventRegistrationController extends Controller
{
    private const NOT_FOUND_ERROR =
        "We couldn't find your previous registration. Please refresh the page and verify your email again.";
    private const CONSENT_ERROR = 'You must agree to the data privacy consent before submitting.';

    /** 'fair' | 'lra' | 'sra' */
    abstract protected function kind(): string;

    /** Settings for this kind (names, JSON keys, OTP scope). See JobFairService::KINDS. */
    protected function cfg(string $key): string
    {
        return JobFairService::KINDS[$this->kind()][$key];
    }

    private function duplicateEmailError(): string
    {
        return 'This email already has a registration. Please verify your email again to see it and register for other '
            . $this->cfg('plural') . '.';
    }

    private function alreadyRegisteredError(): string
    {
        return "You're already registered for this " . $this->cfg('noun') . '.';
    }

    public function __construct(private OtpService $otp, private JobFairService $fairs)
    {
    }

    // ── GET /api/jobfairs ─────────────────────────────────────────────────────
    public function index(): JsonResponse
    {
        $fairs = Cache::remember(Event::PUBLIC_CACHE[$this->kind()], 60, function () {
            return Event::where('kind', $this->kind())
                ->where('is_active', true)
                ->with('positions')
                ->orderBy('event_date')
                ->get()
                ->map(fn (Event $e) => $this->fairs->publicFair($e))
                ->all();
        });

        return response()->json(['success' => true, $this->cfg('list') => $fairs]);
    }

    // ── POST /api/jobfairs/otp/send ───────────────────────────────────────────
    public function otpSend(Request $request): JsonResponse
    {
        $d     = J::cleanInput($request->only(['email', 'formLabel', 'turnstileToken']));
        $label = mb_substr(trim(str_replace(['<', '>'], '', (string) ($d['formLabel'] ?? ''))), 0, 80) ?: 'PESO Capiz';

        // Refuse an email that already has an account, before any code is emailed.
        J::refuseAccountEmail($d['email'] ?? '');

        $result = $this->otp->send(
            (string) ($d['email'] ?? ''),
            $this->cfg('scope'),
            $label,
            isset($d['turnstileToken']) && $d['turnstileToken'] !== '' ? (string) $d['turnstileToken'] : null,
            $request->ip()
        );

        return response()->json($result);
    }

    // ── POST /api/jobfairs/otp/verify ─────────────────────────────────────────
    // Same answer as /otp/verify: { success, token, returningApplicant }.
    public function otpVerify(Request $request): JsonResponse
    {
        $d      = J::cleanInput($request->only(['email', 'code']));
        $result = $this->otp->verify((string) ($d['email'] ?? ''), $this->cfg('scope'), (string) ($d['code'] ?? ''));

        if (! ($result['success'] ?? false)) {
            return response()->json($result);
        }

        // One person, one profile: anyone already in `applicants` (Jobs or any event) is "returning".
        $applicant = Applicant::where('email', $d['email'])->first();
        $result['returningApplicant'] = $applicant ? $this->fairs->summary($applicant, $this->kind()) : null;

        return response()->json($result);
    }

    // ── POST /api/jobfairs/register : NEW applicant ───────────────────────────
    public function register(Request $request): JsonResponse
    {
        $d = $this->validated($this->guard($request), $this->registerRules(), $this->registerMessages(), $this->profileChecks());

        J::refuseAccountEmail($d['email'] ?? '');

        $fair  = $this->openFair($d[$this->cfg('id')]);
        $attrs = $this->applicantAttributes($d);

        // One email = one applicant. Existing emails use the returning flow.
        if (Applicant::where('email', $attrs['email'])->exists()) {
            J::refuse($this->duplicateEmailError());
        }

        $positions = $this->fairs->matchPositions($fair, $d['selectedPositions'] ?? []);

        try {
            $applicant = DB::transaction(function () use ($attrs, $fair, $positions) {
                $applicant = Applicant::create($attrs);
                $this->createRegistration($fair, $applicant, $positions);

                return $applicant;
            });
        } catch (QueryException $e) {
            if ($this->isDuplicate($e)) {   // double click: unique(email) is the lock
                J::refuse($this->duplicateEmailError());
            }
            throw $e;
        }

        $emailError = $this->fairs->sendConfirmation($fair, $applicant, $positions);

        // So the page can treat them as a returning person right away (edit, register for another fair).
        return response()->json([
            'success'            => true,
            'emailError'         => $emailError,   // null = confirmation email sent
            'returningApplicant' => $this->fairs->summary($applicant->fresh(), $this->kind()),
        ]);
    }

    // ── POST /api/jobfairs/register-returning ─────────────────────────────────
    // A returning person sends the FULL form (email excluded from changes). Their saved
    // profile is updated, then they are registered for the fair unless they already are
    // (then it only saves the edits).
    public function registerReturning(Request $request): JsonResponse
    {
        $d = $this->validated($this->guard($request), $this->registerRules(), $this->registerMessages(), $this->profileChecks());

        J::refuseAccountEmail($d['email'] ?? '');

        $fair = Event::where('kind', $this->kind())->with('positions')->find($d[$this->cfg('id')]);
        if (! $fair || ! $fair->is_active) {
            J::refuse('This ' . $this->cfg('noun') . ' is no longer available. Please refresh the page and choose again.');
        }

        $attrs = $this->applicantAttributes($d);
        unset($attrs['email']);                       // the email never changes here

        $alreadyRegistered = false;
        $positions         = collect();

        try {
            $applicant = DB::transaction(function () use ($d, $fair, $attrs, &$alreadyRegistered, &$positions) {
                // Lock the applicant row so two requests can't register the same fair twice.
                $applicant = Applicant::where('email', $d['email'])->lockForUpdate()->first();
                if (! $applicant) {
                    J::refuse(self::NOT_FOUND_ERROR);
                }

                $alreadyRegistered = EventRegistration::where('event_id', $fair->id)
                    ->where('applicant_id', $applicant->id)->exists();

                if (! $alreadyRegistered && $fair->isClosed()) {
                    J::refuse('Registration for this ' . $this->cfg('noun') . ' has closed.');
                }

                $applicant->update($attrs);

                if (! $alreadyRegistered) {
                    $positions = $this->fairs->matchPositions($fair, $d['selectedPositions'] ?? []);
                    $this->createRegistration($fair, $applicant, $positions);
                }

                return $applicant;
            });
        } catch (QueryException $e) {
            if ($this->isDuplicate($e)) {
                J::refuse($this->alreadyRegisteredError());
            }
            throw $e;
        }

        $emailError = null;
        if (! $alreadyRegistered) {
            $emailError = $this->fairs->sendConfirmation($fair, $applicant, $positions);
        }

        return response()->json([
            'success'            => true,
            'alreadyRegistered'  => $alreadyRegistered,
            'emailError'         => $emailError,   // null = sent (or nothing to send)
            'returningApplicant' => $this->fairs->summary($applicant->fresh(), $this->kind()),
        ]);
    }

    // ── POST /api/jobfairs/update-details : contact and/or address ────────────
    // The profile is shared, so this also updates it for Jobs applications.
    public function updateDetails(Request $request): JsonResponse
    {
        $d = $this->validated($this->guard($request), [
            'email'   => ['required', 'string', 'max:254'],
            'contact' => ['nullable', 'string', 'max:30', $this->contactRule()],
            'address' => ['nullable', 'string', 'max:300', $this->noBrackets('Address')],
        ], [], function ($v) {
            $d = $v->getData();
            if ($v->errors()->isEmpty() && ($d['contact'] ?? '') === '' && ($d['address'] ?? '') === '') {
                $v->errors()->add('contact', 'Enter a new contact number or address to update.');
            }
        });

        $applicant = Applicant::where('email', $d['email'])->first();
        if (! $applicant) {
            J::refuse(self::NOT_FOUND_ERROR);
        }

        if (! empty($d['contact'])) {
            $applicant->contact = $d['contact'];
        }
        if (! empty($d['address'])) {
            $applicant->address = $d['address'];
        }
        $applicant->save();

        return response()->json([
            'success'            => true,
            'returningApplicant' => $this->fairs->summary($applicant->fresh(), $this->kind()),
        ]);
    }

    // ── Guard + validation ────────────────────────────────────────────────────

    /** Cleans the body, then requires a valid OTP token (this kind's OTP scope) for that email. */
    private function guard(Request $request): array
    {
        $data  = J::cleanInput($request->all());
        $token = $data['verificationToken'] ?? null;

        if (! $this->otp->isVerifiedToken((string) ($data['email'] ?? ''), $this->cfg('scope'), is_string($token) ? $token : null)) {
            J::refuse(J::NO_VERIFY_MESSAGE, 401);
        }

        return $data;
    }

    /** Validates and answers with the FIRST error only. */
    private function validated(array $data, array $rules, array $messages = [], ?Closure $after = null): array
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

    /** Age, employment and language rules shared by register and register-returning. */
    private function profileChecks(): Closure
    {
        return function ($v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $d = $v->getData();

            $age = J::ageFrom($d['birthday']);
            if ($age < 0) {
                $v->errors()->add('birthday', "Birthday can't be in the future.");
            } elseif ($age < JobFairService::MIN_AGE) {
                $v->errors()->add('birthday', 'Applicants must be at least ' . JobFairService::MIN_AGE . ' years old.');
            } elseif ($age > JobFairService::MAX_AGE) {
                $v->errors()->add('birthday', 'Please check your birthday.');
            }

            if ($msg = J::employmentError($d)) {
                $v->errors()->add('employmentStatus', $msg);
            }
            if (in_array('Others', $d['languages'], true) && ($d['otherLanguage'] ?? '') === '') {
                $v->errors()->add('otherLanguage', 'Please specify your other language(s).');
            }

            foreach (['employmentTypeDetail', 'unemployedReasonDetail'] as $k) {
                if (preg_match('/[<>]/', (string) ($d[$k] ?? ''))) {
                    $v->errors()->add($k, 'Details contain characters that are not allowed.');
                }
            }
        };
    }

    private function registerRules(): array
    {
        $name = fn (string $label) => function (string $attr, mixed $v, Closure $fail) use ($label) {
            $v = (string) $v;
            // "N/A" is accepted (middle name). Otherwise: a letter, no digits/symbols.
            if (strtoupper($v) === 'N/A') {
                return;
            }
            if (! preg_match('/\p{L}/u', $v) || ! preg_match(J::NAME_RE, $v)) {
                $fail("$label contains characters that are not allowed.");
            }
        };
        $nb = fn (string $label) => $this->noBrackets($label);

        return [
            $this->cfg('id')     => ['required', 'string', 'max:100'],
            'selectedPositions' => ['nullable', 'array', 'max:60'],
            'selectedPositions.*' => ['string', 'max:400'],

            'email'      => ['required', 'string', 'max:200', J::pattern(J::EMAIL_RE, 'Please enter a valid email address.')],
            'firstName'  => ['required', 'string', 'max:60', $name('First name')],
            'middleName' => ['required', 'string', 'max:60', $name('Middle name')],
            'lastName'   => ['required', 'string', 'max:60', $name('Last name')],
            'contact'    => ['required', 'string', 'max:30', $this->contactRule()],
            'address'    => ['required', 'string', 'max:300', $nb('Address')],
            'birthday'   => ['required', 'date_format:Y-m-d'],

            'gender'            => ['required', Rule::in(J::GENDER)],
            'civilStatus'       => ['required', Rule::in(J::CIVIL)],
            'hasDisability'     => ['required', Rule::in(J::DISABILITY)],
            'disabilityDetails' => ['nullable', 'string', 'max:300', $nb('Disability details')],
            'employmentStatus'  => ['required', Rule::in(J::EMPLOYMENT)],
            'ofwStatus'         => ['required', Rule::in(J::YES_NO)],
            'fourPsBeneficiary' => ['required', Rule::in(J::YES_NO)],

            // Detailed employment rules run in J::employmentError().
            'employmentType'         => ['nullable', 'string', 'max:50'],
            'employmentTypeDetail'   => ['nullable', 'string', 'max:' . J::MAX_FREE_TEXT_CHARS],
            'monthsLookingForWork'   => ['nullable', 'string', 'max:10'],
            'unemployedReason'       => ['nullable', 'string', 'max:60'],
            'unemployedReasonDetail' => ['nullable', 'string', 'max:' . J::MAX_FREE_TEXT_CHARS],

            'educationalAttainment' => ['required', Rule::in(array_values(J::EDUCATION))],
            'school'                => ['required', 'string', 'max:150', $nb('School')],
            'degree'                => ['required', 'string', 'max:150', $nb('Course / degree')],
            'preferredOccupation'   => ['required', 'string', 'max:300', $nb('Preferred occupation')],
            'preferredWorkLocation' => ['required', 'string', 'max:200', $nb('Preferred work location')],

            'languages'     => ['required', 'array', 'min:1', 'max:15'],
            'languages.*'   => ['string', 'max:40', Rule::in(J::LANGUAGES)],
            'otherLanguage' => ['nullable', 'string', 'max:40', $nb('Other language')],

            'consentGiven' => ['accepted'],
        ];
    }

    private function registerMessages(): array
    {
        return [
            'birthday.date_format'         => 'Please enter a valid birthday.',
            'languages.required'           => "Please select at least one language you're proficient in.",
            'languages.min'                => "Please select at least one language you're proficient in.",
            'languages.*.in'               => 'Please choose languages from the list.',
            'educationalAttainment.in'     => 'Please choose a valid option for: Educational attainment.',
            'educationalAttainment.required' => 'Educational attainment is required.',
            'consentGiven.accepted'        => self::CONSENT_ERROR,
        ];
    }

    /** Digits, + ( ) - . and spaces; 7 to 15 digits. */
    private function contactRule(): Closure
    {
        return function (string $attr, mixed $v, Closure $fail) {
            $v      = (string) $v;
            $digits = strlen(preg_replace('/\D/', '', $v) ?? '');

            if (! preg_match('/^[0-9+()\-.\s]+$/', $v) || $digits < 7 || $digits > 15) {
                $fail('Please enter a valid contact number.');
            }
        };
    }

    private function noBrackets(string $label): Closure
    {
        return function (string $attr, mixed $v, Closure $fail) use ($label) {
            if (preg_match('/[<>]/', (string) $v)) {
                $fail("$label contains characters that are not allowed.");
            }
        };
    }

    /** Columns for the shared applicants table. Only the answers for the chosen status are kept. */
    private function applicantAttributes(array $d): array
    {
        $employed   = $d['employmentStatus'] === 'Employed';
        $unemployed = $d['employmentStatus'] === 'Unemployed';

        $empNeedsDetail   = $employed && in_array($d['employmentType'] ?? '', J::EMPLOYED_NEEDS_DETAIL, true);
        $unempNeedsDetail = $unemployed && in_array($d['unemployedReason'] ?? '', J::UNEMPLOYED_NEEDS_DETAIL, true);

        return [
            'email'          => $d['email'],
            'first_name'     => $d['firstName'],
            'middle_name'    => $d['middleName'],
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
            'education_rank' => (int) array_search($d['educationalAttainment'], J::EDUCATION, true),
            'consent_given_at' => now(),
            // resume_link and skills stay empty: the fair form does not ask for them.
        ];
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** The fair must exist, be a job fair, be switched on and not past its deadline. */
    private function openFair(string $id): Event
    {
        $fair = Event::where('kind', $this->kind())->with('positions')->find($id);

        if (! $fair || ! $fair->is_active) {
            J::refuse('This ' . $this->cfg('noun') . ' is no longer available. Please refresh the page and choose again.');
        }
        if ($fair->isClosed()) {
            J::refuse('Registration for this ' . $this->cfg('noun') . ' has closed.');
        }

        return $fair;
    }

    private function createRegistration(Event $fair, Applicant $applicant, $positions): EventRegistration
    {
        $reg = EventRegistration::create(['event_id' => $fair->id, 'applicant_id' => $applicant->id]);

        foreach ($positions as $p) {
            $reg->positions()->create([
                'event_position_id' => $p->id,
                'company'           => $p->company,
                'position'          => $p->position,
            ]);
        }

        return $reg;
    }

    private function isDuplicate(QueryException $e): bool
    {
        return in_array((string) $e->getCode(), ['23000', '23505'], true);
    }
}