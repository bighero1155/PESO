<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Talks to the Apps Script relay (OTP email, referral email, confirmation
 * email, Turnstile check). Every request is signed with HMAC-SHA256:
 *   signature = HMAC(RELAY_SECRET, "{timestamp}.{nonce}.{payload}")
 * Never throws: every method returns ['success' => bool, 'error' => ?string].
 */
class RelayMailer
{
    private const TIMEOUT_SECONDS = 10;
    private const ATTEMPTS        = 2;     // first try + one retry
    private const RETRY_DELAY_MS  = 300;

    public const SEND_FAILED = 'We could not send the email right now. Please try again.';

    // ── Public helpers ────────────────────────────────────────────────────────

    /** 6-digit verification code. */
    public function otp(string $to, string $code, string $formLabel = 'PESO Capiz'): array
    {
        return $this->send([
            'type'      => 'otp',
            'to'        => $to,
            'code'      => $code,
            'formLabel' => $formLabel,
        ]);
    }

    /**
     * One email to an employer.
     * $applicant: fullName, email, contact, address, preferredOccupation, educationLabel, resumeLink
     * $positions: [['company' => '...', 'position' => '...'], ...]
     */
    public function referral(string $to, array $applicant, array $positions): array
    {
        return $this->send([
            'type'      => 'referral',
            'to'        => $to,
            'applicant' => $applicant,
            'positions' => array_values($positions),
        ]);
    }

    /** Confirmation email to the applicant (same shape as referral()). */
    public function confirmation(string $to, array $applicant, array $positions): array
    {
        return $this->send([
            'type'      => 'confirmation',
            'to'        => $to,
            'applicant' => $applicant,
            'positions' => array_values($positions),
        ]);
    }

    /** Cloudflare Turnstile check, done inside the relay. */
    public function turnstile(string $token, ?string $ip = null): array
    {
        $payload = ['type' => 'turnstile', 'token' => $token];
        if ($ip) {
            $payload['ip'] = $ip;
        }

        return $this->send($payload);
    }

    // ── Signed request ────────────────────────────────────────────────────────

    public function send(array $payload): array
    {
        $url    = (string) config('services.relay.url');
        $secret = (string) config('services.relay.secret');

        if ($url === '' || strlen($secret) < 32) {
            Log::error('[Relay] RELAY_URL is missing or RELAY_SECRET is shorter than 32 characters.');

            return $this->fail(self::SEND_FAILED);
        }

        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) {
            return $this->fail(self::SEND_FAILED);
        }

        $lastError = self::SEND_FAILED;

        for ($attempt = 1; $attempt <= self::ATTEMPTS; $attempt++) {
            // A NEW timestamp and nonce for every attempt. The relay accepts each
            // nonce only once, so re-sending the same one would be refused.
            $timestamp = (string) time();
            $nonce     = bin2hex(random_bytes(16));
            $signature = hash_hmac('sha256', "$timestamp.$nonce.$json", $secret);

            try {
                $verify = config('services.relay.ca_bundle') ?: config('services.relay.verify', true);

                $response = Http::timeout(self::TIMEOUT_SECONDS)
                    ->withOptions(['verify' => $verify])
                    ->acceptJson()
                    ->asJson()
                    ->post($url, [
                        'timestamp' => $timestamp,
                        'nonce'     => $nonce,
                        'signature' => $signature,
                        'payload'   => $json,   // a JSON string, not an array
                    ]);
            } catch (Throwable $e) {
                Log::warning("[Relay] Attempt $attempt failed: " . $e->getMessage());
                $this->pause($attempt);
                continue;
            }

            $data = $response->json();

            if (! $response->successful() || ! is_array($data)) {
                Log::warning("[Relay] Attempt $attempt got HTTP {$response->status()} / unreadable body.");
                $this->pause($attempt);
                continue;
            }

            // Apps Script answers HTTP 200 even for errors, so read "success".
            if (($data['success'] ?? false) === true) {
                return ['success' => true, 'error' => null];
            }

            // The relay answered and said no (bad signature, quota, bad input...).
            // Retrying won't change that.
            $error = is_string($data['error'] ?? null) && $data['error'] !== '' ? $data['error'] : $lastError;
            Log::warning("[Relay] {$payload['type']} refused: $error");

            return $this->fail($error);
        }

        return $this->fail($lastError);
    }

    private function fail(string $error): array
    {
        return ['success' => false, 'error' => $error];
    }

    private function pause(int $attempt): void
    {
        if ($attempt < self::ATTEMPTS) {
            usleep(self::RETRY_DELAY_MS * 1000);
        }
    }
}