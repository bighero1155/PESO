<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CdspSchedule extends Model
{
    protected $fillable = [
        'institution',
        'event_date',
        'time_range',
        'teacher_name',
        'teacher_email',
        'teacher_contact',
        'teacher_position',
        'participants',
        'topics',
        'status',
        'approved_at',
        'rejection_reason',
    ];

    protected $casts = [
        'event_date'  => 'date:Y-m-d',
        'participants' => 'array',
        'topics'       => 'array',
        'approved_at'  => 'datetime',
    ];
}