<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Job extends Model
{
    use HasUlids;

    public const PUBLIC_CACHE_KEY = 'jobs_public';

    protected $table = 'job_listings';

    protected $guarded = [];

    protected $casts = [
        'required_skills' => 'array',
        'is_active' => 'boolean',
        'expires_on' => 'date',
        'min_age' => 'integer',
        'max_age' => 'integer',
        'min_education_rank' => 'integer',
    ];

    protected $hidden = ['employer_email'];

    protected static function booted(): void
    {
        static::saved(fn () => DB::afterCommit(fn () => Cache::forget(self::PUBLIC_CACHE_KEY)));
        static::deleted(fn () => DB::afterCommit(fn () => Cache::forget(self::PUBLIC_CACHE_KEY)));
    }

    public function applications(): HasMany
    {
        return $this->hasMany(Application::class);
    }

    public function scopeOpen(Builder $query): Builder
    {
        return $query
            ->where('is_active', true)
            ->where(function (Builder $q) {
                $q->whereNull('expires_on')
                  ->orWhere('expires_on', '>=', now('Asia/Manila')->toDateString());
            });
    }

    public function expiresOnString(): string
    {
        return $this->expires_on ? Carbon::parse($this->expires_on)->toDateString() : '';
    }

    public function isExpired(): bool
    {
        $expiresOn = $this->expiresOnString();

        return $expiresOn !== '' && now('Asia/Manila')->toDateString() > $expiresOn;
    }

    public function isOpen(): bool
    {
        return $this->is_active && ! $this->isExpired();
    }

        public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_id');
    }

    public function toPublicArray(): array
    {
        return [
            'id' => $this->id,
            'company' => $this->company,
            'position' => $this->position,
            'location' => $this->location,
            'salaryRange' => $this->salary_range,
            'minAge' => $this->min_age,
            'maxAge' => $this->max_age,
            'minEducationRank' => $this->min_education_rank,
            'requiredSkills' => $this->required_skills ?? [],
            'description' => $this->description ?? '',
            'expiresOn' => $this->expiresOnString(),
        ];
    }
}