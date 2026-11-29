<?php

namespace App\Http\Controllers;

use App\Models\Applicant;
use App\Services\JobApplicantService as J;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Admin: edit an applicant's saved profile, including adding or changing the resume link
 * and skills. Lives inside the EnsureRole:admin + EnsureAdmin route group.
 * The page reloads the applicant afterwards (GET /admin/applicants/{id}).
 */
class ApplicantEditController extends Controller
{
    private const MIN_AGE = 15;
    private const MAX_AGE = 100;

    public function update(Request $request, int $id): JsonResponse
    {
        $applicant = Applicant::find($id);
        if (! $applicant) {
            J::refuse('Applicant not found.', 404);
        }

        $v = Validator::make(J::cleanInput($request->all()), $this->rules($id));
        $v->after(function ($v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $d = $v->getData();

            $age = J::ageFrom($d['birthday']);
            if ($age < 0) {
                $v->errors()->add('birthday', "Birthday can't be in the future.");
            } elseif ($age < self::MIN_AGE) {
                $v->errors()->add('birthday', 'Applicants must be at least ' . self::MIN_AGE . ' years old.');
            } elseif ($age > self::MAX_AGE) {
                $v->errors()->add('birthday', 'Please check the birthday.');
            }

            if ($msg = J::employmentError($d)) {
                $v->errors()->add('employmentStatus', $msg);
            }
            if (in_array('Others', $d['languages'], true) && ($d['otherLanguage'] ?? '') === '') {
                $v->errors()->add('otherLanguage', 'Please specify the other language(s).');
            }
            foreach (['employmentTypeDetail', 'unemployedReasonDetail'] as $k) {
                if (preg_match('/[<>]/', (string) ($d[$k] ?? ''))) {
                    $v->errors()->add($k, 'Details contain characters that are not allowed.');
                }
            }
        });
        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }
        $d = $v->validated();

        $applicant->update($this->columns($d));

        // No audit table in Laravel yet: at least leave a trace in the log (who, which applicant, which fields).
        Log::info('[Admin] Applicant edited', [
            'admin'     => $request->user()?->getAuthIdentifier(),
            'applicant' => $applicant->id,
            'fields'    => array_keys($applicant->getChanges()),
        ]);

        return response()->json(['success' => true]);
    }

    private function rules(int $id): array
    {
        $name = fn (string $label) => function (string $attr, mixed $v, Closure $fail) use ($label) {
            $v = (string) $v;
            if (strtoupper($v) === 'N/A') {
                return;
            }
            if (! preg_match('/\p{L}/u', $v) || ! preg_match(J::NAME_RE, $v)) {
                $fail("$label contains characters that are not allowed.");
            }
        };
        $nb = fn (string $label) => function (string $attr, mixed $v, Closure $fail) use ($label) {
            if (preg_match('/[<>]/', (string) $v)) {
                $fail("$label contains characters that are not allowed.");
            }
        };

        return [
            'firstName'  => ['required', 'string', 'max:60', $name('First name')],
            'middleName' => ['required', 'string', 'max:60', $name('Middle name')],
            'lastName'   => ['required', 'string', 'max:60', $name('Last name')],
            'email'      => [
                'required', 'string', 'max:200',
                J::pattern(J::EMAIL_RE, 'Please enter a valid email address.'),
                Rule::unique('applicants', 'email')->ignore($id),
            ],
            'contact'    => ['required', 'string', 'max:30', function (string $a, mixed $v, Closure $fail) {
                $digits = strlen(preg_replace('/\D/', '', (string) $v) ?? '');
                if (! preg_match('/^[0-9+()\-.\s]+$/', (string) $v) || $digits < 7 || $digits > 15) {
                    $fail('Please enter a valid contact number.');
                }
            }],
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

            'skills'   => ['nullable', 'array', 'max:30'],
            'skills.*' => ['string', 'max:80'],

            // Empty = no resume. Otherwise a Google Drive link, same rule as the Jobs form.
            'resumeLink' => ['nullable', 'string', 'max:500', J::driveLink()],
        ];
    }

    private function columns(array $d): array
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
            'skills'         => array_values($d['skills'] ?? []),
            'resume_link'    => ($d['resumeLink'] ?? '') ?: null,
        ];
    }
}