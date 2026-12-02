<?php

namespace App\Http\Controllers;

use App\Models\ContactMessage;
use App\Services\ContactService;
use App\Services\JobApplicantService as J;
use App\Services\OtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/** Public "Contact Us": email code (+ Turnstile), then the message is saved and PESO is emailed. OTP scope "contact". */
class ContactController extends Controller
{
    private const SCOPE = 'contact';

    public function __construct(private OtpService $otp, private ContactService $contact)
    {
    }

    // POST /api/contact/otp/send
    public function otpSend(Request $request): JsonResponse
    {
        $d     = J::cleanInput($request->only(['email', 'formLabel', 'turnstileToken']));
        $label = mb_substr(trim(str_replace(['<', '>'], '', (string) ($d['formLabel'] ?? ''))), 0, 80) ?: 'Contact Form';

        return response()->json($this->otp->send(
            (string) ($d['email'] ?? ''),
            self::SCOPE,
            $label,
            isset($d['turnstileToken']) && $d['turnstileToken'] !== '' ? (string) $d['turnstileToken'] : null,
            $request->ip()
        ));
    }

    // POST /api/contact/otp/verify : { success, token }
    public function otpVerify(Request $request): JsonResponse
    {
        $d = J::cleanInput($request->only(['email', 'code']));

        return response()->json($this->otp->verify((string) ($d['email'] ?? ''), self::SCOPE, (string) ($d['code'] ?? '')));
    }

    // POST /api/contact/submit
    public function submit(Request $request): JsonResponse
    {
        // Honeypot: real visitors never see this field. Pretend it worked so a bot learns nothing.
        if ($this->contact->line($request->input('website', '')) !== '') {
            return response()->json(['success' => true]);
        }

        $token = $request->input('verificationToken');
        $email = mb_strtolower($this->contact->line($request->input('email', '')));

        if (! $this->otp->isVerifiedToken($email, self::SCOPE, is_string($token) ? trim($token) : null)) {
            J::refuse('Your email verification has expired or is invalid. Please verify your email again.', 401);
        }

        $d = $this->contact->validate($request->only(['name', 'email', 'subject', 'message']));

        if ($error = $this->contact->limitError($d['email'])) {
            J::refuse($error);
        }

        $m = ContactMessage::create($d + ['status' => ContactMessage::NEW]);

        // The message is saved. A failed email must not make the visitor think it was lost.
        $this->contact->sendConfirmation($m);
        $this->contact->sendStaffNotification($m);

        return response()->json(['success' => true]);
    }
}