<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Replaces requireAdmin_() from the Apps Script. Use after auth:sanctum. */
class EnsureAdmin
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();

        if (! $user || (string) $user->role !== 'admin') {
            return response()->json(['success' => false, 'error' => 'You are not allowed to do that.'], 403);
        }

        return $next($request);
    }
}