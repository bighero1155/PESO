<?php

namespace App\Services;

/**
 * Verifies a Cloudflare Turnstile token. The check runs inside the Apps Script
 * relay, which holds TURNSTILE_SECRET_KEY, so the secret is never in Laravel.
 * Fails closed: no token, relay down or a bad token all return false.
 */
class TurnstileService
{
    public const FAILED_MESSAGE = 'Security check failed. Please refresh the page and try again.';

    public function __construct(private RelayMailer $relay)
    {
    }

    public function verify(?string $token, ?string $ip = null): bool
    {
        $token = trim((string) $token);

        if ($token === '' || strlen($token) > 2048) {
            return false;
        }

        return $this->relay->turnstile($token, $ip)['success'];
    }
}