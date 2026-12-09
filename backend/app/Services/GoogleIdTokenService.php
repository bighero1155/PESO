<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Checks a "Sign in with Google" ID token with Google itself (tokeninfo checks the
 * signature and expiry), then makes sure it was issued for OUR client ID and that
 * Google has verified the email. Fails closed: any doubt returns null.
 */
class GoogleIdTokenService
{
    private const TOKENINFO = 'https://oauth2.googleapis.com/tokeninfo';
    private const ISSUERS   = ['accounts.google.com', 'https://accounts.google.com'];

    /** @return array{email:string, firstName:string, lastName:string}|null */
    public function verify(?string $idToken): ?array
    {
        $idToken  = trim((string) $idToken);
        $clientId = (string) config('services.google.client_id');

        if ($clientId === '' || $idToken === '' || strlen($idToken) > 4096 || ! preg_match('/^[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+$/', $idToken)) {
            return null;
        }

        try {
            $res = Http::timeout(10)
                ->withOptions(['verify' => $this->verifyOption()])
                ->get(self::TOKENINFO, ['id_token' => $idToken]);
        } catch (Throwable $e) {
            Log::warning('Google sign-in: tokeninfo request failed', ['error' => $e->getMessage()]);
            return null;
        }

        if (! $res->ok()) {
            return null;   // invalid, expired or forged token
        }

        $c = $res->json();
        if (! is_array($c)) {
            return null;
        }

        $email = strtolower(trim((string) ($c['email'] ?? '')));

        $ok = hash_equals($clientId, (string) ($c['aud'] ?? ''))
            && in_array((string) ($c['iss'] ?? ''), self::ISSUERS, true)
            && in_array($c['email_verified'] ?? null, [true, 'true'], true)
            && (int) ($c['exp'] ?? 0) > time()
            && $email !== '' && strlen($email) <= 254
            && filter_var($email, FILTER_VALIDATE_EMAIL);

        if (! $ok) {
            return null;
        }

        return [
            'email'     => $email,
            'firstName' => mb_substr(trim((string) ($c['given_name'] ?? '')), 0, 60),
            'lastName'  => mb_substr(trim((string) ($c['family_name'] ?? '')), 0, 60),
        ];
    }

    /** Same CA handling as the relay, so local Windows (XAMPP) works too. */
    private function verifyOption(): bool|string
    {
        $ca = config('services.relay.ca_bundle');
        if ($ca && is_file((string) $ca)) {
            return (string) $ca;
        }

        $verify = filter_var(config('services.relay.verify', true), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);

        return $verify ?? true;
    }
}
