<?php

namespace App\Http\Controllers;

use App\Models\EmployerDocument;
use App\Models\EmployerProfile;
use App\Services\EmployerService;
use App\Services\JobApplicantService as J;
use App\Services\RelayMailer;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

/**
 * Account status + document links. Works with the limited token (pending / rejected)
 * and the full token (approved). A rejected account that adds a document goes back
 * to "pending" so PESO sees it again.
 */
class EmployerDocumentController extends Controller
{
    public function __construct(private RelayMailer $relay, private EmployerService $accounts)
    {
    }

    // GET /api/employer/account : names only, never the Drive links.
    public function account(Request $request): JsonResponse
    {
        $user    = $request->user();
        $profile = $this->accounts->profileFor($user);

        return response()->json([
            'success'    => true,
            'status'     => $profile->status,
            'reviewNote' => (string) $profile->review_note,
            'user'       => $this->accounts->userArray($user, $profile),
            'documents'  => $this->documents($user->getKey()),
            'message'    => $profile->status === 'approved' ? '' : $this->accounts->statusMessage($profile->status, $profile->review_note),
        ]);
    }

    // POST /api/employer/documents  { link }
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $link = J::clean($request->input('link'));

        if ($link === '' || strlen($link) > 500 || ! preg_match('#^https://(drive|docs)\.google\.com/[^\s"\'<>]*$#i', $link)) {
            J::refuse('Please paste a Google Drive share link.');
        }
        if (preg_match('#/folders/#i', $link)) {
            J::refuse('Please share a file, not a folder.');
        }
        if (! preg_match('#/d/([A-Za-z0-9_-]{10,})#', $link, $m) && ! preg_match('#[?&]id=([A-Za-z0-9_-]{10,})#', $link, $m)) {
            J::refuse("That doesn't look like a Google Drive file link.");
        }
        $fileId = $m[1];

        // Cheap checks first, so a duplicate never costs a relay call.
        $this->assertCanAdd($user->getKey(), $fileId);

        $check = $this->relay->checkDriveFile($fileId);
        if (! ($check['success'] ?? false)) {
            J::refuse($check['error'] ?? 'PESO Capiz could not check that link. Please try again.');
        }

        try {
            $status = DB::transaction(function () use ($user, $fileId, $check) {
                $p = $this->accounts->profileFor($user);
                $profile = EmployerProfile::where('id', $p->id)->lockForUpdate()->first();

                if ($profile->status === 'disabled') {
                    J::refuse($this->accounts->statusMessage('disabled'));
                }
                $this->assertCanAdd($user->getKey(), $fileId);   // again, inside the lock

                EmployerDocument::create([
                    'user_id'       => $user->getKey(),
                    'drive_file_id' => $fileId,
                    'name'          => mb_substr((string) ($check['name'] ?? 'document'), 0, 100) ?: 'document',
                    'mime_type'     => mb_substr((string) ($check['mimeType'] ?? ''), 0, 100) ?: null,
                    'size'          => (int) ($check['size'] ?? 0),
                    'url'           => 'https://drive.google.com/file/d/' . $fileId . '/view',
                ]);

                if ($profile->status === 'rejected') {
                    $profile->update(['status' => 'pending']);   // a new document asks PESO to look again
                }

                return $profile->status;
            });
        } catch (QueryException $e) {
            if (in_array((string) $e->getCode(), ['23000', '23505'], true)) {
                J::refuse('That file is already used by another employer account. Please upload your own copy of the document to Google Drive and share that link.');
            }
            throw $e;
        }

        $this->accounts->audit($user->email, 'document_link', $fileId, 'ok', (string) ($check['name'] ?? ''));

        return response()->json([
            'success'   => true,
            'status'    => $status,
            'message'   => $status === 'pending'
                ? 'Document added. PESO Capiz will review it and email you when your account is approved.'
                : 'Document added.',
            'documents' => $this->documents($user->getKey()),
        ]);
    }

    private function assertCanAdd(int|string $userId, string $fileId): void
    {
        if (EmployerDocument::where('user_id', $userId)->count() >= EmployerService::MAX_DOCUMENTS) {
            J::refuse('You can add at most ' . EmployerService::MAX_DOCUMENTS . ' documents. Please contact PESO Capiz if you need to replace one.');
        }

        $existing = EmployerDocument::where('drive_file_id', $fileId)->first();
        if ($existing) {
            J::refuse((string) $existing->user_id === (string) $userId
                ? 'That document is already on your account.'
                : 'That file is already used by another employer account. Please upload your own copy of the document to Google Drive and share that link.');
        }
    }

    private function documents(int|string $userId): array
    {
        return EmployerDocument::where('user_id', $userId)->orderBy('id')->get()
            ->map(fn ($d) => [
                'name'       => $d->name,
                'type'       => (string) $d->mime_type,
                'uploadedAt' => $d->created_at?->toIso8601String(),
            ])->values()->all();
    }
}