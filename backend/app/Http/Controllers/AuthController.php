<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\OtpService;
use App\Services\TurnstileService;
use Illuminate\Auth\Events\Verified;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** OtpService scope for the admin's emailed login code. */
    private const ADMIN_OTP_SCOPE = 'admin_login';

    /** OtpService scope for employer email verification (register + verify later). */
    private const EMPLOYER_OTP_SCOPE = 'employer-register';

    /** How long the admin has to enter the emailed code after the password step. */
    private const LOGIN_CHALLENGE_TTL = 600;

    public function __construct(
        private OtpService $otp,
        private TurnstileService $turnstile
    ) {
    }

    /**
     * Employer login (password -> token). The admin can NOT sign in here: the
     * admin goes through adminLogin() + verifyLoginOtp() so the emailed code
     * can't be skipped.
     */
    public function login(Request $request)
    {
        $request->validate([
            'identifier' => 'required|string',
            'password'   => 'required|string',
        ]);

        $user = $this->findByIdentifier((string) $request->identifier);

        if (! $user || ! Hash::check($request->password, $user->password)) {
            throw ValidationException::withMessages([
                'identifier' => ['The provided credentials are incorrect.'],
            ]);
        }

        if ($user->role === 'admin') {
            throw ValidationException::withMessages([
                'identifier' => ['Administrators must sign in from the admin login page.'],
            ]);
        }

        // Only employers (and the admin, handled above) have accounts.
        if ($user->role !== 'employer') {
            throw ValidationException::withMessages([
                'identifier' => ['The provided credentials are incorrect.'],
            ]);
        }

        if (is_null($user->email_verified_at)) {
            return response()->json([
                'message'    => 'Please verify your email before logging in. Check your inbox.',
                'unverified' => true,
                'email'      => $user->email,
            ], 403);
        }

        return $this->issueToken($user);
    }

    /**
     * Admin login, step 1: password (+ Turnstile). If it is right, a 6-digit
     * code is emailed and NO token is issued yet. The reply carries a
     * short-lived encrypted "challenge" that comes back, with the code, to
     * verifyLoginOtp().
     */
    public function adminLogin(Request $request)
    {
        $request->validate([
            'identifier'     => 'required|string',
            'password'       => 'required|string',
            'turnstileToken' => 'nullable|string|max:2048',
        ]);

        // Bot check first (only enforced when OTP_REQUIRE_TURNSTILE=true).
        if (
            config('services.otp.require_turnstile', false)
            && ! $this->turnstile->verify((string) $request->input('turnstileToken'), $request->ip())
        ) {
            throw ValidationException::withMessages([
                'identifier' => [TurnstileService::FAILED_MESSAGE],
            ]);
        }

        $user = $this->findByIdentifier((string) $request->identifier);

        if (! $user || $user->role !== 'admin' || ! Hash::check($request->password, $user->password)) {
            throw ValidationException::withMessages([
                'identifier' => ['The provided credentials are incorrect.'],
            ]);
        }

        $sent = $this->otp->send(
            $user->email,
            self::ADMIN_OTP_SCOPE,
            'PESO Capiz admin login',
            null,
            $request->ip(),
            false // Turnstile was already checked above
        );

        if (! ($sent['success'] ?? false)) {
            return response()->json(['error' => $sent['error'] ?? OtpService::SEND_FAILED], 429);
        }

        return response()->json([
            'requiresOtp' => true,
            'challenge'   => $this->makeLoginChallenge($user),
            'email'       => $this->maskEmail($user->email),
        ]);
    }

    /** Step 2 of admin login: the emailed code + the challenge from step 1 -> token. */
    public function verifyLoginOtp(Request $request)
    {
        $request->validate([
            'challenge' => 'required|string|max:2048',
            'code'      => 'required|string|max:12',
        ]);

        $user = $this->userFromChallenge((string) $request->challenge);

        if (! $user) {
            return response()->json([
                'error'   => 'Your login session expired. Please sign in again.',
                'expired' => true,
            ], 422);
        }

        $result = $this->otp->verify($user->email, self::ADMIN_OTP_SCOPE, (string) $request->code);

        if (! ($result['success'] ?? false)) {
            return response()->json(['error' => $result['error'] ?? 'Incorrect or expired code.'], 422);
        }

        return $this->issueToken($user);
    }

    /** Emails a fresh admin code (the OtpService cooldown and hourly limits still apply). */
    public function resendLoginOtp(Request $request)
    {
        $request->validate([
            'challenge' => 'required|string|max:2048',
        ]);

        $user = $this->userFromChallenge((string) $request->challenge);

        if (! $user) {
            return response()->json([
                'error'   => 'Your login session expired. Please sign in again.',
                'expired' => true,
            ], 422);
        }

        $sent = $this->otp->send($user->email, self::ADMIN_OTP_SCOPE, 'PESO Capiz admin login', null, $request->ip(), false);

        if (! ($sent['success'] ?? false)) {
            return response()->json(['error' => $sent['error'] ?? OtpService::SEND_FAILED], 429);
        }

        return response()->json(['success' => true]);
    }

    private function findByIdentifier(string $identifier): ?User
    {
        $identifier = trim($identifier);
        $field      = filter_var($identifier, FILTER_VALIDATE_EMAIL) ? 'email' : 'username';

        return User::where($field, strtolower($identifier))->first();
    }

    private function issueToken(User $user)
    {
        // One live admin session at a time: signing in again revokes older tokens.
        if ($user->role === 'admin') {
            $user->tokens()->delete();
        }

        $user->update(['last_login_at' => now()]);

        return response()->json([
            'token' => $user->createToken('auth_token')->plainTextToken,
            'user'  => $user,
        ]);
    }

    /** Encrypted + expiring proof that this person just passed the password step. */
    private function makeLoginChallenge(User $user): string
    {
        return Crypt::encryptString(json_encode([
            'uid' => $user->getKey(),
            'exp' => time() + self::LOGIN_CHALLENGE_TTL,
        ]));
    }

    private function userFromChallenge(string $challenge): ?User
    {
        try {
            $data = json_decode(Crypt::decryptString($challenge), true);
        } catch (DecryptException $e) {
            return null;
        }

        if (! is_array($data) || ! isset($data['uid'], $data['exp']) || (int) $data['exp'] < time()) {
            return null;
        }

        $user = User::find($data['uid']);

        return ($user && $user->role === 'admin') ? $user : null;
    }

    /** "alexvincent@gmail.com" -> "a*********@gmail.com" */
    private function maskEmail(string $email): string
    {
        [$name, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return substr($name, 0, 1) . str_repeat('*', max(1, strlen($name) - 1)) . '@' . $domain;
    }

    /**
     * Public registration is for EMPLOYERS only. The admin account comes from
     * the seeder and can never be created here.
     *
     * The page first calls POST /api/otp/send and /api/otp/verify with scope
     * "employer-register", then sends the returned token as verificationToken.
     */
    public function register(Request $request)
    {
        $request->validate([
            'first_name'         => 'nullable|string|max:55',
            'middle_name'        => 'nullable|string|max:55',
            'last_name'          => 'nullable|string|max:55',
            'age'                => 'required|string|max:3',
            'address'            => 'nullable|string|max:255',
            'contact_number'     => 'nullable|string|max:55|unique:users,contact_number',
            'username'           => 'required|string|max:55|unique:users,username',
            'section'            => 'nullable|string|max:55',
            'school'             => 'nullable|string|max:255',
            'email'              => 'required|email|unique:users,email',
            'password'           => 'required|string|min:8',
            'role'               => 'nullable|in:employer',
            'verificationToken'  => 'required|string',
        ]);

        $email = strtolower(trim((string) $request->email));

        if (! $this->otp->isVerifiedToken($email, self::EMPLOYER_OTP_SCOPE, (string) $request->verificationToken)) {
            throw ValidationException::withMessages([
                'email' => ['Your email verification has expired or is invalid. Please verify your email again.'],
            ]);
        }

        User::create([
            'first_name'        => $request->first_name,
            'middle_name'       => $request->middle_name,
            'last_name'         => $request->last_name,
            'age'               => $request->age,
            'address'           => $request->address,
            'contact_number'    => $request->contact_number,
            'username'          => strtolower($request->username),
            'section'           => $request->section,
            'school'            => $request->school,
            'email'             => $email,
            'password'          => Hash::make($request->password),
            'role'              => 'employer',
            'email_verified_at' => now(), // OTP already proved this
        ]);

        return response()->json([
            'message' => 'Registration successful. You can now log in.',
        ], 201);
    }

    /**
     * For an employer who registered before OTP existed and is still unverified:
     * the page verifies the email with scope "employer-register", then calls this.
     */
    public function verifyEmailOtp(Request $request)
    {
        $request->validate([
            'email'             => 'required|email',
            'verificationToken' => 'required|string',
        ]);

        $email = strtolower(trim((string) $request->email));
        $user  = User::where('email', $email)->first();

        if (! $user) {
            return response()->json(['message' => 'User not found.'], 404);
        }

        if ($user->hasVerifiedEmail()) {
            return response()->json(['message' => 'Email is already verified.'], 400);
        }

        if (! $this->otp->isVerifiedToken($email, self::EMPLOYER_OTP_SCOPE, (string) $request->verificationToken)) {
            throw ValidationException::withMessages([
                'email' => ['Your verification code has expired or is invalid. Please try again.'],
            ]);
        }

        $user->markEmailAsVerified();
        event(new Verified($user));

        return response()->json(['message' => 'Email verified. You can now log in.']);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Successfully logged out']);
    }

    public function me(Request $request)
    {
        return response()->json($request->user());
    }
}