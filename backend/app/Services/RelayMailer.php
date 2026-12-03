<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Talks to the Apps Script relay (OTP email, referral email, confirmation
 * email, Turnstile check, employer Drive check, employer review email,
 * applicant status email). Every request is signed with HMAC-SHA256:
 *   signature = HMAC(RELAY_SECRET, "{timestamp}.{nonce}.{payload}")
 * Never throws: every method returns at least ['success' => bool, 'error' => ?string].
 * On success, any extra fields the relay answered with (e.g. name, mimeType, size) are included.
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

    // ── Employer module ───────────────────────────────────────────────────────

    /**
     * Checks the Drive file (exists, shared with "anyone with the link").
     * On success the answer also has: name, mimeType, size.
     * Drive can be slow, so it gets a longer timeout.
     */
    public function checkDriveFile(string $fileId): array
    {
        return $this->send(['type' => 'drive_check', 'fileId' => $fileId], 30);
    }

    /** Approval / rejection email. $decision = approved | rejected. */
    public function sendReview(string $to, string $name, string $decision, ?string $note = null): array
    {
        return $this->send([
            'type'     => 'employer_review',
            'to'       => $to,
            'name'     => $name,
            'decision' => $decision,
            'note'     => (string) $note,
        ]);
    }

    /** Email to the applicant when the employer moves them to Interview / Hired / Not selected. The private note is never sent. */
    public function sendApplicantStatus(string $to, string $fullName, string $company, string $position, string $status): array
    {
        return $this->send([
            'type'     => 'applicant_status',
            'to'       => $to,
            'fullName' => $fullName,
            'company'  => $company,
            'position' => $position,
            'status'   => $status,
        ]);
    }

    // ── Signed request ────────────────────────────────────────────────────────

    public function send(array $payload, int $timeout = self::TIMEOUT_SECONDS): array
    {
        $url    = (string) config('services.relay.url');
        $secret = (string) config('services.relay.secret');

        if ($url === '' || strlen($secret) < 32) {
            Log::error('[Relay] RELAY_URL is missing or RELAY_SECRET is shorter than 32 characters.');

            return $this->fail(self::SEND_FAILED);
        }

        // Keep the payload pure ASCII: characters like Ñ, – or emoji are written as \uXXXX.
        // Apps Script signs the text with a different byte encoding than PHP for non-ASCII
        // characters, so the signature only matches when every character is ASCII.
        // (JSON.parse on the relay turns \uXXXX back into the real characters.)
        $json = json_encode($payload, JSON_UNESCAPED_SLASHES);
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
                $response = Http::timeout($timeout)
                    ->withOptions(['verify' => $this->verifyOption()])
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
                // Keep the relay's extra fields (name, mimeType, size...) for the caller.
                return array_merge($data, ['success' => true, 'error' => null]);
            }

            // The relay answered and said no (bad signature, quota, bad input...).
            // Retrying won't change that.
            $error = is_string($data['error'] ?? null) && $data['error'] !== '' ? $data['error'] : $lastError;
            Log::warning("[Relay] {$payload['type']} refused: $error");

            return $this->fail($error);
        }

        return $this->fail($lastError);
    }

    /** A Windows CA bundle path must not break the server: use it only if the file exists here. */
    private function verifyOption(): bool|string
    {
        $ca = config('services.relay.ca_bundle');
        if ($ca && is_file((string) $ca)) {
            return (string) $ca;
        }

        $verify = filter_var(config('services.relay.verify', true), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);

        return $verify ?? true;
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