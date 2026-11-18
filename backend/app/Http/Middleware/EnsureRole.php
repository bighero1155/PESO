<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Allows only the listed roles. Use after auth:sanctum, e.g.
 *   Route::middleware([EnsureRole::class . ':employer,admin'])
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $user = $request->user();

        if (! $user || ! in_array((string) $user->role, $roles, true)) {
            return response()->json(['success' => false, 'error' => 'You are not allowed to do that.'], 403);
        }

        return $next($request);
    }
}