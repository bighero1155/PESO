<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContactMessage extends Model
{
    public const NEW     = 'new';
    public const READ    = 'read';
    public const REPLIED = 'replied';

    protected $guarded = [];

    protected $casts = [
        'read_at'    => 'datetime',
        'replied_at' => 'datetime',
    ];
}