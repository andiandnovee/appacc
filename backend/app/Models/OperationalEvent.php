<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OperationalEvent extends Model
{
    protected $fillable = [
        'title',
        'description',
        'event_date',
        'end_date',
        'category',
        'scope',
        'target_role',
        'owner_user_id',
        'reminder_enabled',
        'reminder_days_before',
        'reminder_time',
        'is_system_default',
        'source',
    ];

    protected $casts = [
        'event_date' => 'date:Y-m-d',
        'end_date' => 'date:Y-m-d',
        'reminder_enabled' => 'boolean',
        'reminder_days_before' => 'integer',
        'is_system_default' => 'boolean',
    ];

    public const CATEGORIES = ['holiday', 'closing', 'operational', 'reminder'];

    public const SCOPES = ['role', 'personal'];

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function reminders(): HasMany
    {
        return $this->hasMany(OperationalEventReminder::class);
    }
}
