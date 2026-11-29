<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EventPosition extends Model
{
    protected $guarded = [];

    protected $casts = [
        'required_skills'    => 'array',
        'min_education_rank' => 'integer',
    ];

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function registrants(): HasMany
    {
        return $this->hasMany(EventRegistrationPosition::class, 'event_position_id');
    }

    /** Same key the browser builds: "company||position", lower-case. */
    public static function makeKey(string $company, string $position): string
    {
        return mb_strtolower(trim($company)) . '||' . mb_strtolower(trim($position));
    }
}