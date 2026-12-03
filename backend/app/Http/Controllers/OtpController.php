<?php

namespace App\Http\Controllers;

use App\Models\Applicant;
use App\Services\JobApplicantService;
use App\Services\OtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * Shared email OTP. "jobs" is the Jobs form, "employer-register" is the employer
 * registration page; the others are for the forms that move to Laravel later.
 * The admin login code is NOT here: it is only reachable through AuthController.
 */
class OtpController extends Controller
{
    private const SCOPES = ['jobs', 'job-fair', 'lra', 'cdsp', 'employer-register'];

    /** Scopes used by applicant forms (employer emails are refused there). */
    private const APPLICANT_SCOPES = ['jobs', 'job-fair', 'lra'];

    public function __construct(
        private OtpService $otp,
        private JobApplicantService $jobs
    ) {
    }

    // ── POST /api/otp/send ────────────────────────────────────────────────────
    // Body: { scope, email, turnstileToken?, formLabel? }
    // Turnstile is only checked when OTP_REQUIRE_TURNSTILE=true in .env.
    public function send(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'scope'          => ['required', Rule::in(self::SCOPES)],
            'email'          => ['required', 'string', 'max:254'],
            'formLabel'      => ['nullable', 'string', 'max:80'],
            'turnstileToken' => ['nullable', 'string', 'max:2048'],
        ], [
            'email.required' => 'Email address is required.',
        ]);

        if ($validator->fails()) {
            return $this->invalid($validator->errors()->first());
        }

        // No employer-email check here on purpose: answering differently for an employer's
        // email would let anyone find out which emails are employer accounts. It is checked
        // in verify(), once the person has proved they own the inbox.

        $result = $this->otp->send(
            strtolower(trim((string) $request->input('email'))),
            (string) $request->input('scope'),
            (string) ($request->input('formLabel') ?: 'PESO Capiz'),
            (string) $request->input('turnstileToken'),
            $request->ip(),
            (bool) config('services.otp.require_turnstile', false)
        );

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    // ── POST /api/otp/verify ──────────────────────────────────────────────────
    // Body: { scope, email, code }
    // Answer: { success, token, returningApplicant? }  (returningApplicant only for "jobs")
    public function verify(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'scope' => ['required', Rule::in(self::SCOPES)],
            'email' => ['required', 'string', 'max:254'],
            'code'  => ['required', 'string', 'max:10'],
        ]);

        if ($validator->fails()) {
            return $this->invalid($validator->errors()->first());
        }

        $email = strtolower(trim((string) $request->input('email')));
        $scope = (string) $request->input('scope');

        $result = $this->otp->verify($email, $scope, (string) $request->input('code'));

        if (! $result['success']) {
            return response()->json($result, 422);
        }

        // Only the inbox owner gets this far, so telling them is safe.
        if (in_array($scope, self::APPLICANT_SCOPES, true)) {
            JobApplicantService::refuseEmployerEmail($email);
        }

        // The code was correct, so this person owns the inbox: only now is it
        // safe to show them their own past application.
        if ($scope === 'jobs') {
            $applicant = Applicant::where('email', $email)->first();
            $result['returningApplicant'] = $applicant ? $this->jobs->summary($applicant) : null;
        }

        return response()->json($result);
    }

    private function invalid(string $message): JsonResponse
    {
        return response()->json(['success' => false, 'error' => $message], 422);
    }
}