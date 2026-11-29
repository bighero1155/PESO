<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Company extends Model
{
    use HasUlids;

    protected $guarded = [];

    protected $casts = [
        'self_created' => 'boolean',
    ];

    /** Comparable form of a name: lowercase letters and digits only ("A.B.C. Company" = "abc company"). */
    public static function keyFor(string $name): string
    {
        $key = preg_replace('/[^\p{L}\p{N}]+/u', '', mb_strtolower($name)) ?? '';

        return mb_substr($key, 0, 150);
    }

    public function jobs(): HasMany
    {
        return $this->hasMany(Job::class, 'company_id');
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id', 'user_id');
    }
}