<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CdspActivity extends Model
{
    public const PENDING   = 'pending';
    public const APPROVED  = 'approved';
    public const REJECTED  = 'rejected';
    public const CANCELLED = 'cancelled';

    public const PUBLIC_CACHE = 'cdsp_public';

    protected $guarded = [];

    protected $casts = [
        'event_date'  => 'date',
        'groups'      => 'array',
        'headcounts'  => 'array',
        'topics'      => 'array',
        'photos'      => 'array',
        'reviewed_at' => 'datetime',
    ];
}