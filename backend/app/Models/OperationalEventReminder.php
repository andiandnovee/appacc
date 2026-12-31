<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OperationalEventReminder extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'operational_event_id',
        'user_id',
        'remind_for_date',
        'sent_date',
        'channel',
        'sent_at',
    ];

    protected $casts = [
        'remind_for_date' => 'date:Y-m-d',
        'sent_date' => 'date:Y-m-d',
        'sent_at' => 'datetime',
    ];

    public function event(): BelongsTo
    {
        return $this->belongsTo(OperationalEvent::class, 'operational_event_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
