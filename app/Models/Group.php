<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Group extends Model
{
    use HasFactory;

    protected $fillable = [
        'id',
        'name',
        'created_at',
        'created_by_local_user_id',
    ];

    protected $keyType = 'string';
    public $incrementing = false;

    // Disable automatic timestamps since we only want created_at
    public $timestamps = false;

    protected $casts = [
        'created_at' => 'datetime',
    ];

    public function members(): HasMany
    {
        return $this->hasMany(GroupMember::class, 'group_id');
    }

    public function locations(): HasMany
    {
        return $this->hasMany(Location::class);
    }
}
