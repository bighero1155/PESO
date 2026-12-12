<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Applicant extends Model
{
    protected $guarded = [];

    protected $hidden = ['contact'];

    protected $casts = [
        'birthday' => 'date',
        'languages' => 'array',
        'skills' => 'array',
        'months_looking_for_work' => 'integer',
        'education_rank' => 'integer',
        'consent_given_at' => 'datetime',
    ];

    public function applications(): HasMany
    {
        return $this->hasMany(Application::class);
    }

    /** Job Fair / LRA / SRA registrations (with ->event and ->positions). */
    public function eventRegistrations(): HasMany
    {
        return $this->hasMany(EventRegistration::class);
    }
}