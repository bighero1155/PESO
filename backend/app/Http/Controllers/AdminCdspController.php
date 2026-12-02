<?php

namespace App\Http\Controllers;

use App\Models\CdspActivity;
use App\Models\CdspUnavailableDate;
use App\Services\CdspService;
use App\Services\JobApplicantService as J;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/**
 * Admin side of CDSP: review requests (approve / reject), cancel an approved activity, add / edit
 * activities, headcounts, photos, and PESO's blocked dates. Inside the EnsureRole:admin + EnsureAdmin group.
 */
class AdminCdspController extends Controller
{
    public function __construct(private CdspService $cdsp)
    {
    }

    // ── Activities ────────────────────────────────────────────────────────────

    /** GET /admin/cdsp?status=pending|approved|rejected|cancelled (all when omitted) */
    public function index(Request $request): JsonResponse
    {
        $q = CdspActivity::query();
        if (in_array($status = (string) $request->query('status', ''), $this->statuses(), true)) {
            $q->where('status', $status);
        }

        return response()->json([
            'success'    => true,
            'activities' => $q->orderByDesc('event_date')->orderByDesc('id')->get()
                ->map(fn (CdspActivity $a) => $this->cdsp->adminShape($a))->values()->all(),
            'counts'     => CdspActivity::selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status')
                ->all() + array_fill_keys($this->statuses(), 0),
            'groups'     => CdspService::GROUPS,
        ]);
    }

    /** POST /admin/cdsp : recorded by the admin, goes live straight away, no emails. */
    public function store(Request $request): JsonResponse
    {
        $d = $this->cdsp->validateAdmin($this->adminInput($request));
        $this->refuseIfBlocked($d);

        $a = CdspActivity::create($this->columns($d) + [
            'status'      => CdspActivity::APPROVED,
            'reviewed_by' => $this->actor($request),
            'reviewed_at' => now(),
        ]);

        $this->cdsp->forgetPublicCache();
        $this->done($request, 'cdsp_add', $a, 'ok');

        return response()->json(['success' => true, 'id' => $a->id]);
    }

    /** PUT /admin/cdsp/{id} : edit details. Status is left alone. No emails. */
    public function update(Request $request, int $id): JsonResponse
    {
        $a = $this->find($id);
        $d = $this->cdsp->validateAdmin($this->adminInput($request));

        // Blocked-date check only when the date or time actually changed.
        if ($d['event_date'] !== $a->event_date->format('Y-m-d') || $d['time_range'] !== $a->time_range) {
            $this->refuseIfBlocked($d);
        }

        $a->update($this->columns($d));
        $this->cdsp->forgetPublicCache();
        $this->done($request, 'cdsp_edit', $a, 'ok');

        return response()->json(['success' => true]);
    }

    public function approve(Request $request, int $id): JsonResponse
    {
        $a = $this->find($id);

        if (! in_array($a->status, [CdspActivity::PENDING, CdspActivity::REJECTED], true)) {
            J::refuse("This request is already {$a->status}.");
        }

        return $this->setStatus($request, $a, CdspActivity::APPROVED, '', 'cdsp_approve');
    }

    public function reject(Request $request, int $id): JsonResponse
    {
        $a = $this->find($id);

        if ($a->status !== CdspActivity::PENDING) {
            J::refuse("Only a pending request can be rejected (this one is {$a->status}).");
        }

        return $this->setStatus($request, $a, CdspActivity::REJECTED, $this->reason($request, false), 'cdsp_reject');
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $a = $this->find($id);

        if ($a->status !== CdspActivity::APPROVED) {
            J::refuse("Only approved activities can be cancelled (this one is {$a->status}).");
        }

        return $this->setStatus($request, $a, CdspActivity::CANCELLED, $this->reason($request, true), 'cdsp_cancel');
    }

    /** PATCH /admin/cdsp/{id}/photos { photos: [driveLink, ...] } */
    public function photos(Request $request, int $id): JsonResponse
    {
        $a = $this->find($id);
        $a->update(['photos' => $this->cdsp->validatePhotos($request->input('photos'))]);
        $this->cdsp->forgetPublicCache();
        $this->done($request, 'cdsp_photos', $a, 'ok', count($a->photos) . ' photo(s)');

        return response()->json(['success' => true]);
    }

    /** PATCH /admin/cdsp/{id}/headcounts { headcounts: [{label, female, male}, ...] } */
    public function headcounts(Request $request, int $id): JsonResponse
    {
        $a = $this->find($id);
        $a->update(['headcounts' => $this->cdsp->validateHeadcounts($request->input('headcounts'))]);
        $this->cdsp->forgetPublicCache();
        $this->done($request, 'cdsp_headcounts', $a, 'ok');

        return response()->json(['success' => true]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $a = $this->find($id);

        // Any status can be deleted. Deleting an approved activity removes it from the public calendar
        // without telling the teacher (cancel it instead if they should be notified).
        $this->done($request, 'cdsp_delete', $a, 'ok', $a->status . ': ' . $a->institution);
        $a->delete();
        $this->cdsp->forgetPublicCache();

        return response()->json(['success' => true]);
    }

    // ── PESO unavailable dates ────────────────────────────────────────────────

    public function unavailable(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'dates'   => CdspUnavailableDate::orderBy('date')->orderBy('period')->get()
                ->map(fn (CdspUnavailableDate $u) => $this->cdsp->unavailableShape($u))->values()->all(),
        ]);
    }

    public function addUnavailable(Request $request): JsonResponse
    {
        $d = $this->cdsp->validateUnavailable($request->all());

        try {
            $u = CdspUnavailableDate::create(['date' => $d['date'], 'period' => $d['period'], 'label' => trim((string) ($d['label'] ?? ''))]);
        } catch (QueryException $e) {
            $this->refuseIfDuplicateDate($e);
            throw $e;
        }

        $this->cdsp->forgetPublicCache();

        return response()->json(['success' => true, 'id' => $u->id]);
    }

    public function updateUnavailable(Request $request, int $id): JsonResponse
    {
        $u = CdspUnavailableDate::find($id) ?? J::refuse('Blocked date not found.', 404);
        $d = $this->cdsp->validateUnavailable($request->all());

        try {
            $u->update(['date' => $d['date'], 'period' => $d['period'], 'label' => trim((string) ($d['label'] ?? ''))]);
        } catch (QueryException $e) {
            $this->refuseIfDuplicateDate($e);
            throw $e;
        }

        $this->cdsp->forgetPublicCache();

        return response()->json(['success' => true]);
    }

    public function removeUnavailable(int $id): JsonResponse
    {
        (CdspUnavailableDate::find($id) ?? J::refuse('Blocked date not found.', 404))->delete();
        $this->cdsp->forgetPublicCache();

        return response()->json(['success' => true]);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function statuses(): array
    {
        return [CdspActivity::PENDING, CdspActivity::APPROVED, CdspActivity::REJECTED, CdspActivity::CANCELLED];
    }

    private function find(int $id): CdspActivity
    {
        return CdspActivity::find($id) ?? J::refuse('Activity not found.', 404);
    }

    private function actor(Request $request): string
    {
        return (string) ($request->user()?->email ?? 'admin');
    }

    private function done(Request $request, string $action, CdspActivity $a, string $status, ?string $detail = null): void
    {
        $this->cdsp->audit($this->actor($request), $action, 'cdsp ' . $a->id, $status, $detail);
    }

    private function refuseIfBlocked(array $d): void
    {
        if ($reason = $this->cdsp->blockedReason($d['event_date'], $d['time_range'])) {
            J::refuse("PESO is unavailable at this date/time — {$reason}.");
        }
    }

    private function refuseIfDuplicateDate(QueryException $e): void
    {
        if (in_array((string) $e->getCode(), ['23000', '23505'], true)) {
            J::refuse('That date and period is already blocked.');
        }
    }

    /** Reject reason is optional, cancel reason is required (the teacher is told why). */
    private function reason(Request $request, bool $required): string
    {
        $r = trim(preg_replace('/\s+/', ' ', (string) $request->input('reason', '')) ?? '');

        if ($required && $r === '') {
            J::refuse('Please enter a reason for the cancellation.');
        }

        return mb_substr($r, 0, 300);
    }

    /** Saves the new status, then emails the teacher. An email failure is reported but never undoes the status. */
    private function setStatus(Request $request, CdspActivity $a, string $status, string $reason, string $action): JsonResponse
    {
        $a->update([
            'status'        => $status,
            'status_reason' => $status === CdspActivity::APPROVED ? null : ($reason !== '' ? $reason : null),
            'reviewed_by'   => $this->actor($request),
            'reviewed_at'   => now(),
        ]);
        $this->cdsp->forgetPublicCache();

        $emailError = $this->cdsp->sendStatusEmail($a->fresh(), $status, $reason);
        $this->done($request, $action, $a, $emailError ? 'fail' : 'ok', $emailError ?: $reason);

        return response()->json(['success' => true] + ($emailError ? ['emailError' => $emailError] : []));
    }

    /**
     * The request body, cleaned. "headcounts" is a list of {label, female, male}
     * objects: J::cleanInput() only understands lists of plain strings and would
     * empty it, so it is passed through untouched and validateAdmin() checks every
     * label and number strictly.
     */
    private function adminInput(Request $request): array
    {
        $all = $request->all();
        $raw = $all['headcounts'] ?? [];
        unset($all['headcounts']);

        $input = J::cleanInput($all);
        $input['headcounts'] = is_array($raw) ? $raw : [];

        return $input;
    }

    /** Validated admin data -> table columns. */
    private function columns(array $d): array
    {
        return [
            'institution'      => $d['institution'],
            'event_date'       => $d['event_date'],
            'time_range'       => $d['time_range'],
            'teacher_name'     => $d['teacher_name'] ?? null,
            'teacher_email'    => isset($d['teacher_email']) ? mb_strtolower($d['teacher_email']) : null,
            'teacher_contact'  => $d['teacher_contact'] ?? null,
            'teacher_position' => $d['teacher_position'] ?? null,
            'groups'           => array_column($d['headcounts'], 'label'),
            'headcounts'       => $d['headcounts'],
            'topics'           => $d['topics'],
            'photos'           => $d['photos'] ?? [],
        ];
    }
}