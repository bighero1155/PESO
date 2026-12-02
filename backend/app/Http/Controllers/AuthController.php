<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\User;
use App\Services\OtpService;
use App\Services\TurnstileService;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Admin sign-in (password -> emailed code -> token), logout and "me".
 * Employers use EmployerAuthController, so the old employer login/register
 * methods that used to live here were removed (they had no route).
 */
class AuthController extends Controller
{
    /** OtpService scope for the admin's emailed login code. */
    private const ADMIN_OTP_SCOPE = 'admin_login';

    /** How long the admin has to enter the emailed code after the password step. */
    private const LOGIN_CHALLENGE_TTL = 600;

    /** Wrong passwords allowed (per account + IP) before a temporary lock. */
    private const PASSWORD_MAX_FAILS = 5;

    /** Wrong codes allowed (per admin account) before a temporary lock. */
    private const CODE_MAX_FAILS = 5;

    /** Lock window in seconds (15 minutes). */
    private const LOCK_SECONDS = 900;

    public function __construct(
        private OtpService $otp,
        private TurnstileService $turnstile
    ) {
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
            'identifier'     => 'required|string|max:255',
            'password'       => 'required|string|max:255',
            'turnstileToken' => 'nullable|string|max:2048',
        ]);

        $identifier = strtolower(trim((string) $request->identifier));
        $ip         = (string) $request->ip();
        $lockKey    = $this->passwordKey($identifier, $ip);

        // Too many wrong passwords for this account from this IP: stop here.
        if (RateLimiter::tooManyAttempts($lockKey, self::PASSWORD_MAX_FAILS)) {
            $this->audit(null, 'admin.login', 'unknown account', 'blocked', "Locked out, ip $ip");

            throw ValidationException::withMessages([
                'identifier' => [$this->lockMessage(RateLimiter::availableIn($lockKey))],
            ]);
        }

        // Bot check (only enforced when OTP_REQUIRE_TURNSTILE=true).
        if (
            config('services.otp.require_turnstile', false)
            && ! $this->turnstile->verify((string) $request->input('turnstileToken'), $ip)
        ) {
            throw ValidationException::withMessages([
                'identifier' => [TurnstileService::FAILED_MESSAGE],
            ]);
        }

        $user = $this->findByIdentifier($identifier);

        // Always hash once, even for unknown accounts, so the reply time does
        // not reveal whether the account exists.
        if ($user) {
            $passwordOk = Hash::check((string) $request->password, $user->password);
        } else {
            Hash::make((string) $request->password);
            $passwordOk = false;
        }

        if (! $user || ! $passwordOk || $user->role !== 'admin') {
            RateLimiter::hit($lockKey, self::LOCK_SECONDS);
            $this->audit(
                $user,
                'admin.login',
                $user ? "user #{$user->getKey()}" : 'unknown account',
                'failed',
                "Wrong credentials, ip $ip"
            );

            throw ValidationException::withMessages([
                'identifier' => ['The provided credentials are incorrect.'],
            ]);
        }

        $sent = $this->otp->send(
            $user->email,
            self::ADMIN_OTP_SCOPE,
            'PESO Capiz admin login',
            null,
            $ip,
            false // Turnstile was already checked above
        );

        if (! ($sent['success'] ?? false)) {
            return response()->json(['error' => $sent['error'] ?? OtpService::SEND_FAILED], 429);
        }

        // Password was right: the wrong-password counter starts over.
        RateLimiter::clear($lockKey);
        $this->audit($user, 'admin.login.password', "user #{$user->getKey()}", 'success', "Code emailed, ip $ip");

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

        $ip      = (string) $request->ip();
        $codeKey = $this->codeKey($user);

        if (RateLimiter::tooManyAttempts($codeKey, self::CODE_MAX_FAILS)) {
            $this->audit($user, 'admin.login.code', "user #{$user->getKey()}", 'blocked', "Code locked, ip $ip");

            return response()->json([
                'error' => $this->lockMessage(RateLimiter::availableIn($codeKey)),
            ], 429);
        }

        $result = $this->otp->verify($user->email, self::ADMIN_OTP_SCOPE, (string) $request->code);

        if (! ($result['success'] ?? false)) {
            RateLimiter::hit($codeKey, self::LOCK_SECONDS);
            $this->audit($user, 'admin.login.code', "user #{$user->getKey()}", 'failed', "Wrong or expired code, ip $ip");

            return response()->json(['error' => $result['error'] ?? 'Incorrect or expired code.'], 422);
        }

        RateLimiter::clear($codeKey);
        $this->audit($user, 'admin.login', "user #{$user->getKey()}", 'success', "Signed in, ip $ip");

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

        $codeKey = $this->codeKey($user);
        if (RateLimiter::tooManyAttempts($codeKey, self::CODE_MAX_FAILS)) {
            return response()->json([
                'error' => $this->lockMessage(RateLimiter::availableIn($codeKey)),
            ], 429);
        }

        $sent = $this->otp->send($user->email, self::ADMIN_OTP_SCOPE, 'PESO Capiz admin login', null, (string) $request->ip(), false);

        if (! ($sent['success'] ?? false)) {
            return response()->json(['error' => $sent['error'] ?? OtpService::SEND_FAILED], 429);
        }

        return response()->json(['success' => true]);
    }

    public function logout(Request $request)
    {
        $user = $request->user();
        $user->currentAccessToken()->delete();
        $this->audit($user, 'admin.logout', "user #{$user->getKey()}", 'success', 'ip ' . $request->ip());

        return response()->json(['message' => 'Successfully logged out']);
    }

    public function me(Request $request)
    {
        return response()->json($request->user());
    }

    // ── helpers ───────────────────────────────────────────────────────────────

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

    /** Counter key for wrong passwords: one per typed account name + IP. */
    private function passwordKey(string $identifier, string $ip): string
    {
        return 'admin-pw:' . sha1($identifier . '|' . $ip);
    }

    /** Counter key for wrong emailed codes: one per admin account. */
    private function codeKey(User $user): string
    {
        return 'admin-code:' . $user->getKey();
    }

    private function lockMessage(int $seconds): string
    {
        $minutes = max(1, (int) ceil($seconds / 60));

        return "Too many failed attempts. Please try again in $minutes minute" . ($minutes === 1 ? '' : 's') . '.';
    }

    /**
     * Writes a row to audit_logs. Never throws and never stores passwords or
     * codes. The typed account name is NOT stored (people sometimes type their
     * password in that box); only the matched user id.
     */
    private function audit(?User $user, string $action, string $target, string $status, string $detail = ''): void
    {
        try {
            (new AuditLog())->forceFill([
                'actor'  => $user ? ($user->username ?: $user->email) : 'anonymous',
                'action' => $action,
                'target' => $target,
                'status' => $status,
                'detail' => mb_substr($detail, 0, 500),
            ])->save();
        } catch (Throwable $e) {
            Log::warning('[Auth] Could not write audit log: ' . $e->getMessage());
        }
    }
}