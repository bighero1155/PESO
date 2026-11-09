<?php

namespace App\Services;

use App\Models\Applicant;
use App\Models\Application;
use Closure;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

/**
 * Everything for the Jobs flow that is not HTTP:
 *   1. allowed values, regexes and small helpers (was the top of Jobs.gs)
 *   2. the "Welcome back" summary (buildApplicantSummary_)
 *   3. employer + applicant emails and referral status (notifyEmployersAndApplicant_)
 * Keep the lists in sync with Jobs.tsx.
 */
class JobApplicantService
{
    // ── 1. Rules ──────────────────────────────────────────────────────────────

    public const EDUCATION = [
        1 => 'Elementary Graduate',
        2 => 'High School Graduate',
        3 => 'Senior High School',
        4 => 'College Undergraduate',
        5 => 'College Graduate',
        6 => 'Post-Graduate',
        7 => 'Vocational (TESDA) Graduate',
        8 => 'ALS Graduate',
    ];

    public const GENDER     = ['Male', 'Female'];
    public const CIVIL      = ['Single', 'Married', 'Widowed', 'Separated', 'Divorced'];
    public const DISABILITY = ['None', 'Yes'];
    public const EMPLOYMENT = ['Employed', 'Unemployed'];
    public const YES_NO     = ['Yes', 'No'];
    public const LANGUAGES  = ['Filipino', 'English', 'Hiligaynon/Ilonggo', 'Cebuano', 'Others'];

    public const EMPLOYED_TYPES = [
        'Wage employed', 'Self-employed', 'Fisherman/Fisherfolk', 'Vendor/Retailer',
        'Home-based worker', 'Transport', 'Domestic worker', 'Freelancer',
        'Artisan/Craft worker', 'Other',
    ];
    public const EMPLOYED_NEEDS_DETAIL = ['Self-employed', 'Other'];

    public const UNEMPLOYED_ABROAD  = 'Terminated/Laid off (abroad)';
    public const UNEMPLOYED_REASONS = [
        'New entrant/Fresh graduate', 'Finished contract', 'Resigned', 'Retired',
        'Terminated/Laid off due to calamity', 'Terminated/Laid off (local)',
        'Terminated/Laid off (abroad)', 'Others',
    ];
    public const UNEMPLOYED_NEEDS_DETAIL = ['Terminated/Laid off (abroad)', 'Others'];

    public const MAX_FREE_TEXT_WORDS = 150;
    public const MAX_FREE_TEXT_CHARS = 1000;
    public const MIN_MONTHS = 0;
    public const MAX_MONTHS = 250;

    public const NAME_RE  = '/^[^0-9<>=@#$%^&*()\[\]{}|\\\\~"`;:?!+_]+$/u';
    public const PHONE_RE = '/^[+0-9][0-9 ()+\-]{6,19}$/';
    public const EMAIL_RE = '/^[^\s@,<>"\';]+@[^\s@,<>"\';]+\.[^\s@,<>"\';]+$/';

    public const NO_VERIFY_MESSAGE =
        'Your email verification has expired or is invalid. Please verify your email again.';

    /** Stop the request and answer { success:false, error }. */
    public static function refuse(string $message, int $status = 422): never
    {
        throw new HttpResponseException(
            response()->json(['success' => false, 'error' => $message], $status)
        );
    }

    /** Port of clean_(): strings/numbers only, control chars removed, whitespace collapsed, trimmed. */
    public static function clean(mixed $v): string
    {
        if (is_int($v) || is_float($v)) {
            $v = (string) $v;
        }
        if (! is_string($v)) {
            return '';
        }
        $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $v) ?? '';
        $v = preg_replace('/\s+/u', ' ', $v) ?? '';

        return trim($v);
    }

    /** Cleans a whole request body. Lists become de-duplicated lists of clean strings. */
    public static function cleanInput(array $input): array
    {
        $out = [];

        foreach ($input as $key => $value) {
            if (is_bool($value)) {
                $out[$key] = $value;
            } elseif (is_array($value)) {
                $items = [];
                foreach ($value as $item) {
                    $c = self::clean($item);
                    if ($c !== '') {
                        $items[] = $c;
                    }
                }
                $out[$key] = array_values(array_unique($items));
            } else {
                $out[$key] = self::clean($value);
            }
        }

        if (isset($out['email']) && is_string($out['email'])) {
            $out['email'] = strtolower($out['email']);
        }

        return $out;
    }

    /** Closure rule: value must match a regex. */
    public static function pattern(string $regex, string $message): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($regex, $message) {
            if (! is_string($value) || ! preg_match($regex, $value)) {
                $fail($message);
            }
        };
    }

    /** Closure rule: Google Drive / Docs link pointing at a real file or folder. */
    public static function driveLink(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) {
            if (! self::isDriveLink($value)) {
                $fail('Resume link must be a valid Google Drive link.');
            }
        };
    }

    public static function isDriveLink(mixed $s): bool
    {
        $s = is_string($s) ? $s : '';

        if (! preg_match('#^https://(drive|docs)\.google\.com/[^\s"\'<>]*$#i', $s)) {
            return false;
        }

        return (bool) (
            preg_match('#/d/[a-zA-Z0-9_-]{10,}#', $s) ||
            preg_match('#/folders/[a-zA-Z0-9_-]{10,}#', $s) ||
            preg_match('#[?&]id=[a-zA-Z0-9_-]{10,}#', $s)
        );
    }

    /** Whole years in Philippine time. Negative for a birthday in the future. */
    public static function ageFrom(string $birthday): int
    {
        $b   = Carbon::createFromFormat('!Y-m-d', $birthday, 'Asia/Manila');
        $now = now('Asia/Manila');

        $age = $now->year - $b->year;
        if ($now->month < $b->month || ($now->month === $b->month && $now->day < $b->day)) {
            $age--;
        }

        return $age;
    }

    public static function freeTextProblem(string $label, string $value, bool $required): ?string
    {
        if ($value === '') {
            return $required ? "$label is required." : null;
        }
        if (count(explode(' ', $value)) > self::MAX_FREE_TEXT_WORDS) {
            return "$label is too long (maximum " . self::MAX_FREE_TEXT_WORDS . ' words).';
        }
        if (mb_strlen($value) > self::MAX_FREE_TEXT_CHARS) {
            return "$label is too long (maximum " . self::MAX_FREE_TEXT_CHARS . ' characters).';
        }

        return null;
    }

    /** First problem with the Employed / Unemployed sub-questions, or null. */
    public static function employmentError(array $d): ?string
    {
        $status = $d['employmentStatus'] ?? '';

        if ($status === 'Employed') {
            $type = $d['employmentType'] ?? '';
            if ($type === '') {
                return 'Please select your type of employment.';
            }
            if (! in_array($type, self::EMPLOYED_TYPES, true)) {
                return 'The value for your type of employment is not valid.';
            }
            if (in_array($type, self::EMPLOYED_NEEDS_DETAIL, true)) {
                return self::freeTextProblem('Employment details', $d['employmentTypeDetail'] ?? '', true);
            }

            return null;
        }

        if ($status === 'Unemployed') {
            $months = $d['monthsLookingForWork'] ?? '';
            if ($months === '') {
                return 'Months looking for work is required.';
            }
            if (! preg_match('/^\d{1,3}$/', $months)) {
                return 'Months looking for work must be a whole number.';
            }
            if ((int) $months < self::MIN_MONTHS || (int) $months > self::MAX_MONTHS) {
                return 'Months looking for work must be between ' . self::MIN_MONTHS . ' and ' . self::MAX_MONTHS . '.';
            }

            $reason = $d['unemployedReason'] ?? '';
            if ($reason === '') {
                return 'Please select your reason for unemployment.';
            }
            if (! in_array($reason, self::UNEMPLOYED_REASONS, true)) {
                return 'The value for your reason for unemployment is not valid.';
            }
            if (in_array($reason, self::UNEMPLOYED_NEEDS_DETAIL, true)) {
                $label = $reason === self::UNEMPLOYED_ABROAD ? 'Country' : 'Reason details';

                return self::freeTextProblem($label, $d['unemployedReasonDetail'] ?? '', true);
            }
        }

        return null;
    }

    // ── 2. "Welcome back" summary ─────────────────────────────────────────────
    // Only return this to the verified owner of the email.

    public function summary(Applicant $applicant): array
    {
        $applications = $applicant->applications()->orderBy('id')->get();

        $name = trim(implode(' ', array_filter([
            trim((string) $applicant->first_name),
            trim((string) $applicant->middle_name),
            trim((string) $applicant->last_name),
        ])));

        return [
            'name'                => $name,
            'appliedOn'           => $applicant->created_at?->copy()->timezone('Asia/Manila')->toDateString() ?? '',
            'contactMasked'       => $this->maskContact((string) $applicant->contact),
            'resumeLink'          => (string) $applicant->resume_link,
            'education'           => self::EDUCATION[(int) $applicant->education_rank] ?? '',
            'preferredOccupation' => (string) $applicant->preferred_occupation,
            'positions'           => $applications->map(fn ($a) => [
                'label'  => $a->company . ' - ' . $a->position,
                'status' => in_array($a->referral_status, ['sent', 'failed', 'no-employer'], true)
                    ? $a->referral_status
                    : '',   // pending
            ])->values()->all(),
            'appliedJobIds'       => $applications->pluck('job_id')->values()->all(),
        ];
    }

    /** "09123456789" -> "0912•••6789". Short numbers show only the last 2 digits. */
    private function maskContact(string $contact): string
    {
        $c   = preg_replace('/\s+/', '', $contact) ?? '';
        $len = strlen($c);

        if ($len <= 6) {
            return $len > 2 ? str_repeat('•', $len - 2) . substr($c, -2) : '•••';
        }

        return substr($c, 0, 4) . str_repeat('•', $len - 8) . substr($c, -4);
    }

    // ── 3. Referral emails ────────────────────────────────────────────────────
    // ONE email per employer, then a confirmation to the applicant. The result
    // is stored on applications.referral_status (replaces the Referral Log tab).
    // Never throws: a mail problem must not undo a saved application.
    // Runs synchronously; if submits get slow, wrap the call in
    // dispatch(fn () => ...)->afterResponse().

    /** @param Collection<int, Application> $applications the NEW applications only */
    public function sendReferrals(Applicant $applicant, Collection $applications): void
    {
        $groups = [];

        foreach ($applications as $app) {
            $to = trim((string) $app->employer_email);

            if ($to === '' || ! filter_var($to, FILTER_VALIDATE_EMAIL)) {
                Log::warning("[Referral] No valid employer email for {$app->company} - {$app->position}");
                $this->mark($app, 'no-employer');
                continue;
            }

            $key = strtolower($to);
            $groups[$key]['to'] = $to;
            $groups[$key]['apps'][] = $app;
        }

        foreach ($groups as $group) {
            $apps    = $group['apps'];
            $to      = $group['to'];
            $subject = 'New Job Application – ' . implode(', ', array_map(fn ($a) => $a->position, $apps));

            try {
                Mail::html($this->employerHtml($applicant, $apps), function ($m) use ($to, $subject) {
                    $m->to($to)->subject($subject);
                });

                foreach ($apps as $a) {
                    $this->mark($a, 'sent');
                }
            } catch (Throwable $e) {
                Log::error("[Referral] Employer email failed ($to): " . $e->getMessage());

                foreach ($apps as $a) {
                    $this->mark($a, 'failed', $e->getMessage());
                }
            }
        }

        try {
            $count = $applications->count();

            Mail::html($this->applicantHtml($applicant, $applications), function ($m) use ($applicant, $count) {
                $m->to($applicant->email)
                  ->subject("Application Received – {$count} Position(s) via PESO Capiz");
            });
        } catch (Throwable $e) {
            Log::error('[Referral] Applicant confirmation failed: ' . $e->getMessage());
        }
    }

    private function mark(Application $app, string $status, ?string $error = null): void
    {
        $app->forceFill([
            'referral_status' => $status,
            'referral_error'  => $error !== null ? mb_substr($error, 0, 1000) : null,
            'referred_at'     => $status === 'sent' ? now() : null,
        ])->save();
    }

    private function fullName(Applicant $a): string
    {
        return trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->middle_name} {$a->last_name}") ?? '');
    }

    private function resumeHtml(Applicant $a): string
    {
        return $a->resume_link
            ? '<a href="' . e($a->resume_link) . '">' . e($a->resume_link) . '</a>'
            : 'No resume provided';
    }

    private function employerHtml(Applicant $a, array $apps): string
    {
        $positions = implode('', array_map(
            fn ($x) => '<li><strong>' . e($x->position) . '</strong> (' . e($x->company) . ')</li>',
            $apps
        ));

        return
            '<div style="font-family: Arial, sans-serif;">' .
                '<p>Mabuhay!</p>' .
                '<p>Dear Ma’am/Sir,</p>' .
                '<p>Good day!</p>' .
                '<p>A new applicant has submitted an application through the PESO Capiz Online Job Matching System and has been matched with your available vacancy for the following position(s):</p>' .
                '<ul>' . $positions . '</ul>' .
                '<p><strong>Applicant Details:</strong></p>' .
                '<ul>' .
                    '<li><strong>Name:</strong> ' . e($this->fullName($a)) . '</li>' .
                    '<li><strong>Email:</strong> ' . e($a->email) . '</li>' .
                    '<li><strong>Contact:</strong> ' . e($a->contact) . '</li>' .
                    '<li><strong>Address:</strong> ' . e($a->address) . '</li>' .
                    '<li><strong>Preferred Occupation:</strong> ' . e($a->preferred_occupation) . '</li>' .
                    '<li><strong>Highest Education Attainment:</strong> ' . e(self::EDUCATION[(int) $a->education_rank] ?? '') . '</li>' .
                    '<li><strong>Resume:</strong> ' . $this->resumeHtml($a) . '</li>' .
                '</ul>' .
                '<p>Kindly review the applicant\'s qualifications and contact the applicant directly should you wish to proceed with further assessment or interview.</p>' .
                '<p>Thank you for your continued partnership in providing full, decent and gainful employment opportunities to Capisnon job seekers.</p>' .
                '<p>Sincerely,</p>' .
                '<p>PESO Capiz</p>' .
            '</div>';
    }

    private function applicantHtml(Applicant $a, Collection $apps): string
    {
        $rows = $apps->map(
            fn ($x) => '<li><strong>' . e($x->position) . '</strong> at ' . e($x->company) . '</li>'
        )->implode('');

        return
            '<div style="font-family: Arial, sans-serif;">' .
                '<h2>Mabuhay!</h2>' .
                '<p>Dear ' . e($this->fullName($a)) . ',</p>' .
                '<p>Thank you for submitting your application through the PESO Capiz Online Job Matching System.</p>' .
                '<p>We are pleased to inform you that we have successfully received your application for the following position(s):</p>' .
                '<ul>' . $rows . '</ul>' .
                '<p><strong>Your Details:</strong></p>' .
                '<ul>' .
                    '<li><strong>Email:</strong> ' . e($a->email) . '</li>' .
                    '<li><strong>Contact Number:</strong> ' . e($a->contact) . '</li>' .
                    '<li><strong>Address:</strong> ' . e($a->address) . '</li>' .
                    '<li><strong>Resume:</strong> ' . $this->resumeHtml($a) . '</li>' .
                '</ul>' .
                '<p>Your application has been forwarded to the respective employer(s) for review. ' .
                'Please wait for further communication, as the employer may contact you via email or your provided contact number. Kindly ensure your lines are open and your email is regularly checked.</p>' .
                '<p>For inquiries, visit our Facebook Page <a href="https://www.facebook.com/PESOCapiz">PESOCapiz</a>.</p>' .
                '<p>Regards,</p>' .
                '<p>PESO Capiz</p>' .
            '</div>';
    }
}