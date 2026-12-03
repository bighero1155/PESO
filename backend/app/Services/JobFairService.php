<?php

namespace App\Services;

use App\Models\Applicant;
use App\Models\Event;
use App\Models\EventPosition;
use App\Models\EventRegistration;
use App\Services\JobApplicantService as J;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Everything for the public event flows (Job Fair, LRA, SRA) that is not HTTP: public shapes, summary, confirmation email. */
class JobFairService
{
    public function __construct(private RelayMailer $relay)
    {
    }

    /**
     * Per-kind settings. `list`, `id`, `name`, `registered` are the JSON key names each public page already uses.
     * `scope` is the OTP scope, so a code for one event type is not valid for another.
     */
    public const KINDS = [
        'fair' => [
            'label' => 'Job Fair', 'noun' => 'job fair', 'plural' => 'job fairs', 'scope' => 'jobfair',
            'list' => 'fairs', 'id' => 'jobFairId', 'name' => 'fairName', 'registered' => 'registeredFairIds',
        ],
        'lra' => [
            'label' => 'LRA', 'noun' => 'recruitment activity', 'plural' => 'recruitment activities', 'scope' => 'lra',
            'list' => 'events', 'id' => 'lraId', 'name' => 'eventName', 'registered' => 'registeredEventIds',
        ],
        'sra' => [
            'label' => 'SRA', 'noun' => 'recruitment activity', 'plural' => 'recruitment activities', 'scope' => 'sra',
            'list' => 'events', 'id' => 'sraId', 'name' => 'eventName', 'registered' => 'registeredEventIds',
        ],
    ];

    public const MIN_AGE = 15;
    public const MAX_AGE = 100;

    // ── Public shapes (never include employer emails) ─────────────────────────

    public function publicFair(Event $e): array
    {
        return [
            'id'        => $e->id,
            'name'      => $e->name,
            'image'     => $this->imageUrl($e->image_link),
            'date'      => $e->event_date->format('F j, Y'),
            'dateIso'   => $e->event_date->format('Y-m-d'),
            'time'      => $e->event_time,
            'venue'     => $e->venue,
            'deadline'  => $e->deadline?->format('Y-m-d') ?? '',
            'positions' => $e->positions->map(fn (EventPosition $p) => [
                'company'        => $p->company,
                'position'       => $p->position,
                'minEducation'   => J::EDUCATION[(int) $p->min_education_rank] ?? '',
                'requiredSkills' => array_values($p->required_skills ?? []),
                'description'    => (string) $p->description,
            ])->values()->all(),
        ];
    }

    /** Drive share link -> thumbnail URL, or "" when it is not a real Drive link. */
    public function imageUrl(?string $link): string
    {
        if (! $link || ! J::isDriveLink($link)) {
            return '';
        }
        if (preg_match('#/d/([a-zA-Z0-9_-]+)#', $link, $m) || preg_match('#[?&]id=([a-zA-Z0-9_-]+)#', $link, $m)) {
            return 'https://drive.google.com/thumbnail?id=' . $m[1] . '&sz=w1600';
        }

        return '';
    }

    // ── "Welcome back" summary ────────────────────────────────────────────────

    public function summary(Applicant $a, string $kind = 'fair'): array
    {
        $k = self::KINDS[$kind] ?? self::KINDS['fair'];

        $regs = EventRegistration::query()
            ->where('applicant_id', $a->id)
            ->whereHas('event', fn ($q) => $q->where('kind', $kind))
            ->with('event')
            ->orderBy('id')
            ->get();

        return [
            'name'                => trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->middle_name} {$a->last_name}") ?? ''),
            'contactMasked'       => $this->maskContact((string) $a->contact),
            'address'             => (string) $a->address,
            'education'           => J::EDUCATION[(int) $a->education_rank] ?? '',
            'preferredOccupation' => (string) $a->preferred_occupation,
            'registrations'       => $regs->map(fn ($r) => [
                $k['name'] => $r->event->name,
                'date'     => $r->event->event_date->format('F j, Y'),
                'time'     => $r->event->event_time,
                'venue'    => $r->event->venue,
            ])->values()->all(),
            $k['registered'] => $regs->pluck('event_id')->values()->all(),
            'profile'             => $this->profile($a),
        ];
    }

    /**
     * The applicant's answers in the exact shape of the form, so a returning person
     * sees their saved details and can edit them (everything except the email).
     * Only sent after the email code was verified.
     */
    public function profile(Applicant $a): array
    {
        return [
            'firstName'              => (string) $a->first_name,
            'middleName'             => (string) $a->middle_name,
            'lastName'               => (string) $a->last_name,
            'contact'                => (string) $a->contact,
            'address'                => (string) $a->address,
            'birthday'               => $a->birthday?->format('Y-m-d') ?? '',
            'gender'                 => (string) $a->gender,
            'civilStatus'            => (string) $a->civil_status,
            'hasDisability'          => (string) $a->has_disability,
            'disabilityDetails'      => (string) $a->disability_details,
            'employmentStatus'       => (string) $a->employment_status,
            'employmentType'         => (string) $a->employment_type,
            'employmentTypeDetail'   => (string) $a->employment_type_detail,
            'monthsLookingForWork'   => $a->months_looking_for_work === null ? '' : (string) $a->months_looking_for_work,
            'unemployedReason'       => (string) $a->unemployed_reason,
            'unemployedReasonDetail' => (string) $a->unemployed_reason_detail,
            'ofwStatus'              => (string) $a->ofw_status,
            'fourPsBeneficiary'      => (string) $a->four_ps_beneficiary,
            'educationalAttainment'  => J::EDUCATION[(int) $a->education_rank] ?? '',
            'school'                 => (string) $a->school,
            'degree'                 => (string) $a->degree,
            'preferredOccupation'    => (string) $a->preferred_occupation,
            'preferredWorkLocation'  => (string) $a->preferred_work_location,
            'languages'              => array_values($a->languages ?? []),
            'otherLanguage'          => (string) $a->other_language,
        ];
    }

    /** "09123456789" -> "0912•••6789". */
    public function maskContact(string $contact): string
    {
        $c   = preg_replace('/\s+/', '', $contact) ?? '';
        $len = strlen($c);

        if ($len <= 6) {
            return $len > 2 ? str_repeat('•', $len - 2) . substr($c, -2) : '•••';
        }

        return substr($c, 0, 4) . str_repeat('•', $len - 8) . substr($c, -4);
    }

    // ── Positions ─────────────────────────────────────────────────────────────

    /**
     * The fair's positions that match the keys the browser sent. Unknown keys are ignored.
     *
     * @param  list<string>  $keys
     * @return Collection<int, EventPosition>
     */
    public function matchPositions(Event $fair, array $keys): Collection
    {
        $wanted = [];
        foreach (array_slice($keys, 0, 60) as $k) {
            if (is_string($k) && $k !== '' && mb_strlen($k) <= 400) {
                $wanted[mb_strtolower(trim($k))] = true;
            }
        }

        return $fair->positions->filter(fn (EventPosition $p) => isset($wanted[$p->position_key]))->values();
    }

    // ── Confirmation email ────────────────────────────────────────────────────
    // Never throws: a mail problem must not undo a saved registration.

    /**
     * Sent straight through the Apps Script relay, the same way the Job Matching emails are
     * (RelayMailer, HTTPS). Not through Laravel's Mail/SMTP, which Render's free plan blocks.
     *
     * Returns null when the email was sent, otherwise the reason (shown on the success page,
     * so a failure is visible without reading server logs).
     *
     * @param Collection<int, EventPosition> $positions
     */
    public function sendConfirmation(Event $fair, Applicant $a, Collection $positions): ?string
    {
        $tag = '[Event:' . $fair->kind . ']';

        try {
            $result = $this->relay->send([
                'type'    => 'html_email',
                'to'      => $a->email,
                'subject' => mb_substr('Pre-Registration Confirmation – ' . $fair->name . ' | PESO Capiz', 0, 200),
                'html'    => $this->confirmationHtml($fair, $a, $positions),
            ]);

            if ($result['success'] ?? false) {
                Log::info("$tag Confirmation email sent for registration in event #{$fair->id}.");

                return null;
            }

            $error = (string) ($result['error'] ?? 'unknown error');
            Log::error("$tag Confirmation email failed: $error");

            return $error;
        } catch (Throwable $e) {
            // A mail problem must never undo a saved registration.
            Log::error("$tag Confirmation email failed: " . $e->getMessage());

            return 'The confirmation email could not be sent.';
        }
    }

    private function confirmationHtml(Event $fair, Applicant $a, Collection $positions): string
    {
        $fullName = trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->middle_name} {$a->last_name}") ?? '');

        $k = self::KINDS[$fair->kind] ?? self::KINDS['fair'];

        $positionsBlock = '';
        if ($positions->isNotEmpty()) {
            $items = $positions->map(fn ($p) => '<li>' . e($p->company ? "{$p->position} — {$p->company}" : $p->position) . '</li>')->implode('');
            $positionsBlock =
                '<p><strong>Positions You Selected:</strong></p><ul>' . $items . '</ul>' .
                '<p>Your selected positions have been recorded in your pre-registration.</p>';
        }

        return
            '<div style="font-family: Arial, sans-serif; max-width: 600px; color: #222;">' .
                '<p>Mabuhay, <strong>' . e($a->first_name) . '!</strong></p>' .
                '<p>Thank you for pre-registering for the <strong>' . e($fair->name) . '</strong>. ' .
                'Please monitor our Facebook page for further updates and details.</p>' .
                '<p><strong>Event Details:</strong></p>' .
                '<ul>' .
                    '<li><strong>' . e($k['label']) . ':</strong> ' . e($fair->name) . '</li>' .
                    '<li><strong>Date:</strong> '  . e($fair->event_date->format('F j, Y')) . '</li>' .
                    '<li><strong>Time:</strong> '  . e($fair->event_time) . '</li>' .
                    '<li><strong>Venue:</strong> ' . e($fair->venue) . '</li>' .
                '</ul>' .
                '<p><strong>Registration Summary:</strong></p>' .
                '<ul>' .
                    '<li><strong>Name:</strong> ' . e($fullName) . '</li>' .
                    '<li><strong>Email:</strong> ' . e($a->email) . '</li>' .
                    '<li><strong>Contact Number:</strong> ' . e($a->contact) . '</li>' .
                '</ul>' .
                $positionsBlock .
                '<div style="background: #fff8e1; border-left: 4px solid #f5c842; padding: 12px 16px; margin: 20px 0; border-radius: 4px;">' .
                    '<p style="margin: 0 0 8px; font-weight: 700;">⚠️ Tips: To help you prepare for the event, please take note of the following:</p>' .
                    '<ul style="margin: 0; padding-left: 18px;">' .
                        '<li>Research the participating employers and available job vacancies.</li>' .
                        '<li>Prepare your self-introduction or &ldquo;elevator pitch&rdquo; and be ready to discuss your qualifications, skills and work experience.</li>' .
                        '<li>Practice answering common interview questions.</li>' .
                        '<li>Dress appropriately, preferably in business casual attire.</li>' .
                        '<li>Bring multiple copies of your updated resume and other pertinent application documents (e.g., diploma, transcript of records, training certificates, employment certificates, and passport, if applicable).</li>' .
                        '<li>Arrive at the venue on time.</li>' .
                    '</ul>' .
                '</div>' .
                '<p><strong>Important:</strong> Pre-registration does not guarantee employment. ' .
                'All applicants will still undergo the recruitment and selection process of the participating employers.</p>' .
                '<p>We look forward to seeing you at the ' . e($k['noun']) . ' and wish you success in your job search.</p>' .
                '<p>Thank you.</p>' .
                '<p><strong>PESO Capiz</strong></p>' .
            '</div>';
    }
}