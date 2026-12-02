<?php

namespace App\Http\Controllers;

use App\Models\CdspActivity;
use App\Models\CdspUnavailableDate;
use App\Services\CdspService;
use App\Services\JobApplicantService as J;
use App\Services\OtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Cache;

/**
 * Public CDSP: the calendar (read) and a teacher's request (email code + Turnstile, then submit).
 * Own OTP scope "cdsp". Teacher details never leave the server in the public list.
 */
class CdspController extends Controller
{
    private const SCOPE = 'cdsp';

    public function __construct(private OtpService $otp, private CdspService $cdsp)
    {
    }

    // ── GET /api/cdsp : approved + cancelled activities and PESO's blocked dates ─────────
    public function index(): JsonResponse
    {
        $data = Cache::remember(CdspActivity::PUBLIC_CACHE, 60, function () {
            return [
                'events' => CdspActivity::whereIn('status', [CdspActivity::APPROVED, CdspActivity::CANCELLED])
                    ->orderByDesc('event_date')->orderBy('id')
                    ->get()
                    ->map(fn (CdspActivity $a) => $this->cdsp->publicShape($a))
                    ->all(),
                'unavailableDates' => CdspUnavailableDate::orderBy('date')->get()
                    ->map(fn (CdspUnavailableDate $u) => $this->cdsp->unavailableShape($u))
                    ->all(),
            ];
        });

        return response()->json(['success' => true] + $data);
    }

    // ── POST /api/cdsp/otp/send ───────────────────────────────────────────────
    public function otpSend(Request $request): JsonResponse
    {
        $d     = J::cleanInput($request->only(['email', 'formLabel', 'turnstileToken']));
        $label = mb_substr(trim(str_replace(['<', '>'], '', (string) ($d['formLabel'] ?? ''))), 0, 80) ?: 'CDSP Schedule Submission';

        return response()->json($this->otp->send(
            (string) ($d['email'] ?? ''),
            self::SCOPE,
            $label,
            isset($d['turnstileToken']) && $d['turnstileToken'] !== '' ? (string) $d['turnstileToken'] : null,
            $request->ip()
        ));
    }

    // ── POST /api/cdsp/otp/verify : { success, token } ────────────────────────
    public function otpVerify(Request $request): JsonResponse
    {
        $d = J::cleanInput($request->only(['email', 'code']));

        return response()->json($this->otp->verify((string) ($d['email'] ?? ''), self::SCOPE, (string) ($d['code'] ?? '')));
    }

    // ── POST /api/cdsp/submit ─────────────────────────────────────────────────
    public function submit(Request $request): JsonResponse
    {
        $data  = J::cleanInput($request->all());
        $token = $data['verificationToken'] ?? null;

        if (! $this->otp->isVerifiedToken((string) ($data['teacher_email'] ?? ''), self::SCOPE, is_string($token) ? $token : null)) {
            J::refuse('Verification expired or invalid. Please verify your email again.', 401);
        }

        $d = $this->cdsp->validateRequest($data);

        // The server-side guard: refuse a slot PESO marked unavailable even if the page check was bypassed.
        if ($reason = $this->cdsp->blockedReason($d['event_date'], $d['time_range'])) {
            J::refuse($this->cdsp->blockedMessage($reason));
        }

        $email = mb_strtolower($d['teacher_email']);

        $open = CdspActivity::where('teacher_email', $email)->whereIn('status', [CdspActivity::PENDING, CdspActivity::APPROVED]);

        if ((clone $open)->where('event_date', $d['event_date'])->whereRaw('lower(institution) = ?', [mb_strtolower($d['institution'])])->exists()) {
            J::refuse('You already submitted a request for this institution and date.');
        }
        if ((clone $open)->where('status', CdspActivity::PENDING)->count() >= CdspService::MAX_PENDING_PER_EMAIL) {
            J::refuse('You already have several requests waiting for approval. Please wait for PESO to review them first.');
        }

        $activity = CdspActivity::create([
            'institution'      => $d['institution'],
            'event_date'       => $d['event_date'],
            'time_range'       => $d['time_range'],
            'teacher_name'     => $d['teacher_name'],
            'teacher_email'    => $email,
            'teacher_contact'  => $d['teacher_contact'],
            'teacher_position' => $d['teacher_position'] ?? null,
            'groups'           => $d['participants'],
            'topics'           => $d['topics'],
            'status'           => CdspActivity::PENDING,
        ]);

        $this->cdsp->notifyAdmin($activity);

        return response()->json(['success' => true, 'message' => 'Schedule submitted and pending approval.']);
    }
}