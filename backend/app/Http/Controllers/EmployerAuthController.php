<?php

namespace App\Http\Controllers;

use App\Models\EmployerProfile;
use App\Models\User;
use App\Services\EmployerService;
use App\Services\JobApplicantService as J;
use App\Services\OtpService;
use App\Services\TurnstileService;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Validator;

/**
 * Employer accounts: register (email code), sign in (password + emailed code),
 * forgot / reset / change password. Pending and rejected employers only ever
 * get a LIMITED token (documents + status). OTP scopes here are NOT in the
 * public OtpController, so nobody can trigger them from outside.
 */
class EmployerAuthController extends Controller
{
    private const REGISTER = 'employer_register';
    private const LOGIN    = 'employer_login';
    private const RESET    = 'employer_reset';   // forgot password and change password

    private const LOGIN_MAX_FAILS      = 5;
    private const LOGIN_LOCK_SECONDS   = 900;
    private const CHALLENGE_TTL        = 600;
    private const EXISTS_ERROR         = 'An account with this email already exists. Please sign in, or reset your password.';
    private const BAD_CODE_ERROR       = 'Incorrect or expired code. Please try again.';
    private const SESSION_EXPIRED      = 'Your login session expired. Please sign in again.';

    public function __construct(
        private OtpService $otp,
        private TurnstileService $turnstile,
        private EmployerService $accounts
    ) {
    }

    // ── Registration ──────────────────────────────────────────────────────────

    /** POST /api/employer/register/send-code : validates the form, checks Turnstile, emails the code. */
    public function sendRegisterCode(Request $request): JsonResponse
    {
        $d = $this->registrationData($request);

        // Checked before emailing a code, so no verification email is wasted on an existing account.
        if (User::whereRaw('LOWER(email) = ?', [strtolower($d['email'])])->exists()) {
            J::refuse(self::EXISTS_ERROR);
        }

        $sent = $this->otp->send(
            $d['email'],
            self::REGISTER,
            'PESO Capiz Employer account registration',
            (string) $request->input('turnstileToken'),
            $request->ip(),
            (bool) config('services.otp.require_turnstile', false)
        );

        if (! ($sent['success'] ?? false)) {
            J::refuse($sent['error'] ?? OtpService::SEND_FAILED, 429);
        }

        return response()->json(['success' => true]);
    }

    /**
     * POST /api/employer/register : the code proves the email and the account is created.
     *  - New employer: "pending" + a LIMITED token to add documents.
     *  - Email PESO already linked to a company/job: "approved" + full token + the companies are claimed.
     */
    public function register(Request $request): JsonResponse
    {
        $d = $this->registrationData($request);

        $verified = $this->otp->verify($d['email'], self::REGISTER, J::clean($request->input('code')));
        if (! ($verified['success'] ?? false)) {
            J::refuse($verified['error'] ?? self::BAD_CODE_ERROR);
        }

        // Only the inbox owner gets this far, so telling them is safe.
        if (User::whereRaw('LOWER(email) = ?', [strtolower($d['email'])])->exists()) {
            J::refuse(self::EXISTS_ERROR);
        }

        $known = $this->accounts->isKnownEmployer($d['email']);

        try {
            [$user, $profile] = DB::transaction(function () use ($d, $known) {
                // forceFill: email_verified_at is not in User::$fillable and would be dropped silently.
                $user = new User();
                $user->forceFill([
                    'username'          => 'emp_' . substr(md5($d['email']), 0, 16),   // the users table still requires one
                    'first_name'        => $d['firstName'],
                    'middle_name'       => $d['middleName'] ?: null,
                    'last_name'         => $d['lastName'],
                    'age'               => '0',                                         // required by the users table; unused for employers
                    'address'           => '',                                          // present on the users table; unused for employers
                    'contact_number'    => '',
                    'email'             => $d['email'],
                    'password'          => Hash::make($d['password']),
                    'role'              => 'employer',
                    'email_verified_at' => now(),                                       // the code just proved it
                ])->save();

                $profile = EmployerProfile::create([
                    'user_id'     => $user->getKey(),
                    'position'    => $d['position'],
                    'status'      => $known ? 'approved' : 'pending',
                    'reviewed_at' => $known ? now() : null,
                ]);

                return [$user, $profile];
            });
        } catch (QueryException $e) {
            if (in_array((string) $e->getCode(), ['23000', '23505'], true)) {
                J::refuse(self::EXISTS_ERROR);
            }
            throw $e;
        }

        if ($known) {
            $this->accounts->claimLinked($user);
        }
        $this->accounts->audit($d['email'], 'employer_register', null, 'ok', $known ? 'auto-approved: email linked by PESO' : 'pending review');

        return $this->authResponse(
            $user,
            $profile,
            $known ? 'Your account is ready.' : 'Your account was created. Please add your documents. PESO Capiz will review them and email you once your account is approved.'
        );
    }

    // ── Sign in ───────────────────────────────────────────────────────────────

    /** POST /api/employer/login : step 1. Password (+ Turnstile), then an emailed code. */
    public function login(Request $request): JsonResponse
    {
        $email    = strtolower(J::clean($request->input('email')));
        $password = is_string($request->input('password')) ? $request->input('password') : '';

        if ($email === '' || strlen($email) > 254 || $password === '' || strlen($password) > 200) {
            J::refuse('Please enter your email and password.');
        }
        $this->requireTurnstile($request);

        // Locked per email AND address, so a stranger can't lock a real employer out from elsewhere.
        $key = 'employer-login:' . sha1($email . '|' . $request->ip());
        if (RateLimiter::tooManyAttempts($key, self::LOGIN_MAX_FAILS)) {
            J::refuse('Too many failed attempts. Please try again in 15 minutes, or reset your password.', 429);
        }

        $user = User::where('email', $email)->where('role', 'employer')->first();
        $ok   = $user ? Hash::check($password, $user->password) : (Hash::make($password) === null);   // no account: still spend the same time

        if (! $user || ! $ok) {
            RateLimiter::hit($key, self::LOGIN_LOCK_SECONDS);
            J::refuse('Incorrect email or password.');
        }
        RateLimiter::clear($key);

        $profile = $this->accounts->profileFor($user);
        if ($profile->status === 'disabled') {
            J::refuse($this->accounts->statusMessage('disabled'));
        }

        $sent = $this->otp->send($user->email, self::LOGIN, 'PESO Capiz Employer Dashboard sign-in', null, $request->ip(), false);
        if (! ($sent['success'] ?? false)) {
            J::refuse($sent['error'] ?? OtpService::SEND_FAILED, 429);
        }

        return response()->json([
            'success'   => true,
            'challenge' => $this->makeChallenge($user),
            'email'     => $this->maskEmail($user->email),
        ]);
    }

    /** POST /api/employer/login/verify : step 2. Code -> token (limited when the account is not approved). */
    public function verifyLogin(Request $request): JsonResponse
    {
        $user = $this->userFromChallenge((string) $request->input('challenge'));
        if (! $user) {
            return response()->json(['success' => false, 'error' => self::SESSION_EXPIRED, 'expired' => true], 422);
        }

        $result = $this->otp->verify($user->email, self::LOGIN, J::clean($request->input('code')));
        if (! ($result['success'] ?? false)) {
            J::refuse($result['error'] ?? self::BAD_CODE_ERROR);
        }

        $profile = $this->accounts->profileFor($user);
        if ($profile->status === 'disabled') {
            J::refuse($this->accounts->statusMessage('disabled'));
        }

        $user->update(['last_login_at' => now()]);

        return $this->authResponse($user, $profile);
    }

    /** POST /api/employer/login/resend */
    public function resendLogin(Request $request): JsonResponse
    {
        $user = $this->userFromChallenge((string) $request->input('challenge'));
        if (! $user) {
            return response()->json(['success' => false, 'error' => self::SESSION_EXPIRED, 'expired' => true], 422);
        }

        $sent = $this->otp->send($user->email, self::LOGIN, 'PESO Capiz Employer Dashboard sign-in', null, $request->ip(), false);
        if (! ($sent['success'] ?? false)) {
            J::refuse($sent['error'] ?? OtpService::SEND_FAILED, 429);
        }

        return response()->json(['success' => true]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['success' => true]);
    }

    // ── Passwords ─────────────────────────────────────────────────────────────

    /** POST /api/employer/password/forgot : always answers the same, so nobody can probe which emails exist. */
    public function forgot(Request $request): JsonResponse
    {
        $email = strtolower(J::clean($request->input('email')));
        if ($email === '' || strlen($email) > 254 || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            J::refuse('Please enter a valid email address.');
        }
        $this->requireTurnstile($request);

        $user = User::where('email', $email)->where('role', 'employer')->first();
        if ($user && $this->accounts->profileFor($user)->status !== 'disabled') {
            $this->otp->send($email, self::RESET, 'PESO Capiz Employer password setup', null, $request->ip(), false);
        }

        return response()->json(['success' => true]);
    }

    /** POST /api/employer/password/reset : email + code + new password. */
    public function reset(Request $request): JsonResponse
    {
        $email = strtolower(J::clean($request->input('email')));
        $pw    = $this->accounts->checkPassword($request->input('newPassword'), $email);

        $result = $this->otp->verify($email, self::RESET, J::clean($request->input('code')));
        $user   = User::where('email', $email)->where('role', 'employer')->first();

        if (! ($result['success'] ?? false) || ! $user) {
            J::refuse(self::BAD_CODE_ERROR);
        }

        $profile = $this->accounts->profileFor($user);
        if ($profile->status === 'disabled') {
            J::refuse($this->accounts->statusMessage('disabled'));
        }

        $user->update(['password' => Hash::make($pw)]);
        $user->tokens()->delete();   // every old session ends
        $this->accounts->audit($email, 'employer_password_reset', null, 'ok');

        return $this->authResponse(
            $user,
            $profile,
            $profile->status === 'approved'
                ? 'Your password was changed.'
                : 'Your password was changed. ' . $this->accounts->statusMessage($profile->status, $profile->review_note)
        );
    }

    /** POST /api/employer/password/change/send-code (signed in) */
    public function sendChangeCode(Request $request): JsonResponse
    {
        $sent = $this->otp->send($request->user()->email, self::RESET, 'PESO Capiz Employer password change', null, $request->ip(), false);
        if (! ($sent['success'] ?? false)) {
            J::refuse($sent['error'] ?? OtpService::SEND_FAILED, 429);
        }

        return response()->json(['success' => true]);
    }

    /** POST /api/employer/password/change (signed in) : code + new password. */
    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();
        $pw   = $this->accounts->checkPassword($request->input('newPassword'), $user->email);

        $result = $this->otp->verify($user->email, self::RESET, J::clean($request->input('code')));
        if (! ($result['success'] ?? false)) {
            J::refuse($result['error'] ?? self::BAD_CODE_ERROR);
        }

        $user->update(['password' => Hash::make($pw)]);
        $current = $user->currentAccessToken();
        $user->tokens()->when($current, fn ($q) => $q->where('id', '!=', $current->id))->delete();   // other devices are signed out
        $this->accounts->audit($user->email, 'employer_password_change', null, 'ok');

        return response()->json(['success' => true, 'message' => 'Your password was changed.']);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function registrationData(Request $request): array
    {
        $d = [
            'email'      => strtolower(J::clean($request->input('email'))),
            'firstName'  => J::clean($request->input('firstName')),
            'middleName' => J::clean($request->input('middleName')),
            'lastName'   => J::clean($request->input('lastName')),
            'position'   => J::clean($request->input('position')),
        ];

        $name = fn (string $label) => J::pattern(J::NAME_RE, "$label contains invalid characters.");

        $v = Validator::make($d, [
            'email'      => ['required', 'string', 'max:254', 'email:filter'],
            'firstName'  => ['required', 'string', 'max:60', $name('First name')],
            'middleName' => ['nullable', 'string', 'max:60', $name('Middle name')],
            'lastName'   => ['required', 'string', 'max:60', $name('Last name')],
            'position'   => ['required', 'string', 'max:100'],
        ], [
            'email.required'     => 'Email is required.',
            'email.email'        => 'Please enter a valid email address.',
            'firstName.required' => 'First name is required.',
            'lastName.required'  => 'Last name is required.',
            'position.required'  => 'Position is required.',
        ]);
        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }

        $d['password'] = $this->accounts->checkPassword($request->input('password'), $d['email']);

        return $d;
    }

    private function requireTurnstile(Request $request): void
    {
        if (
            config('services.otp.require_turnstile', false)
            && ! $this->turnstile->verify((string) $request->input('turnstileToken'), $request->ip())
        ) {
            J::refuse(TurnstileService::FAILED_MESSAGE);
        }
    }

    private function authResponse(User $user, EmployerProfile $profile, ?string $message = null): JsonResponse
    {
        $approved = $profile->status === 'approved';

        return response()->json([
            'success' => true,
            'pending' => ! $approved,
            'status'  => $profile->status,
            'token'   => $this->accounts->issueToken($user, $approved),
            'user'    => $this->accounts->userArray($user, $profile),
            'message' => $message ?? ($approved ? '' : $this->accounts->statusMessage($profile->status, $profile->review_note)),
        ]);
    }

    private function makeChallenge(User $user): string
    {
        return Crypt::encryptString(json_encode(['uid' => $user->getKey(), 'p' => 'employer', 'exp' => time() + self::CHALLENGE_TTL]));
    }

    private function userFromChallenge(string $challenge): ?User
    {
        try {
            $data = json_decode(Crypt::decryptString($challenge), true);
        } catch (DecryptException) {
            return null;
        }

        if (! is_array($data) || ($data['p'] ?? '') !== 'employer' || ! isset($data['uid'], $data['exp']) || (int) $data['exp'] < time()) {
            return null;
        }

        $user = User::find($data['uid']);

        return ($user && $user->role === 'employer') ? $user : null;
    }

    private function maskEmail(string $email): string
    {
        [$name, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return substr($name, 0, 1) . str_repeat('*', max(1, strlen($name) - 1)) . '@' . $domain;
    }
}