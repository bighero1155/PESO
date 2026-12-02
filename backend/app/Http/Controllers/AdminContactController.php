<?php

namespace App\Http\Controllers;

use App\Models\ContactMessage;
use App\Services\ContactService;
use App\Services\JobApplicantService as J;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/** Admin: read what visitors sent through Contact Us. Inside the EnsureRole:admin + EnsureAdmin group. */
class AdminContactController extends Controller
{
    private const PER_PAGE = 25;

    public function __construct(private ContactService $contact)
    {
    }

    /** GET /admin/contact?status=new|read|replied&search=&page= */
    public function index(Request $request): JsonResponse
    {
        $q = ContactMessage::query();

        if (in_array($status = (string) $request->query('status', ''), $this->statuses(), true)) {
            $q->where('status', $status);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . addcslashes(mb_substr($search, 0, 100), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('email', 'like', $like)
                ->orWhere('subject', 'like', $like)->orWhere('message', 'like', $like));
        }

        $page = $q->orderByDesc('created_at')->orderByDesc('id')->paginate(self::PER_PAGE);

        return response()->json([
            'success'  => true,
            'messages' => $page->getCollection()->map(fn (ContactMessage $m) => $this->contact->adminShape($m))->values()->all(),
            'total'    => $page->total(),
            'page'     => $page->currentPage(),
            'lastPage' => $page->lastPage(),
            'counts'   => ContactMessage::selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status')->all()
                + array_fill_keys($this->statuses(), 0),
        ]);
    }

    /** PATCH /admin/contact/{id}/status { status: new|read|replied } */
    public function setStatus(Request $request, int $id): JsonResponse
    {
        $m      = ContactMessage::find($id) ?? J::refuse('Message not found.', 404);
        $status = (string) $request->input('status', '');

        if (! in_array($status, $this->statuses(), true)) {
            J::refuse('Unknown status.');
        }

        $by  = (string) ($request->user()?->email ?? 'admin');
        $now = now();

        $m->update([
            'status'     => $status,
            'read_at'    => $status === ContactMessage::NEW ? null : ($m->read_at ?? $now),
            'replied_at' => $status === ContactMessage::REPLIED ? ($m->replied_at ?? $now) : null,
            'handled_by' => $status === ContactMessage::NEW ? null : $by,
        ]);

        return response()->json(['success' => true, 'message' => $this->contact->adminShape($m->fresh())]);
    }

    /** DELETE /admin/contact/{id}: the message holds personal data, so the admin can erase it. */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $m = ContactMessage::find($id) ?? J::refuse('Message not found.', 404);

        $this->contact->audit((string) ($request->user()?->email ?? 'admin'), 'contact_delete', 'contact ' . $m->id, 'ok', $m->subject);
        $m->delete();

        return response()->json(['success' => true]);
    }

    private function statuses(): array
    {
        return [ContactMessage::NEW, ContactMessage::READ, ContactMessage::REPLIED];
    }
}