<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\ContactMessage;
use App\Services\JobApplicantService as J;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Throwable;

/** "Contact Us": field rules, send limits, emails, shapes. Limits mirror ContactPage.tsx. */
class ContactService
{
    public const SUBJECTS = [
        'Job Placement Inquiry',
        'TUPAD Program',
        'SPES Program',
        'Overseas Employment',
        'Job Fair Schedule',
        'Skills Training / TESDA',
        'Employer Registration',
        'General Inquiry',
        'Other',
    ];

    public const MAX_NAME        = 60;
    public const MAX_EMAIL       = 254;
    public const MIN_MESSAGE     = 10;
    public const MAX_MESSAGE     = 2000;

    // Send limits (counted from saved messages, so they survive restarts and several servers)
    public const COOLDOWN_SECONDS     = 60;
    public const MAX_PER_EMAIL_PER_HR = 3;
    public const MAX_GLOBAL_PER_HOUR  = 40;

    private const NAME_RE = '/^[^0-9<>=@#$%^&*()\[\]{}|\\\\~"`;:?!+_]+$/u';

    // ── Input cleaning ────────────────────────────────────────────────────────

    /** Single line: strings only, control characters removed, whitespace collapsed. */
    public function line(mixed $v): string
    {
        if (is_int($v) || is_float($v)) {
            $v = (string) $v;
        }
        if (! is_string($v)) {
            return '';
        }

        return trim(preg_replace('/\s+/u', ' ', preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $v) ?? '') ?? '');
    }

    /** Message: keeps line breaks, at most one blank line in a row. */
    public function multiline(mixed $v): string
    {
        if (! is_string($v)) {
            return '';
        }
        $v = preg_replace('/\r\n?/', "\n", $v) ?? '';
        $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $v) ?? '';
        $v = preg_replace('/[ \t]+/', ' ', $v) ?? '';
        $v = preg_replace('/\n{3,}/', "\n\n", $v) ?? '';

        return trim($v);
    }

    /** @return array{name:string,email:string,subject:string,message:string} */
    public function validate(array $in): array
    {
        $data = [
            'name'    => $this->line($in['name'] ?? ''),
            'email'   => mb_strtolower($this->line($in['email'] ?? '')),
            'subject' => $this->line($in['subject'] ?? ''),
            'message' => $this->multiline($in['message'] ?? ''),
        ];

        $v = Validator::make($data, [
            'name'    => ['required', 'string', 'max:' . self::MAX_NAME, 'regex:' . self::NAME_RE],
            'email'   => ['required', 'email', 'max:' . self::MAX_EMAIL],
            'subject' => ['required', Rule::in(self::SUBJECTS)],
            'message' => ['required', 'string', 'min:' . self::MIN_MESSAGE, 'max:' . self::MAX_MESSAGE],
        ], [
            'name.required'    => 'All fields (name, email, subject, message) are required.',
            'email.required'   => 'All fields (name, email, subject, message) are required.',
            'subject.required' => 'All fields (name, email, subject, message) are required.',
            'message.required' => 'All fields (name, email, subject, message) are required.',
            'name.max'         => 'Name is too long (maximum ' . self::MAX_NAME . ' characters).',
            'name.regex'       => 'Name contains invalid characters.',
            'email.*'          => 'Please enter a valid email address.',
            'subject.in'       => 'Please choose a valid subject.',
            'message.min'      => 'Message is too short (minimum ' . self::MIN_MESSAGE . ' characters).',
            'message.max'      => 'Message is too long (maximum ' . self::MAX_MESSAGE . ' characters).',
        ]);

        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }

        return $v->validated();
    }

    /** Returns the message to show when this email (or the whole site) is sending too much, else null. */
    public function limitError(string $email): ?string
    {
        $mine = ContactMessage::where('email', $email);

        if ((clone $mine)->where('created_at', '>', now()->subSeconds(self::COOLDOWN_SECONDS))->exists()) {
            return 'Please wait a minute before sending another message.';
        }
        if ((clone $mine)->where('created_at', '>', now()->subHour())->count() >= self::MAX_PER_EMAIL_PER_HR) {
            return "You've sent several messages recently. Please try again in an hour, or call (036) 620 3550.";
        }
        if (ContactMessage::where('created_at', '>', now()->subHour())->count() >= self::MAX_GLOBAL_PER_HOUR) {
            Log::warning('[Contact] Global hourly cap reached.');

            return "We're receiving a lot of messages right now. Please try again in a little while.";
        }

        return null;
    }

    // ── Shapes ────────────────────────────────────────────────────────────────

    public function adminShape(ContactMessage $m): array
    {
        return [
            'id'          => $m->id,
            'name'        => $m->name,
            'email'       => $m->email,
            'subject'     => $m->subject,
            'message'     => $m->message,
            'status'      => $m->status,
            'receivedAt'  => $m->created_at?->toIso8601String(),
            'readAt'      => $m->read_at?->toIso8601String(),
            'repliedAt'   => $m->replied_at?->toIso8601String(),
            'handledBy'   => (string) $m->handled_by,
        ];
    }

    // ── Emails (the message is already saved: a failure here never loses it) ──

    public function staffEmail(): string
    {
        return config('services.contact.staff_email') ?: 'pesocapiz@gmail.com';
    }

    public function sendConfirmation(ContactMessage $m): void
    {
        try {
            $html =
                '<div style="font-family: Arial, sans-serif; max-width: 560px; color: #222;">' .
                    '<p>Mabuhay, <strong>' . e($m->name) . '!</strong></p>' .
                    "<p>Thank you for reaching out to PESO Capiz. We've received your message and will respond within 1–2 business days.</p>" .
                    '<p><strong>Your Message Summary:</strong></p>' .
                    '<ul>' .
                        '<li><strong>Subject:</strong> ' . e($m->subject) . '</li>' .
                        '<li><strong>Message:</strong> ' . nl2br(e($m->message)) . '</li>' .
                    '</ul>' .
                    '<p>If your concern is urgent, you may also call us at (036) 620 3550 or visit our office at Room 208, Provincial Capitol, Roxas City, Capiz during office hours (Monday–Friday, 8:00 AM – 5:00 PM).</p>' .
                    '<p>Thank you.<br><strong>PESO Capiz</strong></p>' .
                '</div>';

            Mail::html($html, fn ($msg) => $msg->to($m->email)->subject("We've received your message – PESO Capiz"));
        } catch (Throwable $e) {
            Log::error('[Contact] Confirmation email failed: ' . $e->getMessage());
        }
    }

    public function sendStaffNotification(ContactMessage $m): void
    {
        try {
            $html =
                '<div style="font-family: Arial, sans-serif; max-width: 560px; color: #222;">' .
                    "<p>New message submitted through the Contact Us form (sender's email verified by code):</p>" .
                    '<ul>' .
                        '<li><strong>Name:</strong> ' . e($m->name) . '</li>' .
                        '<li><strong>Email:</strong> ' . e($m->email) . '</li>' .
                        '<li><strong>Subject:</strong> ' . e($m->subject) . '</li>' .
                    '</ul>' .
                    '<p><strong>Message:</strong></p>' .
                    '<p>' . nl2br(e($m->message)) . '</p>' .
                    "<p style='color:#888; font-size: 12px;'>Reply-To is set to the sender's email, so you can reply directly from your mail. You can also see it in the admin page (Contact).</p>" .
                '</div>';

            Mail::html($html, fn ($msg) => $msg
                ->to($this->staffEmail())
                ->replyTo($m->email, $m->name)
                ->subject('New Contact Message: ' . $m->subject . ' — ' . $m->name));
        } catch (Throwable $e) {
            Log::error('[Contact] Staff notification failed: ' . $e->getMessage());
        }
    }

    public function audit(string $actor, string $action, string $target, string $status, ?string $detail = null): void
    {
        try {
            AuditLog::create([
                'actor' => mb_substr($actor, 0, 100), 'action' => mb_substr($action, 0, 60),
                'target' => mb_substr($target, 0, 100), 'status' => $status,
                'detail' => $detail !== null ? mb_substr($detail, 0, 300) : null,
            ]);
        } catch (Throwable) {
            // an audit problem must never break the request
        }
    }
}