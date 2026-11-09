<?php

namespace App\Services;

use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Throwable;

class OtpService
{
    private const CODE_TTL = 300;
    private const TOKEN_TTL = 1800;
    private const MAX_ATTEMPTS = 5;
    private const COOLDOWN = 60;
    private const MAX_PER_EMAIL_PER_HOUR = 5;
    private const MAX_GLOBAL_PER_HOUR = 50;
    private const TURNSTILE_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

    public function send(string $email, string $scope, string $formLabel, ?string $turnstileToken, ?string $ip = null, bool $requireTurnstile = true): array
    {
        $email = $this->normalize($email);

        if ($email === '') {
            return $this->fail('Email address is required.');
        }

        if (strlen($email) > 254 || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return $this->fail('Please enter a valid email address.');
        }

        if ($requireTurnstile && ! $this->verifyTurnstile($turnstileToken, $ip)) {
            return $this->fail('Security check failed. Please refresh the page and try again.');
        }

        $limitError = $this->checkSendLimits($email, $scope);

        if ($limitError !== null) {
            return $this->fail($limitError);
        }

        try {
            $this->issue($email, $scope, $formLabel);
        } catch (LockTimeoutException $e) {
            return $this->fail("We're busy right now. Please try again in a moment.");
        } catch (Throwable $e) {
            Log::error('[Otp] Send failed: ' . $e->getMessage());

            return $this->fail('We could not send the code. Please try again in a moment.');
        }

        return ['success' => true];
    }

    public function verify(string $email, string $scope, string $code): array
    {
        $email = $this->normalize($email);
        $code = trim($code);

        if ($email === '' || $code === '') {
            return $this->fail('Email and code are required.');
        }

        $codeKey = $this->codeKey($email, $scope);
        $attemptsKey = $this->attemptsKey($email, $scope);

        try {
            $error = Cache::lock($this->lockKey($email, $scope), 10)->block(10, function () use ($email, $scope, $code, $codeKey, $attemptsKey) {
                $attempts = (int) Cache::get($attemptsKey, 0);

                if ($attempts >= self::MAX_ATTEMPTS) {
                    Cache::forget($codeKey);

                    return 'Too many incorrect attempts. Please request a new code.';
                }

                $stored = Cache::get($codeKey);

                if (! is_string($stored) || ! hash_equals($stored, $this->hashCode($email, $scope, $code))) {
                    Cache::put($attemptsKey, $attempts + 1, self::CODE_TTL);

                    return 'Incorrect or expired code. Please try again.';
                }

                Cache::forget($codeKey);
                Cache::forget($attemptsKey);

                return null;
            });
        } catch (LockTimeoutException $e) {
            return $this->fail("We're busy right now. Please try again in a moment.");
        }

        if ($error !== null) {
            return $this->fail($error);
        }

        return [
            'success' => true,
            'token' => $this->signToken($email, $scope),
        ];
    }

    public function isVerifiedToken(string $email, string $scope, ?string $token): bool
    {
        if ($token === null || $token === '') {
            return false;
        }

        $parts = explode('.', $token);

        if (count($parts) !== 2) {
            return false;
        }

        [$payloadB64, $sigB64] = $parts;

        if (! hash_equals($this->sign($payloadB64), $sigB64)) {
            return false;
        }

        $payload = $this->base64UrlDecode($payloadB64);

        if ($payload === false) {
            return false;
        }

        $split = explode('|', $payload);

        if (count($split) !== 3) {
            return false;
        }

        [$tokenEmail, $tokenScope, $expiry] = $split;

        if (! hash_equals($tokenEmail, $this->normalize($email))) {
            return false;
        }

        if (! hash_equals($tokenScope, $scope)) {
            return false;
        }

        return (int) $expiry > time();
    }

    private function issue(string $email, string $scope, string $formLabel): void
    {
        $code = (string) random_int(100000, 999999);
        $label = Str::limit(trim($formLabel) !== '' ? trim($formLabel) : 'PESO Capiz', 80, '');

        Cache::lock($this->lockKey($email, $scope), 10)->block(10, function () use ($email, $scope, $code) {
            Cache::put($this->codeKey($email, $scope), $this->hashCode($email, $scope, $code), self::CODE_TTL);
            Cache::forget($this->attemptsKey($email, $scope));
        });

        $html =
            '<div style="font-family: Arial, sans-serif; max-width: 480px; color: #222;">' .
                '<p>Mabuhay!</p>' .
                '<p>Here is your verification code for <strong>' . e($label) . '</strong>:</p>' .
                '<p style="font-size: 28px; font-weight: 700; letter-spacing: 6px; margin: 20px 0;">' . $code . '</p>' .
                "<p>This code expires in 5 minutes. If you didn't request this, you can safely ignore this email.</p>" .
                '<p>Thank you.<br><strong>PESO Capiz</strong></p>' .
            '</div>';

        Mail::html($html, function ($message) use ($email) {
            $message->to($email)->subject('Your PESO Capiz Verification Code');
        });
    }

    private function checkSendLimits(string $email, string $scope): ?string
    {
        $hour = intdiv(time(), 3600);
        $cooldownKey = 'otp:cd:' . $scope . ':' . $email;
        $emailKey = 'otp:h:' . $hour . ':' . $scope . ':' . $email;
        $globalKey = 'otp:hg:' . $hour;

        try {
            return Cache::lock('otp:send-limits', 10)->block(10, function () use ($cooldownKey, $emailKey, $globalKey) {
                if (Cache::has($cooldownKey)) {
                    return 'Please wait a minute before requesting another code.';
                }

                $emailCount = (int) Cache::get($emailKey, 0);

                if ($emailCount >= self::MAX_PER_EMAIL_PER_HOUR) {
                    return 'Too many codes requested for this email. Please try again in an hour.';
                }

                $globalCount = (int) Cache::get($globalKey, 0);

                if ($globalCount >= self::MAX_GLOBAL_PER_HOUR) {
                    Log::warning('[Otp] Global hourly cap reached (' . $globalCount . ').');

                    return "We're receiving a lot of requests right now. Please try again in a little while.";
                }

                Cache::put($cooldownKey, 1, self::COOLDOWN);
                Cache::put($emailKey, $emailCount + 1, 3600);
                Cache::put($globalKey, $globalCount + 1, 3600);

                return null;
            });
        } catch (LockTimeoutException $e) {
            return "We're busy right now. Please try again in a moment.";
        }
    }

    private function verifyTurnstile(?string $token, ?string $ip): bool
    {
        $secret = config('services.turnstile.secret');

        if (! $token || ! $secret) {
            Log::warning('[Otp] Turnstile token or secret missing.');

            return false;
        }

        try {
            $response = Http::asForm()->timeout(10)->post(self::TURNSTILE_URL, array_filter([
                'secret' => $secret,
                'response' => $token,
                'remoteip' => $ip,
            ]));

            return $response->json('success') === true;
        } catch (Throwable $e) {
            Log::error('[Otp] Turnstile error: ' . $e->getMessage());

            return false;
        }
    }

    private function signToken(string $email, string $scope): string
    {
        $payload = $email . '|' . $scope . '|' . (time() + self::TOKEN_TTL);
        $payloadB64 = $this->base64UrlEncode($payload);

        return $payloadB64 . '.' . $this->sign($payloadB64);
    }

    private function sign(string $value): string
    {
        return $this->base64UrlEncode(hash_hmac('sha256', $value, $this->secret(), true));
    }

    private function hashCode(string $email, string $scope, string $code): string
    {
        return hash_hmac('sha256', $scope . '|' . $email . '|' . $code, $this->secret());
    }

    private function secret(): string
    {
        return (string) (config('services.otp.secret') ?: config('app.key'));
    }

    private function normalize(string $email): string
    {
        return strtolower(trim($email));
    }

    private function codeKey(string $email, string $scope): string
    {
        return 'otp:code:' . $scope . ':' . $email;
    }

    private function attemptsKey(string $email, string $scope): string
    {
        return 'otp:attempts:' . $scope . ':' . $email;
    }

    private function lockKey(string $email, string $scope): string
    {
        return 'otp:lock:' . $scope . ':' . $email;
    }

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    private function base64UrlDecode(string $value): string|false
    {
        return base64_decode(strtr($value, '-_', '+/'), true);
    }

    private function fail(string $message): array
    {
        return ['success' => false, 'error' => $message];
    }
}