<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Adds standard security headers to every API response.
 * The API only returns JSON / files, so the Content-Security-Policy can be
 * fully locked down.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'no-referrer');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
        $response->headers->set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");

        // HTTPS only: tell browsers to keep using HTTPS for this host.
        if ($request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000');
        }

        // Anything signed-in or that changes data must never be cached.
        if ($request->bearerToken() !== null || ! $request->isMethod('GET')) {
            $response->headers->set('Cache-Control', 'no-store, private');
        }

        return $response;
    }
}