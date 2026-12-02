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
        // Render sits behind a proxy; this makes $request->ip() and https detection correct.
        $middleware->trustProxies(at: '*');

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