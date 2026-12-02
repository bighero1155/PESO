<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Throwable;

/**
 * User management for the PESO portal (employers + the admin).
 *   - index / store / destroy: admin only (routes are behind EnsureAdmin)
 *   - show / update: the user themselves, or an admin
 * Nobody can create or promote an admin through the API: the admin account
 * comes from the seeder. Applicants have no accounts. The old game fields
 * (coins, score, rank, leaderboard) were removed; their columns are still in
 * the table, just unused.
 *
 * Every create / update / delete is written to audit_logs, and a user's login
 * tokens are revoked when their password, email, username or role changes or
 * when the account is deleted.
 */
class UserController extends Controller
{
    private const COLUMNS = [
        'user_id', 'first_name', 'middle_name', 'last_name', 'age', 'address',
        'school', 'section', 'contact_number', 'username', 'email', 'role', 'last_login_at',
    ];

    /** Changing any of these ends the user's current sessions. */
    private const SESSION_FIELDS = ['password', 'email', 'username', 'role'];

    private function isAdmin(Request $request): bool
    {
        return $request->user()?->role === 'admin';
    }

    /** Self or admin; anyone else gets a 403. */
    private function canAccess(Request $request, $user_id): bool
    {
        return $this->isAdmin($request) || (string) $request->user()->user_id === (string) $user_id;
    }

    private function forbidden()
    {
        return response()->json(['message' => 'You are not allowed to do that.'], 403);
    }

    // ── Admin: list users ─────────────────────────────────────────────────────
    public function index(Request $request)
    {
        $query = User::whereNull('deleted_at');

        if ($request->filled('role')) {
            $query->where('role', $request->role);
        }

        return response()->json($query->orderBy('last_name')->get(self::COLUMNS));
    }

    // ── Admin: create an employer ─────────────────────────────────────────────
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'first_name'     => 'nullable|string|max:55',
            'middle_name'    => 'nullable|string|max:55',
            'last_name'      => 'nullable|string|max:55',
            'age'            => 'required|string|max:3',
            'address'        => 'nullable|string|max:255',
            'school'         => 'nullable|string|max:255',
            'contact_number' => 'nullable|string|max:55|unique:users,contact_number',
            'username'       => 'required|string|max:55|unique:users,username',
            'section'        => 'nullable|string|max:55',
            'email'          => 'required|email|unique:users,email',
            'password'       => 'required|string|min:8',
            'role'           => 'required|in:employer',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $user = User::create([
            'first_name'        => $request->first_name,
            'middle_name'       => $request->middle_name,
            'last_name'         => $request->last_name,
            'age'               => $request->age,
            'address'           => $request->address,
            'school'            => $request->school,
            'contact_number'    => $request->contact_number,
            'username'          => strtolower($request->username),
            'section'           => $request->section,
            'email'             => strtolower(trim((string) $request->email)),
            'password'          => Hash::make($request->password),
            'role'              => $request->role,
            'email_verified_at' => now(),
        ]);

        $this->audit($request, 'user.create', $user, 'success', 'role: ' . $user->role);

        return response()->json([
            'message' => 'User created successfully',
            'user'    => $user->only(self::COLUMNS),
        ], 201);
    }

    // ── Self or admin: view one profile ───────────────────────────────────────
    public function show(Request $request, $user_id)
    {
        if (! $this->canAccess($request, $user_id)) {
            return $this->forbidden();
        }

        $user = User::select(self::COLUMNS)->find($user_id);

        return $user
            ? response()->json($user)
            : response()->json(['message' => 'User not found'], 404);
    }

    // ── Self or admin: update ─────────────────────────────────────────────────
    // A normal user can change their profile details and password only.
    // An admin can also change username, email and role (employer only),
    // but never an admin's role.
    public function update(Request $request, $user_id)
    {
        if (! $this->canAccess($request, $user_id)) {
            return $this->forbidden();
        }

        $user = User::find($user_id);
        if (! $user) {
            return response()->json(['message' => 'User not found'], 404);
        }

        $asAdmin = $this->isAdmin($request);

        $rules = [
            'first_name'     => 'nullable|string|max:55',
            'middle_name'    => 'nullable|string|max:55',
            'last_name'      => 'nullable|string|max:55',
            'age'            => 'sometimes|required|string|max:3',
            'address'        => 'nullable|string|max:255',
            'school'         => 'nullable|string|max:255',
            'section'        => 'nullable|string|max:55',
            'contact_number' => 'nullable|string|max:55|unique:users,contact_number,' . $user_id . ',user_id',
            'password'       => 'nullable|string|min:8',
        ];
        $fields = ['first_name', 'middle_name', 'last_name', 'age', 'address', 'school', 'section', 'contact_number'];

        if ($asAdmin) {
            $rules['username'] = 'sometimes|required|string|max:55|unique:users,username,' . $user_id . ',user_id';
            $rules['email']    = 'sometimes|required|email|unique:users,email,' . $user_id . ',user_id';
            $rules['role']     = 'sometimes|required|in:employer';
            array_push($fields, 'username', 'email', 'role');
        }

        $validator = Validator::make($request->all(), $rules);
        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $data = $request->only($fields);

        // An admin account's role is never changed through the API.
        if ($user->role === 'admin') {
            unset($data['role']);
        }
        if (isset($data['username'])) {
            $data['username'] = strtolower($data['username']);
        }
        if (isset($data['email'])) {
            $data['email'] = strtolower(trim((string) $data['email']));
        }
        if ($request->filled('password')) {
            $data['password'] = Hash::make($request->password);
        }

        $user->update($data);

        // Which fields really changed (names only, never values or passwords).
        $changed = array_keys(Arr::except($user->getChanges(), ['updated_at']));

        // Security-relevant change on someone else's account: end their sessions.
        // (Not on your own account, so you are not signed out of your own change.)
        if (
            array_intersect($changed, self::SESSION_FIELDS)
            && (string) $request->user()->user_id !== (string) $user->user_id
        ) {
            $user->tokens()->delete();
        }

        if ($changed) {
            $this->audit($request, 'user.update', $user, 'success', 'changed: ' . implode(', ', $changed));
        }

        return response()->json([
            'message' => 'User updated successfully',
            'user'    => $user->only(self::COLUMNS),
        ]);
    }

    // ── Admin: soft delete (never an admin, never yourself) ───────────────────
    public function destroy(Request $request, $user_id)
    {
        $user = User::find($user_id);
        if (! $user) {
            return response()->json(['message' => 'User not found'], 404);
        }
        if ($user->role === 'admin' || (string) $request->user()->user_id === (string) $user_id) {
            return response()->json(['message' => 'This account cannot be deleted.'], 422);
        }

        // A deleted account must not keep working with an old token.
        $user->tokens()->delete();
        $user->delete();

        $this->audit($request, 'user.delete', $user, 'success', 'role: ' . $user->role);

        return response()->json(['message' => 'User soft deleted successfully']);
    }

    /** Writes to audit_logs. Never throws; never stores passwords. */
    private function audit(Request $request, string $action, User $target, string $status, string $detail = ''): void
    {
        try {
            $actor = $request->user();

            (new AuditLog())->forceFill([
                'actor'  => $actor ? ($actor->username ?: $actor->email) : 'anonymous',
                'action' => $action,
                'target' => "user #{$target->getKey()}",
                'status' => $status,
                'detail' => mb_substr($detail, 0, 500),
            ])->save();
        } catch (Throwable $e) {
            Log::warning('[Users] Could not write audit log: ' . $e->getMessage());
        }
    }
}