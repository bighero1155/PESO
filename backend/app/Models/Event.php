<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Cache;

class Event extends Model
{
    use HasUlids;

    public const KINDS = ['fair', 'lra', 'sra'];
    public const PUBLIC_FAIRS_CACHE = 'jobfairs_public';

    protected $guarded = [];

    protected $casts = [
        'event_date' => 'date',
        'deadline'   => 'date',
        'is_active'  => 'boolean',
    ];

    public function positions(): HasMany
    {
        return $this->hasMany(EventPosition::class)->orderBy('id');
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(EventRegistration::class);
    }

    /** True once the end of the deadline day (Philippine time) has passed. */
    public function isClosed(): bool
    {
        if (! $this->deadline) {
            return false;
        }

        $endOfDeadline = Carbon::parse($this->deadline->format('Y-m-d'), 'Asia/Manila')->endOfDay();

        return now('Asia/Manila')->greaterThan($endOfDeadline);
    }

    public static function forgetPublicCache(): void
    {
        Cache::forget(self::PUBLIC_FAIRS_CACHE);
    }
}