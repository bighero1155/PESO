<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Event;
use App\Models\EventPosition;
use App\Models\EventRegistration;
use App\Models\User;
use App\Services\JobApplicantService as J;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * What an APPROVED employer can do with Job Fair / LRA / SRA events:
 * see the events they are part of (a registrant COUNT, plus a read-only list with limited details),
 * join an open event, and add / edit / remove their OWN positions until the event date has passed.
 *
 * "Mine" = a position whose company the employer owns, or one the admin entered with the employer's email.
 * Standalone on purpose (does not use EmployerService) so EmployerService::build() can call it.
 */
class EmployerEventService
{
    public const MAX_OWN_PER_EVENT     = 20;   // positions one employer may list in one event
    public const MAX_PER_EVENT         = 100;  // positions in one event, all employers together
    public const MAX_EVENTS_PER_CREATE = 10;   // events one "create company" save may post to

    public const KIND_LABELS = ['fair' => 'Job Fair', 'lra' => 'LRA', 'sra' => 'SRA'];

    // ══ Dashboard part ════════════════════════════════════════════════════════

    /** @return array{events: list<array>, joinableEvents: list<array>, joinCompanies: list<string>, createEvents: list<array>} */
    public function overview(User $user): array
    {
        $today = $this->today();
        $mine  = fn (Builder|\Illuminate\Database\Eloquent\Relations\Relation $q) => $this->mineScope($q, $user);

        $events = Event::query()
            ->whereHas('positions', fn ($q) => $mine($q))
            ->with(['positions' => fn ($q) => $mine($q)])
            ->withCount('registrations')
            ->get();

        $own = $events->map(function (Event $e) use ($today) {
            $past = $e->event_date->format('Y-m-d') < $today;

            $companies = $e->positions
                ->groupBy(fn (EventPosition $p) => mb_strtolower($p->company))
                ->map(fn (Collection $rows) => [
                    'company'   => $rows->first()->company,
                    'positions' => $rows->sortBy(fn ($p) => mb_strtolower($p->position))->map(fn (EventPosition $p) => [
                        'position'         => $p->position,
                        'minEducationRank' => (int) $p->min_education_rank,
                        'requiredSkills'   => array_values($p->required_skills ?? []),
                        'description'      => (string) $p->description,
                    ])->values()->all(),
                ])
                ->sortBy(fn ($c) => mb_strtolower($c['company']))
                ->values()
                ->all();

            return $this->eventHeader($e) + [
                'active'      => (bool) $e->is_active,
                'state'       => $past ? 'past' : ($e->is_active ? 'open' : 'inactive'),
                'editable'    => ! $past,
                'registrants' => (int) $e->registrations_count,
                'companies'   => $companies,
            ];
        });

        // Upcoming first (soonest first), then past events (latest first).
        $sorted = $own->sort(function ($a, $b) {
            if ($a['editable'] !== $b['editable']) {
                return $a['editable'] ? -1 : 1;
            }
            if ($a['date'] === $b['date']) {
                return strcmp(mb_strtolower($a['name']), mb_strtolower($b['name']));
            }

            return $a['editable'] ? strcmp($a['date'], $b['date']) : strcmp($b['date'], $a['date']);
        })->values();

        $open = Event::query()
            ->where('is_active', true)
            ->whereDate('event_date', '>=', $today)
            ->where(fn ($q) => $q->whereNull('deadline')->orWhereDate('deadline', '>=', $today))
            ->whereDoesntHave('positions', fn ($q) => $mine($q))
            ->orderBy('event_date')
            ->orderBy('name')
            ->get()
            ->map(fn (Event $e) => $this->eventHeader($e))
            ->values()
            ->all();

        // Only employers that already have a company may join (and only with their own company names).
        $names = $this->allowedCompanies($user)->pluck('name')->values()->all();

        return [
            'events'         => $sorted->all(),
            'joinableEvents' => $names ? $open : [],
            'joinCompanies'  => $names,
            'createEvents'   => $open,
        ];
    }

    // ══ Registrants (read-only) ═══════════════════════════════════════════════

    /**
     * People registered for an event the employer is part of. READ-ONLY and deliberately limited:
     * no email, contact number, address, birthday, disability, OFW or 4Ps details. Employers meet
     * the registrants at the event; only PESO admins see and edit the full records.
     *
     * @return list<array<string, mixed>>
     */
    public function registrants(User $user, string $kind, string $eventId): array
    {
        $event = Event::where('kind', $kind)->find($eventId);
        if (! $event || $this->mineCount($event, $user) < 1) {
            J::refuse('That event was not found.', 404);
        }

        return EventRegistration::query()
            ->where('event_id', $event->id)
            ->with('applicant')
            ->orderBy('id')
            ->limit(5000)
            ->get()
            ->filter(fn ($r) => $r->applicant)
            ->map(function ($r) {
                $a = $r->applicant;

                return [
                    'name'                  => trim(preg_replace('/\s+/', ' ', "{$a->first_name} {$a->last_name}") ?? ''),
                    'age'                   => $a->birthday ? max(0, J::ageFrom($a->birthday->format('Y-m-d'))) : null,
                    'gender'                => (string) $a->gender,
                    'education'             => J::EDUCATION[(int) $a->education_rank] ?? '',
                    'school'                => (string) $a->school,
                    'degree'                => (string) $a->degree,
                    'employmentStatus'      => (string) $a->employment_status,
                    'preferredOccupation'   => (string) $a->preferred_occupation,
                    'preferredWorkLocation' => (string) $a->preferred_work_location,
                    'languages'             => implode(', ', $a->languages ?? []) . ($a->other_language ? " ({$a->other_language})" : ''),
                    'skills'                => array_values($a->skills ?? []),
                    'registeredOn'          => $r->created_at?->copy()->timezone('Asia/Manila')->format('Y-m-d'),
                ];
            })
            ->values()
            ->all();
    }

    private function eventHeader(Event $e): array
    {
        return [
            'kind'      => $e->kind,
            'kindLabel' => self::KIND_LABELS[$e->kind] ?? strtoupper($e->kind),
            'id'        => $e->id,
            'name'      => $e->name,
            'date'      => $e->event_date->format('Y-m-d'),
            'time'      => (string) $e->event_time,
            'venue'     => (string) $e->venue,
            'deadline'  => $e->deadline?->format('Y-m-d') ?? '',
        ];
    }

    // ══ Actions ═══════════════════════════════════════════════════════════════

    /** Joins an open event with a first position. */
    public function join(User $user, string $kind, string $eventId, string $companyName, array $pos): void
    {
        $company = $this->resolveCompany($user, $companyName, 'Please add your company first, then you can join an event.');

        $this->locked($kind, $eventId, function (Event $event) use ($user, $company, $pos) {
            $this->assertJoinable($event, $user);
            $this->insert($event, $company, $pos, $user, 'in this event');
        });
    }

    public function addPosition(User $user, string $kind, string $eventId, string $companyName, array $pos): void
    {
        $company = $this->resolveCompany($user, $companyName);

        $this->locked($kind, $eventId, function (Event $event) use ($user, $company, $pos) {
            $this->assertEditable($event, $user);

            if ($this->mineCount($event, $user) >= self::MAX_OWN_PER_EVENT) {
                J::refuse('You can list at most ' . self::MAX_OWN_PER_EVENT . ' positions in one event.');
            }
            $this->insert($event, $company, $pos, $user, 'for ' . $company['name'] . '. Edit it instead');
        });
    }

    public function updatePosition(User $user, string $kind, string $eventId, string $companyName, string $original, array $pos): void
    {
        $this->locked($kind, $eventId, function (Event $event) use ($user, $companyName, $original, $pos) {
            $this->assertEditable($event, $user);
            $target = $this->findMine($event, $user, $companyName, $original);

            try {
                $target->update([
                    'position'           => $pos['position'],
                    'position_key'       => EventPosition::makeKey($target->company, $pos['position']),
                    'min_education_rank' => $pos['min_education_rank'],
                    'required_skills'    => $pos['required_skills'],
                    'description'        => $pos['description'],
                ]);
            } catch (QueryException $e) {
                $this->refuseIfDuplicate($e, "\"{$pos['position']}\" already exists for {$target->company}.");
                throw $e;
            }
        });
    }

    public function removePosition(User $user, string $kind, string $eventId, string $companyName, string $position): void
    {
        $this->locked($kind, $eventId, function (Event $event) use ($user, $companyName, $position) {
            $this->assertEditable($event, $user);
            $target = $this->findMine($event, $user, $companyName, $position);

            // The event is linked to the employer only through their positions: keep the last one.
            if ($this->mineCount($event, $user) < 2) {
                J::refuse('You need at least one position in this event. Edit it instead, or contact PESO Capiz.');
            }

            $target->delete();
        });
    }

    // ══ "Create company" form: post the new company's positions to chosen events ═

    /** @return list<array{kind:string,id:string}> */
    public function cleanPicks(mixed $raw): array
    {
        $out = [];
        $seen = [];
        foreach (is_array($raw) ? $raw : [] as $p) {
            $kind = J::clean(is_array($p) ? ($p['kind'] ?? '') : '');
            $id   = J::clean(is_array($p) ? ($p['id'] ?? '') : '');
            if (! isset(self::KIND_LABELS[$kind]) || $id === '' || isset($seen[$kind . '|' . $id])) {
                continue;
            }
            $seen[$kind . '|' . $id] = true;
            $out[] = ['kind' => $kind, 'id' => $id];
        }
        if (count($out) > self::MAX_EVENTS_PER_CREATE) {
            J::refuse('Please choose at most ' . self::MAX_EVENTS_PER_CREATE . ' events at a time.');
        }

        return $out;
    }

    /**
     * Checks every chosen event BEFORE anything is written, so a problem never leaves a half-created company.
     *
     * @param  list<array{kind:string,id:string}>  $picks
     * @return Collection<int, Event>
     */
    public function resolveTargets(User $user, array $picks, int $newPositions): Collection
    {
        return collect($picks)->map(function ($p) use ($user, $newPositions) {
            $event = Event::where('kind', $p['kind'])->find($p['id']);
            if (! $event) {
                J::refuse('That event was not found.');
            }
            $this->assertJoinable($event, $user);

            if ($event->positions()->count() + $newPositions > self::MAX_PER_EVENT) {
                J::refuse("{$event->name} is full. Please contact PESO Capiz.");
            }

            return $event;
        });
    }

    /** Adds the new company's positions to one event (call inside the create-company transaction). */
    public function addNewCompanyPositions(Event $event, Company $company, Collection $positions, User $user): void
    {
        foreach ($positions as $p) {
            $this->insert(
                $event,
                ['id' => $company->id, 'name' => $company->name],
                $p,
                $user,
                'for ' . $company->name . ' in ' . $event->name
            );
        }
    }

    /** Another account (or an admin-entered row) already uses this company name in an event. */
    public function nameUsedInEvents(string $companyName): bool
    {
        return EventPosition::whereRaw('LOWER(company) = ?', [mb_strtolower(trim($companyName))])->exists();
    }

    // ══ Helpers ═══════════════════════════════════════════════════════════════

    private function today(): string
    {
        return now('Asia/Manila')->toDateString();
    }

    /** Limits a position query to this employer's positions. Works on Builder and on relations. */
    private function mineScope($q, User $user)
    {
        $ids   = Company::where('owner_user_id', $user->getKey())->pluck('id')->all();
        $email = strtolower((string) $user->email);

        return $q->where(function ($w) use ($ids, $email) {
            $w->whereIn('company_id', $ids)->orWhereRaw('LOWER(employer_email) = ?', [$email]);
        });
    }

    private function mineCount(Event $event, User $user): int
    {
        return $this->mineScope(EventPosition::where('event_id', $event->id), $user)->count();
    }

    /**
     * Company names this employer may use: companies they own, plus names on event positions the admin
     * entered with their email. Never free text.
     *
     * @return Collection<string, array{id: ?string, name: string}>  keyed by lower-case name
     */
    private function allowedCompanies(User $user): Collection
    {
        $out = collect();

        foreach (Company::where('owner_user_id', $user->getKey())->orderBy('name')->get(['id', 'name']) as $c) {
            $out[mb_strtolower($c->name)] = ['id' => $c->id, 'name' => $c->name];
        }

        $rows = $this->mineScope(EventPosition::query(), $user)->whereNull('company_id')->distinct()->pluck('company');
        foreach ($rows as $name) {
            $out->put(mb_strtolower($name), $out->get(mb_strtolower($name)) ?? ['id' => null, 'name' => $name]);
        }

        return $out->sortKeys();
    }

    /** @return array{id: ?string, name: string} */
    private function resolveCompany(User $user, string $name, string $emptyMessage = 'Please choose one of your companies.'): array
    {
        $allowed = $this->allowedCompanies($user);
        if ($allowed->isEmpty()) {
            J::refuse($emptyMessage);
        }

        return $allowed->get(mb_strtolower(trim($name))) ?? J::refuse('Please choose one of your companies.');
    }

    /** Runs $fn with the event row locked, so two requests can't both pass a limit or add the same position. */
    private function locked(string $kind, string $eventId, \Closure $fn): void
    {
        if (! isset(self::KIND_LABELS[$kind])) {
            J::refuse('That event was not found.');
        }

        DB::transaction(function () use ($kind, $eventId, $fn) {
            $event = Event::where('kind', $kind)->whereKey($eventId)->lockForUpdate()->first();
            if (! $event) {
                J::refuse('That event was not found.');
            }
            $fn($event);
        });
    }

    /** The employer must already be part of the event, and the event must not have happened yet. */
    private function assertEditable(Event $event, User $user): void
    {
        if ($this->mineCount($event, $user) < 1) {
            J::refuse('That event was not found.');
        }
        if ($event->event_date->format('Y-m-d') < $this->today()) {
            J::refuse("This event has already happened, so its positions can't be changed.");
        }
    }

    /** A new employer may join only while the event is active, hasn't happened and registration is open. */
    private function assertJoinable(Event $event, User $user): void
    {
        $today = $this->today();

        if (! $event->is_active
            || $event->event_date->format('Y-m-d') < $today
            || ($event->deadline && $event->deadline->format('Y-m-d') < $today)) {
            J::refuse('This event is no longer open for new positions.');
        }
        if ($this->mineCount($event, $user) > 0) {
            J::refuse('You are already part of this event. Add positions from its card.');
        }
        if ($event->positions()->count() >= self::MAX_PER_EVENT) {
            J::refuse('This event is full. Please contact PESO Capiz.');
        }
    }

    private function findMine(Event $event, User $user, string $companyName, string $position): EventPosition
    {
        $target = $this->mineScope(EventPosition::where('event_id', $event->id), $user)
            ->whereRaw('LOWER(company) = ?', [mb_strtolower(trim($companyName))])
            ->whereRaw('LOWER(position) = ?', [mb_strtolower(trim($position))])
            ->first();

        return $target ?? J::refuse('That position was not found.');
    }

    /** @param array{id: ?string, name: string} $company */
    private function insert(Event $event, array $company, array $pos, User $user, string $dupeWhere): void
    {
        if ($event->positions()->count() >= self::MAX_PER_EVENT) {
            J::refuse('This event is full. Please contact PESO Capiz.');
        }

        try {
            EventPosition::create([
                'event_id'           => $event->id,
                'company_id'         => $company['id'],
                'company'            => $company['name'],
                'position'           => $pos['position'],
                'position_key'       => EventPosition::makeKey($company['name'], $pos['position']),
                'employer_email'     => strtolower((string) $user->email),
                'min_education_rank' => $pos['min_education_rank'],
                'required_skills'    => $pos['required_skills'],
                'description'        => $pos['description'],
            ]);
        } catch (QueryException $e) {
            $this->refuseIfDuplicate($e, "\"{$pos['position']}\" already exists $dupeWhere.");
            throw $e;
        }
    }

    private function refuseIfDuplicate(QueryException $e, string $message): void
    {
        if (in_array((string) $e->getCode(), ['23000', '23505'], true)) {
            J::refuse($message);
        }
    }
}