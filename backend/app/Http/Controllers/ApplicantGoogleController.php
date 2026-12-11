<?php

namespace App\Http\Controllers;

use App\Models\Applicant;
use App\Services\GoogleIdTokenService;
use App\Services\JobApplicantService as J;
use App\Services\JobFairService;
use App\Services\OtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/**
 * "Continue with Google" on the public forms (Job Matching, Job Fair, LRA, SRA, CDSP, Contact Us).
 *
 * It replaces only the emailed 6-digit code: Google proves the person owns the
 * email, and this answers with exactly what a correct code gives
 * ({ success, token, returningApplicant }). The forms then submit as usual, and
 * every submit endpoint keeps checking that token, so nothing else changes.
 *
 * Nothing is kept here: no session, no cookie, no Google data stored. Google only
 * sends the name and email, and only the email (in the short-lived token) is used.
 */
class ApplicantGoogleController extends Controller
{
    /** form => OTP scope (same scopes the email codes use). */
    private const FORMS = [
        'jobs' => 'jobs',
        'fair' => 'jobfair',
        'lra'  => 'lra',
        'sra'  => 'sra',
        'cdsp'    => 'cdsp',      // CDSP teacher request
        'contact' => 'contact',   // Contact Us
    ];

    /** Forms whose code step refuses emails that belong to an account (employer, admin). */
    private const APPLICANT_FORMS = ['jobs', 'fair', 'lra', 'sra'];

    public function __construct(
        private GoogleIdTokenService $google,
        private OtpService $otp,
        private J $jobs,
        private JobFairService $fairs
    ) {
    }

    /** POST /api/google/verify : { credential, form } */
    public function verify(Request $request): JsonResponse
    {
        $form = (string) $request->input('form');
        if (! isset(self::FORMS[$form])) {
            J::refuse('Unknown form.');
        }

        $g = $this->google->verify((string) $request->input('credential'));
        if (! $g) {
            J::refuse('Google sign-in failed. Please try again, or verify your email with a code instead.');
        }

        // Same rules as sending a code on that form.
        $isApplicantForm = in_array($form, self::APPLICANT_FORMS, true);
        if ($isApplicantForm) {
            J::refuseAccountEmail($g['email']);   // emails that belong to an account (employer, admin)
        }

        $applicant = $isApplicantForm ? Applicant::where('email', $g['email'])->first() : null;
        $returning = null;
        if ($applicant) {
            $returning = $form === 'jobs'
                ? $this->jobs->summary($applicant)
                : $this->fairs->summary($applicant, $form);
        }

        return response()->json([
            'success'            => true,
            'token'              => $this->otp->tokenForVerifiedEmail($g['email'], self::FORMS[$form]),
            'email'              => $g['email'],
            'firstName'          => $g['firstName'],
            'lastName'           => $g['lastName'],
            'returningApplicant' => $returning,
        ]);
    }
}
