<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\CdspActivity;
use App\Models\CdspUnavailableDate;
use App\Services\JobApplicantService as J;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Validator;
use Throwable;

/** Everything for CDSP that is not HTTP: shapes, blocked-date rule, validation, emails, audit. */
class CdspService
{
    public const GROUPS = ['Junior High School', 'Senior High School', 'College', 'Faculty'];
    public const MAX_PENDING_PER_EMAIL = 5;

    // ── Public / admin shapes ─────────────────────────────────────────────────

    /** What the public calendar needs. No teacher details. */
    public function publicShape(CdspActivity $a): array
    {
        return [
            'id'           => $a->id,
            'date'         => $a->event_date->format('Y-m-d'),
            'institution'  => $a->institution,
            'time'         => $a->time_range,
            'participants' => $this->participants($a),
            'topics'       => array_values($a->topics ?? []),
            'photos'       => array_values($a->photos ?? []),
            'status'       => $a->status === CdspActivity::CANCELLED ? 'cancelled' : 'approved',
        ];
    }

    public function adminShape(CdspActivity $a): array
    {
        return [
            'id'              => $a->id,
            'status'          => $a->status,
            'statusReason'    => (string) $a->status_reason,
            'institution'     => $a->institution,
            'eventDate'       => $a->event_date->format('Y-m-d'),
            'timeRange'       => $a->time_range,
            'teacherName'     => (string) $a->teacher_name,
            'teacherEmail'    => (string) $a->teacher_email,
            'teacherContact'  => (string) $a->teacher_contact,
            'teacherPosition' => (string) $a->teacher_position,
            'groups'          => array_values($a->groups ?? []),
            'headcounts'      => $this->participants($a),
            'hasHeadcounts'   => ! empty($a->headcounts),
            'topics'          => array_values($a->topics ?? []),
            'photos'          => array_values($a->photos ?? []),
            'submittedAt'     => $a->created_at?->toIso8601String(),
            'reviewedBy'      => (string) $a->reviewed_by,
            'reviewedAt'      => $a->reviewed_at?->toIso8601String(),
        ];
    }

    public function unavailableShape(CdspUnavailableDate $u): array
    {
        return [
            'id'     => $u->id,
            'date'   => $u->date->format('Y-m-d'),
            'period' => $u->period,
            'label'  => (string) $u->label,
        ];
    }

    /** Admin-entered headcounts if there are any, otherwise the requested groups with zero counts. */
    private function participants(CdspActivity $a): array
    {
        if (! empty($a->headcounts)) {
            return collect($a->headcounts)->map(fn ($h) => [
                'label'  => (string) ($h['label'] ?? ''),
                'female' => (int) ($h['female'] ?? 0),
                'male'   => (int) ($h['male'] ?? 0),
            ])->values()->all();
        }

        return collect($a->groups ?? [])->map(fn ($l) => ['label' => (string) $l, 'female' => 0, 'male' => 0])->values()->all();
    }

    public function forgetPublicCache(): void
    {
        Cache::forget(CdspActivity::PUBLIC_CACHE);
    }

    // ── Blocked ("PESO unavailable") dates ────────────────────────────────────

    /**
     * A full-day block always applies. A morning / afternoon block applies when the typed time mentions
     * a.m. / p.m. If the time mentions neither and the day has a half-day block, it is refused too,
     * so it cannot be dodged by typing "8-11". Returns the reason, or null if the slot is free.
     */
    public function blockedReason(string $date, string $timeRange): ?string
    {
        $rows = CdspUnavailableDate::whereDate('date', $date)->get()->keyBy('period');
        if ($rows->isEmpty()) {
            return null;
        }

        $why = fn (string $p): string => trim((string) $rows[$p]->label) ?: 'PESO is unavailable';

        if ($rows->has('full')) {
            return $why('full');
        }

        $t     = mb_strtolower($timeRange);
        $hasAm = (bool) preg_match('/(?<![a-z])a\.?m\.?(?![a-z])/', $t);   // "a.m.", "am", "8am"
        $hasPm = (bool) preg_match('/(?<![a-z])p\.?m\.?(?![a-z])/', $t);

        if (! $hasAm && ! $hasPm) {
            return $rows->has('am') ? $why('am') : $why('pm');
        }
        if ($hasAm && $rows->has('am')) {
            return $why('am');
        }
        if ($hasPm && $rows->has('pm')) {
            return $why('pm');
        }

        return null;
    }

    public function blockedMessage(string $reason): string
    {
        return "PESO is unavailable at this date/time — {$reason}. Please choose another date or time.";
    }

    // ── Validation ────────────────────────────────────────────────────────────

    private const PHOTO_RE = '#^https://(drive|docs)\.google\.com/.*(/d/[A-Za-z0-9_-]+|[?&]id=[A-Za-z0-9_-]+)#i';

    /** Rules shared by the teacher's request and the admin's add / edit. */
    private function baseRules(): array
    {
        return [
            'institution'      => ['required', 'string', 'max:250'],
            'event_date'       => ['required', 'date_format:Y-m-d'],
            'time_range'       => ['required', 'string', 'max:60'],
            'teacher_position' => ['nullable', 'string', 'max:100'],
            'topics'           => ['required', 'array', 'min:1', 'max:20'],
            'topics.*'         => ['required', 'string', 'max:200'],
        ];
    }

    private function baseMessages(): array
    {
        return [
            'institution.required' => 'Please enter the institution.',
            'institution.max'      => 'The institution name is too long.',
            'event_date.required'  => 'Please pick a date.',
            'event_date.*'         => 'The date is not valid.',
            'time_range.required'  => 'Please enter a time range.',
            'time_range.max'       => 'The time is too long.',
            'topics.required'      => 'Please add at least one topic.',
            'topics.min'           => 'Please add at least one topic.',
            'topics.max'           => 'Please add at most 20 topics.',
            'topics.*.max'         => 'A topic is too long (200 characters max).',
            'topics.*.required'    => 'Please add at least one topic.',
        ];
    }

    private function run(array $data, array $rules, array $messages): array
    {
        $v = Validator::make($data, $rules, $messages);
        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }

        return $v->validated();
    }

    /** Drops blank topics and trims; keeps order. */
    private function tidy(array $data): array
    {
        $data['topics'] = array_values(array_filter(
            array_map(fn ($t) => trim((string) $t), (array) ($data['topics'] ?? [])),
            fn ($t) => $t !== ''
        ));

        return $data;
    }

    /** Teacher's public request. Date must be today or later (Philippine time). */
    public function validateRequest(array $data): array
    {
        $rules = $this->baseRules() + [
            'teacher_name'    => ['required', 'string', 'max:150'],
            'teacher_email'   => ['required', 'email', 'max:254'],
            'teacher_contact' => ['required', 'string', 'max:40', 'regex:/^[0-9+()\-\s]{7,40}$/'],
            'participants'    => ['required', 'array', 'min:1'],
            'participants.*'  => ['required', 'string', 'in:' . implode(',', self::GROUPS)],
        ];
        $messages = $this->baseMessages() + [
            'teacher_name.required'    => 'Please enter your name.',
            'teacher_name.max'         => 'Your name is too long.',
            'teacher_email.*'          => 'Please enter a valid email address.',
            'teacher_contact.required' => 'Please enter a contact number.',
            'teacher_contact.*'        => 'Please enter a valid contact number.',
            'teacher_position.max'     => 'The position is too long.',
            'participants.required'    => 'Please select at least one participant group.',
            'participants.min'         => 'Please select at least one participant group.',
            'participants.*.*'         => 'Unknown participant group.',
        ];

        $d = $this->run($this->tidy($data), $rules, $messages);

        if ($d['event_date'] < now('Asia/Manila')->format('Y-m-d')) {
            J::refuse('Please pick today or a later date.');
        }
        if (! $d['topics']) {
            J::refuse('Please add at least one topic.');
        }
        $d['participants'] = array_values(array_unique($d['participants']));

        return $d;
    }

    /** Admin add / edit: headcounts decide the groups; teacher details are optional. Past dates are fine. */
    public function validateAdmin(array $data): array
    {
        $rules = $this->baseRules() + [
            'teacher_name'       => ['nullable', 'string', 'max:150'],
            'teacher_email'      => ['nullable', 'email', 'max:254'],
            'teacher_contact'    => ['nullable', 'string', 'max:40'],
            'headcounts'         => ['required', 'array', 'min:1', 'max:' . count(self::GROUPS)],
            'headcounts.*.label' => ['required', 'string', 'in:' . implode(',', self::GROUPS)],
            'headcounts.*.female' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'headcounts.*.male'   => ['nullable', 'integer', 'min:0', 'max:100000'],
            'photos'             => ['nullable', 'array', 'max:30'],
            'photos.*'           => ['required', 'string', 'max:500', 'regex:' . self::PHOTO_RE],
        ];
        $messages = $this->baseMessages() + [
            'teacher_email.*'       => 'Teacher email is not valid.',
            'headcounts.required'   => 'Select at least one participant group.',
            'headcounts.min'        => 'Select at least one participant group.',
            'headcounts.*.label.*'  => 'Unknown participant group.',
            'headcounts.*.female.*' => 'Headcounts must be whole numbers from 0 up.',
            'headcounts.*.male.*'   => 'Headcounts must be whole numbers from 0 up.',
            'photos.max'            => 'Please add at most 30 photos.',
            'photos.*.*'            => 'Each photo must be a Google Drive share link.',
        ];

        $d = $this->run($this->tidy($data), $rules, $messages);
        if (! $d['topics']) {
            J::refuse('Add at least one topic.');
        }

        $seen = [];
        $d['headcounts'] = array_map(function ($h) use (&$seen) {
            if (isset($seen[$h['label']])) {
                J::refuse($h['label'] . ' is listed more than once.');
            }
            $seen[$h['label']] = true;

            return ['label' => $h['label'], 'female' => (int) ($h['female'] ?? 0), 'male' => (int) ($h['male'] ?? 0)];
        }, $d['headcounts']);

        $d['photos'] = array_values(array_unique($d['photos'] ?? []));

        return $d;
    }

    /** @return array<int,string> cleaned, https Drive links only */
    public function validatePhotos(mixed $raw): array
    {
        $d = $this->run(['photos' => $raw ?? []], [
            'photos'   => ['present', 'array', 'max:30'],
            'photos.*' => ['required', 'string', 'max:500', 'regex:' . self::PHOTO_RE],
        ], [
            'photos.max'  => 'Please add at most 30 photos.',
            'photos.*.*'  => 'Each photo must be a Google Drive share link.',
        ]);

        return array_values(array_unique($d['photos']));
    }

    /** @return array<int,array{label:string,female:int,male:int}> */
    public function validateHeadcounts(mixed $raw): array
    {
        return $this->validateAdmin([
            'institution' => 'x', 'event_date' => '2000-01-01', 'time_range' => 'x', 'topics' => ['x'],
            'headcounts'  => $raw ?? [],
        ])['headcounts'];
    }

    public function validateUnavailable(array $data): array
    {
        return $this->run($data, [
            'date'   => ['required', 'date_format:Y-m-d'],
            'period' => ['required', 'in:full,am,pm'],
            'label'  => ['nullable', 'string', 'max:200'],
        ], [
            'date.*'   => 'The date is not valid.',
            'period.*' => 'Choose full day, morning or afternoon.',
            'label.max' => 'The reason is too long (200 characters max).',
        ]);
    }

    // ── Emails ────────────────────────────────────────────────────────────────

    /** Tells the admin a new request is waiting. Never throws. */
    public function notifyAdmin(CdspActivity $a): void
    {
        $to = config('services.cdsp.notify_email') ?: config('mail.from.address');
        if (! $to) {
            return;
        }

        try {
            $html =
                '<div style="font-family: Arial, sans-serif; max-width: 560px; color: #222;">' .
                    '<h2>New CDSP Schedule Submitted</h2>' .
                    '<p>A teacher has submitted a CDSP activity schedule that needs your approval.</p>' .
                    '<ul>' .
                        '<li><strong>Institution:</strong> ' . e($a->institution) . '</li>' .
                        '<li><strong>Date:</strong> ' . e($a->event_date->format('F j, Y')) . '</li>' .
                        '<li><strong>Time:</strong> ' . e($a->time_range) . '</li>' .
                        '<li><strong>Submitted by:</strong> ' . e($a->teacher_name) . ' (' . e($a->teacher_email) . ')</li>' .
                        '<li><strong>Contact Number:</strong> ' . e($a->teacher_contact ?: 'Not provided') . '</li>' .
                    '</ul>' .
                    '<p>Please review this submission in the admin dashboard (CDSP).</p>' .
                '</div>';

            Mail::html($html, fn ($m) => $m->to($to)->subject('New CDSP Schedule Awaiting Approval'));
        } catch (Throwable $e) {
            Log::error('[CDSP] Admin notification failed: ' . $e->getMessage());
        }
    }

    /**
     * Emails the teacher about approved / rejected / cancelled. Returns an error text if it failed
     * (the status change itself is never undone), or null.
     */
    public function sendStatusEmail(CdspActivity $a, string $status, string $reason = ''): ?string
    {
        if (! $a->teacher_email) {
            return null;
        }

        try {
            [$subject, $html] = $this->statusEmail($a, $status, $reason);
            Mail::html($html, fn ($m) => $m->to($a->teacher_email)->subject($subject));

            return null;
        } catch (Throwable $e) {
            Log::error('[CDSP] Status email failed (' . $status . '): ' . $e->getMessage());

            return $e->getMessage();
        }
    }

    private function statusEmail(CdspActivity $a, string $status, string $reason): array
    {
        $name = e((string) $a->teacher_name);
        $info =
            '<ul>' .
                '<li><strong>Institution:</strong> ' . e($a->institution) . '</li>' .
                '<li><strong>Date:</strong> ' . e($a->event_date->format('F j, Y')) . '</li>' .
                '<li><strong>Time:</strong> ' . e($a->time_range) . '</li>' .
            '</ul>';
        $why  = $reason !== '' ? '<p><strong>Reason:</strong> ' . e($reason) . '</p>' : '';
        $wrap = fn (string $inner) => '<div style="font-family: Arial, sans-serif; max-width: 560px; color: #222;">' . $inner .
            '<p>Regards,<br><strong>PESO Capiz</strong></p></div>';

        if ($status === CdspActivity::APPROVED) {
            $groups = collect($a->groups ?? [])->map(fn ($g) => '<li>' . e($g) . '</li>')->implode('');
            $topics = collect($a->topics ?? [])->map(fn ($t) => '<li>' . e($t) . '</li>')->implode('');

            return ['Your CDSP Schedule Has Been Approved', $wrap(
                "<h2>Mabuhay, {$name}!</h2>" .
                '<p>Good news — your submitted CDSP schedule has been <strong>approved</strong> and is now visible on the public CDSP calendar.</p>' .
                $info .
                "<p><strong>Participants:</strong></p><ul>{$groups}</ul>" .
                "<p><strong>Topics Requested:</strong></p><ul>{$topics}</ul>" .
                '<p>Thank you for coordinating with PESO Capiz. We look forward to the activity.</p>'
            )];
        }

        if ($status === CdspActivity::CANCELLED) {
            return ['Your CDSP Activity Has Been Cancelled', $wrap(
                "<h2>Hello, {$name}</h2>" .
                '<p>We regret to inform you that the following CDSP activity has been <strong>cancelled</strong> because of an urgent situation on our side:</p>' .
                $info . $why .
                '<p>We sincerely apologize for the inconvenience. The activity has been removed from the public CDSP calendar. You are welcome to submit a new request for another date at any time.</p>'
            )];
        }

        return ['Update on Your CDSP Schedule Submission', $wrap(
            "<h2>Hello, {$name}</h2>" .
            '<p>Thank you for submitting a CDSP schedule request. After review, we were unable to approve the following submission as-is:</p>' .
            $info . $why .
            "<p>You're welcome to submit a corrected schedule request at any time. If you have questions, feel free to reach out to us directly.</p>"
        )];
    }

    // ── Audit ─────────────────────────────────────────────────────────────────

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
}