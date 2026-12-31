<?php

namespace App\Services;

use App\Models\AuditEvent;
use App\Models\AuditNotification;
use App\Models\OperationalEvent;
use App\Models\OperationalEventReminder;
use App\Models\User;
use App\Models\UserDevice;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Spatie\Permission\Models\Role;

class OperationalCalendarReminderService
{
    public function __construct(private FcmService $fcmService) {}

    /**
     * Dispatch reminders whose trigger date (event_date - reminder_days_before)
     * matches today and whose reminder_time has passed in Asia/Jakarta timezone.
     *
     * @return array{checked:int, dispatched:int, skipped:int, push_sent:int, push_failed:int}
     */
    public function sendDueReminders(?Carbon $now = null, bool $dryRun = false): array
    {
        $tz = config('app.timezone', 'Asia/Jakarta');
        if ($tz === 'UTC') {
            $tz = 'Asia/Jakarta';
        }

        $current = $now ? $now->copy()->timezone($tz) : Carbon::now($tz);
        $today = $current->toDateString();
        $currentTime = $current->format('H:i:s');

        $events = OperationalEvent::query()
            ->where('reminder_enabled', true)
            ->whereDate('event_date', '>=', $today)
            ->whereDate('event_date', '<=', $current->copy()->addDays(31)->toDateString())
            ->orderBy('event_date')
            ->get();

        $stats = [
            'checked' => 0,
            'dispatched' => 0,
            'skipped' => 0,
            'push_sent' => 0,
            'push_failed' => 0,
        ];

        foreach ($events as $event) {
            $eventDate = Carbon::parse($event->event_date->format('Y-m-d'), $tz);
            $triggerDate = $eventDate->copy()->subDays((int) $event->reminder_days_before)->toDateString();

            if ($triggerDate !== $today) {
                continue;
            }

            $reminderTime = $event->reminder_time ?: '08:00:00';
            if ($reminderTime > $currentTime) {
                continue;
            }

            $stats['checked']++;
            $recipients = $this->resolveRecipients($event);

            foreach ($recipients as $user) {
                $alreadySent = OperationalEventReminder::query()
                    ->where('operational_event_id', $event->id)
                    ->where('user_id', $user->id)
                    ->where('remind_for_date', $eventDate->toDateString())
                    ->where('sent_date', $today)
                    ->exists();

                if ($alreadySent) {
                    $stats['skipped']++;

                    continue;
                }

                if ($dryRun) {
                    $stats['dispatched']++;

                    continue;
                }

                $result = $this->dispatchToUser($event, $user, null, $today);
                $stats['dispatched']++;
                $stats['push_sent'] += $result['push_sent'];
                $stats['push_failed'] += $result['push_failed'];
            }
        }

        return $stats;
    }

    /**
     * Send an immediate reminder for a specific event (manual trigger / test push).
     *
     * @return array{recipients:int, push_sent:int, push_failed:int, fcm_configured:bool}
     */
    public function sendReminderNow(OperationalEvent $event, User $actor, bool $onlyActor = false): array
    {
        $tz = config('app.timezone', 'Asia/Jakarta');
        if ($tz === 'UTC') {
            $tz = 'Asia/Jakarta';
        }
        $today = Carbon::now($tz)->toDateString();

        $recipients = $onlyActor ? collect([$actor]) : $this->resolveRecipients($event);
        if ($recipients->isEmpty()) {
            $recipients = collect([$actor]);
        }

        $pushSent = 0;
        $pushFailed = 0;

        foreach ($recipients as $user) {
            $result = $this->dispatchToUser($event, $user, $actor, $today, false);
            $pushSent += $result['push_sent'];
            $pushFailed += $result['push_failed'];
        }

        return [
            'recipients' => $recipients->count(),
            'push_sent' => $pushSent,
            'push_failed' => $pushFailed,
            'fcm_configured' => $this->fcmService->isConfigured(),
        ];
    }

    /**
     * @return Collection<int, User>
     */
    public function resolveRecipients(OperationalEvent $event): Collection
    {
        if ($event->scope === 'personal') {
            $owner = $event->owner_user_id ? User::find($event->owner_user_id) : null;

            return $owner && $owner->is_active ? collect([$owner]) : collect();
        }

        $roleName = strtolower(trim((string) ($event->target_role ?: 'accounting')));
        $role = Role::query()
            ->where('name', $roleName)
            ->where('guard_name', 'api')
            ->first();

        if (! $role) {
            return collect();
        }

        return $role->users()
            ->where('is_active', true)
            ->get()
            ->unique('id')
            ->values();
    }

    /**
     * @return array{push_sent:int, push_failed:int}
     */
    private function dispatchToUser(
        OperationalEvent $event,
        User $user,
        ?User $actor,
        string $sentDate,
        bool $recordDedupe = true
    ): array {
        $title = $this->formatTitle($event);
        $body = $this->formatBody($event);
        $eventDateStr = $event->event_date->format('Y-m-d');

        $auditEvent = AuditEvent::create([
            'actor_user_id' => $actor?->id,
            'actor_name' => $actor?->name ?? 'Kalender Operasional',
            'actor_roles' => $actor ? $actor->getRoleNames()->values()->all() : [],
            'business_domain' => 'calendar',
            'event_code' => 'calendar.reminder.sent',
            'action' => 'notify',
            'severity' => 'info',
            'outcome' => 'success',
            'auditable_type' => OperationalEvent::class,
            'auditable_id' => (string) $event->id,
            'subject_label' => $event->title,
            'description' => $body,
            'metadata' => [
                'operational_event_id' => $event->id,
                'event_date' => $eventDateStr,
                'category' => $event->category,
                'scope' => $event->scope,
                'target_role' => $event->target_role,
                'manual' => $actor !== null,
            ],
            'occurred_at' => now(),
            'created_at' => now(),
        ]);

        $notification = AuditNotification::create([
            'user_id' => $user->id,
            'audit_event_id' => $auditEvent->id,
            'title' => $title,
            'body' => $body,
            'link' => '/calendar?date='.$eventDateStr,
        ]);

        $pushSent = 0;
        $pushFailed = 0;

        if (config('services.fcm.enabled') && $this->fcmService->isConfigured()) {
            $devices = UserDevice::query()
                ->where('user_id', $user->id)
                ->where('is_active', true)
                ->get();

            foreach ($devices as $device) {
                $log = $this->fcmService->sendToDevice(
                    $device,
                    $auditEvent,
                    $notification,
                    $title,
                    $body
                );
                if ($log->status === 'sent') {
                    $pushSent++;
                } else {
                    $pushFailed++;
                }
            }
        }

        if ($recordDedupe) {
            OperationalEventReminder::firstOrCreate(
                [
                    'operational_event_id' => $event->id,
                    'user_id' => $user->id,
                    'remind_for_date' => $eventDateStr,
                    'sent_date' => $sentDate,
                ],
                [
                    'channel' => $pushSent > 0 ? 'both' : 'in_app',
                    'sent_at' => now(),
                ]
            );
        }

        return [
            'push_sent' => $pushSent,
            'push_failed' => $pushFailed,
        ];
    }

    private function formatTitle(OperationalEvent $event): string
    {
        $prefix = match ($event->category) {
            'holiday' => 'Libur Nasional',
            'closing' => 'Financial Closing',
            'operational' => 'Agenda Operasional',
            default => 'Pengingat Agenda',
        };

        return $prefix.': '.$event->title;
    }

    private function formatBody(OperationalEvent $event): string
    {
        $date = $event->event_date->locale('id')->translatedFormat('l, d F Y');
        if ($event->end_date && $event->end_date->format('Y-m-d') !== $event->event_date->format('Y-m-d')) {
            $date .= ' – '.$event->end_date->locale('id')->translatedFormat('d F Y');
        }

        $hLabel = $event->reminder_days_before > 0
            ? sprintf(' (H-%d)', $event->reminder_days_before)
            : ' (Hari H)';

        $scopeLabel = $event->scope === 'role'
            ? 'Semua '.($event->target_role ?: 'accounting')
            : 'Pengingat pribadi';

        $desc = trim((string) ($event->description ?? ''));
        $suffix = $desc !== '' ? ' · '.$desc : '';

        return sprintf('%s%s · %s%s', $date, $hLabel, $scopeLabel, $suffix);
    }
}
