<?php

namespace App\Http\Controllers;

use App\Models\Event;
use App\Models\EventPosition;
use App\Models\EventRegistration;
use App\Services\JobApplicantService as J;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Validator;

/**
 * Admin side of the generic events (Job Fair now, LRA / SRA later: {kind} in the URL).
 * Lives inside the EnsureRole:admin + EnsureAdmin route group.
 */
class AdminEventController extends Controller
{
    // ── Events ────────────────────────────────────────────────────────────────

    public function index(string $kind): JsonResponse
    {
        $events = Event::where('kind', $kind)
            ->withCount('registrations')
            ->with(['positions' => fn ($q) => $q->withCount('registrants')])
            ->orderByDesc('event_date')
            ->get();

        return response()->json([
            'success' => true,
            'events'  => $events->map(fn (Event $e) => $this->eventShape($e))->values()->all(),
        ]);
    }

    public function store(Request $request, string $kind): JsonResponse
    {
        $d = $this->check($request, $this->eventRules());

        $event = Event::create($this->eventColumns($d) + ['kind' => $kind]);
        Event::forgetPublicCache();

        return response()->json(['success' => true, 'id' => $event->id]);
    }

    public function update(Request $request, string $kind, string $id): JsonResponse
    {
        $event = $this->find($kind, $id);
        $d     = $this->check($request, $this->eventRules());

        $event->update($this->eventColumns($d));
        Event::forgetPublicCache();

        return response()->json(['success' => true]);
    }

    public function setActive(Request $request, string $kind, string $id): JsonResponse
    {
        $event = $this->find($kind, $id);
        $d     = $this->check($request, ['active' => ['required', 'boolean']]);

        $event->update(['is_active' => (bool) $d['active']]);
        Event::forgetPublicCache();

        return response()->json(['success' => true]);
    }

    /** Events that already have registrations cannot be deleted (switch them off instead). */
    public function destroy(string $kind, string $id): JsonResponse
    {
        $event = $this->find($kind, $id);

        if ($event->registrations()->exists()) {
            J::refuse('This event already has registrations. Switch it off instead of deleting it.');
        }

        $event->delete();
        Event::forgetPublicCache();

        return response()->json(['success' => true]);
    }

    // ── Positions ─────────────────────────────────────────────────────────────

    public function addPosition(Request $request, string $kind, string $id): JsonResponse
    {
        $event = $this->find($kind, $id);
        $d     = $this->check($request, $this->positionRules());

        try {
            $position = $event->positions()->create($this->positionColumns($d));
        } catch (QueryException $e) {
            $this->refuseDuplicate($e);
            throw $e;
        }
        Event::forgetPublicCache();

        return response()->json(['success' => true, 'id' => $position->id]);
    }

    public function updatePosition(Request $request, string $kind, string $id, int $pid): JsonResponse
    {
        $position = $this->find($kind, $id)->positions()->whereKey($pid)->first();
        if (! $position) {
            J::refuse('Position not found.', 404);
        }
        $d = $this->check($request, $this->positionRules());

        try {
            $position->update($this->positionColumns($d));
        } catch (QueryException $e) {
            $this->refuseDuplicate($e);
            throw $e;
        }
        Event::forgetPublicCache();

        return response()->json(['success' => true]);
    }

    /** Registrants keep their record: the label is a snapshot on their registration. */
    public function removePosition(string $kind, string $id, int $pid): JsonResponse
    {
        $position = $this->find($kind, $id)->positions()->whereKey($pid)->first();
        if (! $position) {
            J::refuse('Position not found.', 404);
        }

        $position->delete();
        Event::forgetPublicCache();

        return response()->json(['success' => true]);
    }

    // ── Registrants ───────────────────────────────────────────────────────────

    public function registrants(string $kind, string $id): JsonResponse
    {
        $event = $this->find($kind, $id);

        $rows = EventRegistration::where('event_id', $event->id)
            ->with(['applicant', 'positions'])
            ->orderBy('id')
            ->limit(10000)
            ->get();

        return response()->json([
            'success'     => true,
            'event'       => ['id' => $event->id, 'name' => $event->name],
            'registrants' => $rows->filter(fn ($r) => $r->applicant)->map(function ($r) {
                $a = $r->applicant;

                return [
                    'registrationId'  => $r->id,
                    'registeredAt'    => $r->created_at?->copy()->timezone('Asia/Manila')->format('Y-m-d H:i'),
                    'name'            => trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->middle_name} {$a->last_name}") ?? ''),
                    'email'           => $a->email,
                    'contact'         => (string) $a->contact,
                    'address'         => (string) $a->address,
                    'birthday'        => $a->birthday?->format('Y-m-d'),
                    'gender'          => $a->gender,
                    'civilStatus'     => $a->civil_status,
                    'disability'      => $a->has_disability === 'Yes' ? ($a->disability_details ?: 'Yes') : 'None',
                    'employmentStatus' => $a->employment_status,
                    'employmentType'  => $a->employment_type,
                    'ofw'             => $a->ofw_status,
                    'fourPs'          => $a->four_ps_beneficiary,
                    'education'       => J::EDUCATION[(int) $a->education_rank] ?? '',
                    'school'          => $a->school,
                    'degree'          => $a->degree,
                    'preferredOccupation'   => $a->preferred_occupation,
                    'preferredWorkLocation' => $a->preferred_work_location,
                    'languages'       => implode(', ', $a->languages ?? []) . ($a->other_language ? " ({$a->other_language})" : ''),
                    'positions'       => $r->positions->map(fn ($p) => $p->company ? "{$p->position} — {$p->company}" : $p->position)->values()->all(),
                ];
            })->values()->all(),
        ]);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function find(string $kind, string $id): Event
    {
        $event = Event::where('kind', $kind)->find($id);
        if (! $event) {
            J::refuse('Event not found.', 404);
        }

        return $event;
    }

    private function check(Request $request, array $rules): array
    {
        $v = Validator::make(J::cleanInput($request->all()), $rules);
        if ($v->fails()) {
            J::refuse($v->errors()->first());
        }

        return $v->validated();
    }

    private function eventRules(): array
    {
        return [
            'name'      => ['required', 'string', 'max:200'],
            'imageLink' => ['nullable', 'string', 'max:500', J::driveLink()],
            'date'      => ['required', 'date_format:Y-m-d'],
            'time'      => ['nullable', 'string', 'max:60'],
            'venue'     => ['nullable', 'string', 'max:250'],
            'deadline'  => ['nullable', 'date_format:Y-m-d'],
            'active'    => ['nullable', 'boolean'],
        ];
    }

    private function eventColumns(array $d): array
    {
        return [
            'name'       => $d['name'],
            'image_link' => ($d['imageLink'] ?? '') ?: null,
            'event_date' => $d['date'],
            'event_time' => $d['time'] ?? '',
            'venue'      => $d['venue'] ?? '',
            'deadline'   => ($d['deadline'] ?? '') ?: null,
            'is_active'  => (bool) ($d['active'] ?? false),
        ];
    }

    private function positionRules(): array
    {
        return [
            'company'          => ['required', 'string', 'max:150'],
            'position'         => ['required', 'string', 'max:150'],
            'employerEmail'    => ['nullable', 'string', 'max:254', J::pattern(J::EMAIL_RE, 'Employer email is not valid.')],
            'minEducationRank' => ['nullable', 'integer', 'between:0,8'],
            'requiredSkills'   => ['nullable', 'array', 'max:30'],
            'requiredSkills.*' => ['string', 'max:80'],
            'description'      => ['nullable', 'string', 'max:1000'],
        ];
    }

    private function positionColumns(array $d): array
    {
        return [
            'company'            => $d['company'],
            'position'           => $d['position'],
            'position_key'       => EventPosition::makeKey($d['company'], $d['position']),
            'employer_email'     => ($d['employerEmail'] ?? '') ?: null,
            'min_education_rank' => (int) ($d['minEducationRank'] ?? 0),
            'required_skills'    => array_values($d['requiredSkills'] ?? []),
            'description'        => ($d['description'] ?? '') ?: null,
        ];
    }

    private function refuseDuplicate(QueryException $e): void
    {
        if (in_array((string) $e->getCode(), ['23000', '23505'], true)) {
            J::refuse('That company and position is already in this event.');
        }
    }

    private function eventShape(Event $e): array
    {
        return [
            'id'              => $e->id,
            'kind'            => $e->kind,
            'name'            => $e->name,
            'imageLink'       => (string) $e->image_link,
            'date'            => $e->event_date->format('Y-m-d'),
            'time'            => $e->event_time,
            'venue'           => $e->venue,
            'deadline'        => $e->deadline?->format('Y-m-d') ?? '',
            'active'          => (bool) $e->is_active,
            'closed'          => $e->isClosed(),
            'registrantCount' => (int) $e->registrations_count,
            'positions'       => $e->positions->map(fn (EventPosition $p) => [
                'id'               => $p->id,
                'company'          => $p->company,
                'position'         => $p->position,
                'employerEmail'    => (string) $p->employer_email,
                'minEducationRank' => (int) $p->min_education_rank,
                'requiredSkills'   => array_values($p->required_skills ?? []),
                'description'      => (string) $p->description,
                'registrantCount'  => (int) ($p->registrants_count ?? 0),
            ])->values()->all(),
        ];
    }
}