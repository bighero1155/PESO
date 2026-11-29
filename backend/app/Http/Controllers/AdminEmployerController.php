<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\EmployerDocument;
use App\Models\EmployerProfile;
use App\Services\EmployerService;
use App\Services\JobApplicantService as J;
use App\Services\RelayMailer;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

/**
 * Admin review of employer accounts. Routes are behind auth:sanctum + EnsureAdmin.
 *   pending  -> approve | reject
 *   rejected -> approve (after they add new documents)
 *   approved -> disable
 *   disabled -> enable (back to approved)
 * Approve and reject email the employer through the relay.
 */
class AdminEmployerController extends Controller
{
    private const STATUSES = ['pending', 'approved', 'rejected', 'disabled'];

    public function __construct(private EmployerService $employer, private RelayMailer $relay)
    {
    }

    // ── GET /api/admin/employers?status=pending&search=... ────────────────────
    public function index(Request $request): JsonResponse
    {
        $status = strtolower(J::clean($request->query('status')));
        $search = J::clean($request->query('search'));

        $query = EmployerProfile::with('user')
            ->whereHas('user', function ($q) use ($search) {
                $q->where('role', 'employer');
                if ($search !== '') {
                    $like = '%' . addcslashes($search, '%_\\') . '%';
                    $q->where(function ($w) use ($like) {
                        $w->where('email', 'like', $like)
                            ->orWhere('first_name', 'like', $like)
                            ->orWhere('last_name', 'like', $like);
                    });
                }
            });

        if (in_array($status, self::STATUSES, true)) {
            $query->where('status', $status);
        }

        $profiles = $query->orderByDesc('created_at')->limit(200)->get();

        $raw = EmployerProfile::whereHas('user', fn ($q) => $q->where('role', 'employer'))
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status');

        $counts = [];
        foreach (self::STATUSES as $s) {
            $counts[$s] = (int) ($raw[$s] ?? 0);
        }
        $counts['all'] = array_sum($counts);

        return response()->json([
            'success'   => true,
            'employers' => $this->rows($profiles),
            'counts'    => $counts,
        ]);
    }

    // ── POST /api/admin/employers/{id}/approve ────────────────────────────────
    public function approve(Request $request, int $id): JsonResponse
    {
        $p = $this->profile($id);

        DB::transaction(function () use ($p, $request) {
            $locked = EmployerProfile::whereKey($p->id)->lockForUpdate()->first();

            if (! in_array($locked->status, ['pending', 'rejected'], true)) {
                J::refuse($locked->status === 'approved'
                    ? 'This employer is already approved.'
                    : 'A disabled employer has to be re-enabled, not approved.');
            }

            $locked->update([
                'status'      => 'approved',
                'review_note' => null,
                'reviewed_at' => now(),
                'reviewed_by' => $request->user()->getKey(),
            ]);
        });

        $user = $p->user;
        $user->tokens()->delete();                       // the limited token ends: they sign in again and get the full one
        $claimed = $this->employer->claimLinked($user);  // companies the admin already entered under their email
        $this->employer->audit($request->user()->email, 'employer_approve', $user->email, 'ok', $claimed . ' company(ies) linked');

        $mail = $this->relay->sendReview($user->email, (string) $user->first_name, 'approved');

        return $this->done($p->fresh(), $mail);
    }

    // ── POST /api/admin/employers/{id}/reject  { note } ───────────────────────
    public function reject(Request $request, int $id): JsonResponse
    {
        $p    = $this->profile($id);
        $note = J::clean($request->input('note'));

        if ($note === '') {
            J::refuse('Please write a reason. The employer will see it.');
        }
        if (mb_strlen($note) > 300) {
            J::refuse('The reason is too long (maximum 300 characters).');
        }

        DB::transaction(function () use ($p, $request, $note) {
            $locked = EmployerProfile::whereKey($p->id)->lockForUpdate()->first();

            if ($locked->status !== 'pending') {
                J::refuse('Only an employer who is waiting for review can be rejected.');
            }

            $locked->update([
                'status'      => 'rejected',
                'review_note' => $note,
                'reviewed_at' => now(),
                'reviewed_by' => $request->user()->getKey(),
            ]);
        });

        $user = $p->user;
        $this->employer->audit($request->user()->email, 'employer_reject', $user->email, 'ok', $note);

        $mail = $this->relay->sendReview($user->email, (string) $user->first_name, 'rejected', $note);

        return $this->done($p->fresh(), $mail);
    }

    // ── POST /api/admin/employers/{id}/disable  { note? } ─────────────────────
    public function disable(Request $request, int $id): JsonResponse
    {
        $p    = $this->profile($id);
        $note = J::clean($request->input('note'));

        if (mb_strlen($note) > 300) {
            J::refuse('The note is too long (maximum 300 characters).');
        }

        DB::transaction(function () use ($p, $request, $note) {
            $locked = EmployerProfile::whereKey($p->id)->lockForUpdate()->first();

            if ($locked->status !== 'approved') {
                J::refuse('Only an approved employer can be disabled.');
            }

            $locked->update([
                'status'      => 'disabled',
                'review_note' => $note !== '' ? $note : null,
                'reviewed_at' => now(),
                'reviewed_by' => $request->user()->getKey(),
            ]);
        });

        $user = $p->user;
        $user->tokens()->delete();   // signed out everywhere (the middleware would block them anyway)
        $this->employer->audit($request->user()->email, 'employer_disable', $user->email, 'ok', $note !== '' ? $note : null);

        return $this->done($p->fresh());
    }

    // ── POST /api/admin/employers/{id}/enable ─────────────────────────────────
    public function enable(Request $request, int $id): JsonResponse
    {
        $p = $this->profile($id);

        DB::transaction(function () use ($p, $request) {
            $locked = EmployerProfile::whereKey($p->id)->lockForUpdate()->first();

            if ($locked->status !== 'disabled') {
                J::refuse('Only a disabled employer can be re-enabled.');
            }

            $locked->update([
                'status'      => 'approved',
                'review_note' => null,
                'reviewed_at' => now(),
                'reviewed_by' => $request->user()->getKey(),
            ]);
        });

        $this->employer->audit($request->user()->email, 'employer_enable', $p->user->email, 'ok');

        return $this->done($p->fresh());
    }

        public function destroy(Request $request, int $id): JsonResponse
    {
        $p     = $this->profile($id);
        $user  = $p->user;
        $email = $user->email;

        DB::transaction(function () use ($p, $user) {
            $locked = EmployerProfile::whereKey($p->id)->lockForUpdate()->first();

            if (! $locked || $locked->status !== 'rejected') {
                J::refuse('Only a rejected employer can be deleted.');
            }
            if (Company::where('owner_user_id', $user->getKey())->exists()) {
                J::refuse("This employer still owns a company, so it can't be deleted.");
            }

            EmployerDocument::where('user_id', $user->getKey())->delete();
            $user->tokens()->delete();
            $locked->delete();
            $user->forceDelete();   // the users table soft-deletes by default; this removes the row for good
        });

        $this->employer->audit($request->user()->email, 'employer_delete', $email, 'ok');

        return response()->json(['success' => true]);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function profile(int $userId): EmployerProfile
    {
        return EmployerProfile::with('user')
            ->where('user_id', $userId)
            ->whereHas('user', fn ($q) => $q->where('role', 'employer'))
            ->first()
            ?? J::refuse('Employer not found.', 404);
    }

    /** @param array{success: bool, error?: ?string}|null $mail */
    private function done(EmployerProfile $profile, ?array $mail = null): JsonResponse
    {
        $out = [
            'success'  => true,
            'employer' => $this->rows(new EloquentCollection([$profile]))[0],
        ];

        if ($mail !== null) {
            $out['emailSent']  = (bool) ($mail['success'] ?? false);
            $out['emailError'] = $out['emailSent'] ? null : (string) ($mail['error'] ?? 'The email was not sent.');
        }

        return response()->json($out);
    }

    /** One batch of queries for documents and companies, not one per employer. */
    private function rows(EloquentCollection $profiles): array
    {
        $profiles->loadMissing('user');
        $ids = $profiles->pluck('user_id')->all();

        $docs      = EmployerDocument::whereIn('user_id', $ids)->orderBy('id')->get()->groupBy('user_id');
        $companies = Company::whereIn('owner_user_id', $ids)->orderBy('name')->get(['name', 'owner_user_id'])->groupBy('owner_user_id');

        return $profiles->map(function (EmployerProfile $p) use ($docs, $companies) {
            $u = $p->user;

            return [
                'userId'       => $p->user_id,
                'name'         => trim(preg_replace('/\s+/', ' ', "{$u->first_name} {$u->middle_name} {$u->last_name}") ?? ''),
                'email'        => $u->email,
                'position'     => (string) $p->position,
                'status'       => $p->status,
                'reviewNote'   => (string) $p->review_note,
                'reviewedAt'   => $p->reviewed_at?->timezone('Asia/Manila')->toDateTimeString(),
                'registeredAt' => $p->created_at?->timezone('Asia/Manila')->toDateTimeString(),
                'documents'    => ($docs[$p->user_id] ?? collect())->map(fn (EmployerDocument $d) => [
                    'id'         => $d->id,
                    'name'       => $d->name,
                    'type'       => (string) $d->mime_type,
                    'size'       => (int) $d->size,
                    'url'        => $d->url,
                    'uploadedAt' => $d->created_at?->timezone('Asia/Manila')->toDateTimeString(),
                ])->values()->all(),
                'companies'    => ($companies[$p->user_id] ?? collect())->pluck('name')->values()->all(),
            ];
        })->values()->all();
    }
}