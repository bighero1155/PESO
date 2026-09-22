<?php

namespace App\Http\Controllers;

use App\Models\CdspSchedule;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class CdspScheduleController extends Controller
{
    /**
     * Public — feeds the CDSP calendar. Only approved rows are ever returned.
     */
    public function index()
    {
        return CdspSchedule::where('status', 'approved')
            ->orderBy('event_date')
            ->get(['id', 'institution', 'event_date', 'time_range', 'participants', 'topics']);
    }

    /**
     * Public — single approved schedule, e.g. for a detail/share link.
     */
    public function show(string $id)
    {
        $schedule = CdspSchedule::where('status', 'approved')->findOrFail($id);
        return response()->json($schedule);
    }

    /**
     * Teacher submits a schedule. Requires a verificationToken proving the
     * OTP flow (client-side, same as Jobs.tsx) already confirmed their email.
     *
     * `participants` now arrives from the frontend as a flat array of group
     * labels (e.g. ["Junior High School", "Faculty"]) — no headcounts are
     * collected anymore. Before saving, each label is normalized into the
     * existing {label, female, male} shape (with female/male defaulted to 0)
     * so index(), the summary breakdown tables, and the approval email all
     * keep working unchanged. If an admin later wants real numbers on a
     * submission, they can still fill them in via update().
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'verificationToken'      => 'required|string',
            'institution'            => 'required|string|max:255',
            'event_date'             => 'required|date|after_or_equal:today',
            'time_range'             => 'required|string|max:100',
            'teacher_name'           => 'required|string|max:255',
            'teacher_email'          => 'required|email',
            'teacher_contact'        => 'required|string|max:20',
            'teacher_position'       => 'nullable|string|max:255',
            'participants'           => 'required|array|min:1',
            'participants.*'         => 'required|string|max:100',
            'topics'                 => 'required|array|min:1',
            'topics.*'               => 'required|string|max:255',
        ]);

        if (!$this->isVerifiedToken($validated['teacher_email'], $validated['verificationToken'])) {
            return response()->json([
                'success' => false,
                'error'   => 'Your email verification has expired or is invalid. Please verify your email again.',
            ], 422);
        }

        $participants = collect($validated['participants'])
            ->map(fn ($label) => ['label' => $label, 'female' => 0, 'male' => 0])
            ->values()
            ->all();

        $schedule = CdspSchedule::create([
            'institution'      => $validated['institution'],
            'event_date'       => $validated['event_date'],
            'time_range'       => $validated['time_range'],
            'teacher_name'     => $validated['teacher_name'],
            'teacher_email'    => $validated['teacher_email'],
            'teacher_contact'  => $validated['teacher_contact'],
            'teacher_position' => $validated['teacher_position'] ?? null,
            'participants'     => $participants,
            'topics'           => $validated['topics'],
            'status'           => 'pending_approval',
        ]);

        $this->notifyAdminViaAppsScript($schedule);

        // Backup log to Google Sheets — best-effort, never blocks the
        // response even if it fails.
        $this->logCdspBackupViaAppsScript($schedule);

        return response()->json([
            'success' => true,
            'message' => 'Submitted! Your CDSP schedule is now awaiting admin approval.',
        ]);
    }

    /**
     * Admin — list everything awaiting approval.
     */
    public function pending()
    {
        return CdspSchedule::where('status', 'pending_approval')
            ->orderBy('created_at')
            ->get();
    }

    /**
     * Admin — approve a submission. It becomes visible on the public calendar
     * immediately and the teacher gets notified via Apps Script/Gmail.
     */
    public function approve(string $id)
    {
        $schedule = CdspSchedule::findOrFail($id);

        $schedule->update([
            'status'      => 'approved',
            'approved_at' => now(),
        ]);

        $this->sendStatusEmailViaAppsScript($schedule, 'approved');

        return response()->json(['success' => true]);
    }

    /**
     * Admin — reject a submission, optionally with a reason sent to the teacher.
     */
    public function reject(Request $request, string $id)
    {
        $schedule = CdspSchedule::findOrFail($id);

        $validated = $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        $schedule->update([
            'status'           => 'rejected',
            'rejection_reason' => $validated['reason'] ?? null,
        ]);

        $this->sendStatusEmailViaAppsScript($schedule, 'rejected');

        return response()->json(['success' => true]);
    }

    /**
     * Admin — edit any field on a schedule (e.g. fix a typo before approving,
     * or fill in real female/male counts on a `participants` group later).
     */
    public function update(Request $request, string $id)
    {
        $schedule = CdspSchedule::findOrFail($id);

        $validated = $request->validate([
            'institution'            => 'sometimes|string|max:255',
            'event_date'             => 'sometimes|date',
            'time_range'             => 'sometimes|string|max:100',
            'teacher_name'           => 'sometimes|string|max:255',
            'teacher_email'          => 'sometimes|email',
            'teacher_contact'        => 'sometimes|string|max:20',
            'teacher_position'       => 'nullable|string|max:255',
            'participants'           => 'sometimes|array|min:1',
            'topics'                 => 'sometimes|array|min:1',
        ]);

        $schedule->update($validated);

        return response()->json(['success' => true, 'schedule' => $schedule]);
    }

    public function destroy(string $id)
    {
        CdspSchedule::findOrFail($id)->delete();
        return response()->json(['success' => true]);
    }

    /**
     * Notifies the PESO admin (the Apps Script project owner's own inbox)
     * that a new schedule needs review. No admin email is passed from
     * Laravel — the script resolves its own owner's address internally.
     */
    private function notifyAdminViaAppsScript(CdspSchedule $schedule): void
    {
        Http::post(config('services.apps_script.cdsp_url'), [
            'action'         => 'sendCdspAdminNotification',
            'institution'    => $schedule->institution,
            'date'           => $schedule->event_date->format('F j, Y'),
            'time'           => $schedule->time_range,
            'teacherName'    => $schedule->teacher_name,
            'teacherEmail'   => $schedule->teacher_email,
            'teacherContact' => $schedule->teacher_contact,
        ]);
    }

    /**
     * Notifies the teacher that their schedule was approved/rejected.
     */
    private function sendStatusEmailViaAppsScript(CdspSchedule $schedule, string $status): void
    {
        Http::post(config('services.apps_script.cdsp_url'), [
            'action'       => 'sendCdspStatusEmail',
            'email'        => $schedule->teacher_email,
            'name'         => $schedule->teacher_name,
            'status'       => $status,
            'institution'  => $schedule->institution,
            'date'         => $schedule->event_date->format('F j, Y'),
            'time'         => $schedule->time_range,
            'participants' => $schedule->participants,
            'topics'       => $schedule->topics,
            'reason'       => $schedule->rejection_reason,
        ]);
    }

    /**
     * Fire-and-forget backup log to a Google Sheet, independent of the
     * database write above (which already succeeded by the time this runs).
     * Wrapped in try/catch and given a short timeout so a slow/broken Apps
     * Script call can never fail or delay the teacher's actual submission —
     * this is a safety net, not a dependency.
     */
    private function logCdspBackupViaAppsScript(CdspSchedule $schedule): void
    {
        try {
            Http::timeout(5)->post(config('services.apps_script.cdsp_url'), [
                'action'          => 'logCdspBackup',
                'institution'     => $schedule->institution,
                'eventDate'       => $schedule->event_date->format('Y-m-d'),
                'timeRange'       => $schedule->time_range,
                'teacherName'     => $schedule->teacher_name,
                'teacherEmail'    => $schedule->teacher_email,
                'teacherContact'  => $schedule->teacher_contact,
                'teacherPosition' => $schedule->teacher_position,
                'participants'    => $schedule->participants,
                'topics'          => $schedule->topics,
            ]);
        } catch (\Throwable $e) {
            Log::warning('CDSP Sheets backup failed: ' . $e->getMessage());
        }
    }

    /**
     * Verifies a token issued by the SAME HMAC scheme as Jobs.gs's signToken_():
     *   token = base64url(email + "|" + expiryEpochMs) + "." + base64url(HMAC-SHA256(payloadB64, secret))
     */
    private function isVerifiedToken(string $email, string $token): bool
    {
        $parts = explode('.', $token);
        if (count($parts) !== 2) {
            return false;
        }

        [$payloadB64, $sigB64] = $parts;

        $expectedSig = $this->base64UrlEncode(
            hash_hmac('sha256', $payloadB64, config('services.otp.secret'), true)
        );

        if (!hash_equals($expectedSig, $sigB64)) {
            return false;
        }

        $payload = $this->base64UrlDecode($payloadB64);
        $split   = explode('|', $payload);
        if (count($split) !== 2) {
            return false;
        }

        [$tokenEmail, $expiry] = $split;

        if (strtolower(trim($tokenEmail)) !== strtolower(trim($email))) {
            return false;
        }

        if (!is_numeric($expiry) || (int) $expiry < (int) (microtime(true) * 1000)) {
            return false;
        }

        return true;
    }

    private function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private function base64UrlDecode(string $data): string
    {
        $padded = str_pad($data, strlen($data) % 4 === 0 ? strlen($data) : strlen($data) + 4 - (strlen($data) % 4), '=');
        return base64_decode(strtr($padded, '-_', '+/'));
    }
}