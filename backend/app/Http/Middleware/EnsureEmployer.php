<?php

namespace App\Http\Middleware;

use App\Models\EmployerProfile;
use Closure;
use Illuminate\Http\Request;

/**
 * Use after auth:sanctum.
 *   employer:approved   dashboard routes: approved account AND a full token
 *   employer:account    documents / status: pending, rejected or approved (never disabled)
 */
class EnsureEmployer
{
    public function handle(Request $request, Closure $next, string $level = 'approved')
    {
        $user = $request->user();

        if (! $user || (string) $user->role !== 'employer') {
            return $this->deny('You are not allowed to do that.');
        }

        $abilities = $user->currentAccessToken()?->abilities ?? [];
        $full      = in_array('employer', $abilities, true);
        $limited   = in_array('employer:pending', $abilities, true);

        $status = EmployerProfile::where('user_id', $user->getKey())->value('status') ?? 'pending';

        if ($status === 'disabled') {
            return $this->deny('This account is not active. Please contact PESO Capiz.');
        }

        if ($level === 'approved') {
            if ($status !== 'approved') {
                return $this->deny('Your account is not approved yet.');
            }
            if (! $full) {
                return $this->deny('Please sign in again.');
            }
        } elseif (! $full && ! $limited) {
            return $this->deny('Please sign in again.');
        }

        return $next($request);
    }

    private function deny(string $message)
    {
        return response()->json(['success' => false, 'error' => $message], 403);
    }
}