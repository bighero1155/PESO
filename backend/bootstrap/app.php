<?php

use App\Http\Middleware\EnsureEmployer;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Render sits behind proxies; this makes $request->ip() and https detection correct.
        // Only Render's own (private network) hops are trusted, so every internal hop is skipped
        // and $request->ip() is the real visitor: per-person rate limits and the Turnstile check
        // then work per visitor. A fake X-Forwarded-For sent by a visitor is still ignored,
        // because it sits to the left of the address Render itself adds.
        $middleware->trustProxies(at: [
            '127.0.0.1', '::1',
            '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16',
            'fc00::/7',
        ]);

        // Security headers on every /api response.
        $middleware->api(append: [
            SecurityHeaders::class,
        ]);

        // employer:approved  -> dashboard routes      employer:account -> documents / status
        $middleware->alias([
            'employer' => EnsureEmployer::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(
            fn ($request, $e) => $request->is('api/*') || $request->expectsJson()
        );
    })->create();