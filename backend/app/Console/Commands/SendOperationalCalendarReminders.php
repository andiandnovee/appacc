<?php

namespace App\Console\Commands;

use App\Services\OperationalCalendarReminderService;
use Carbon\Carbon;
use Illuminate\Console\Command;

class SendOperationalCalendarReminders extends Command
{
    protected $signature = 'calendar:send-reminders
        {--date= : Simulasikan tanggal/waktu tertentu (YYYY-MM-DD atau YYYY-MM-DD HH:MM:SS)}
        {--dry-run : Hanya hitung pengingat yang akan dikirim tanpa mengirim notifikasi}';

    protected $description = 'Kirim notifikasi in-app dan push FCM untuk agenda kalender operasional yang jatuh tempo';

    public function handle(OperationalCalendarReminderService $service): int
    {
        $dateOption = $this->option('date');
        $now = $dateOption
            ? Carbon::parse($dateOption, config('app.timezone') === 'UTC' ? 'Asia/Jakarta' : config('app.timezone'))
            : null;
        $dryRun = (bool) $this->option('dry-run');

        $stats = $service->sendDueReminders($now, $dryRun);

        $mode = $dryRun ? '[DRY-RUN] ' : '';
        $this->info(sprintf(
            '%sCalendar reminders selesai. Dicek: %d, dikirim: %d, dilewati (sudah terkirim): %d, FCM sent: %d, FCM failed: %d.',
            $mode,
            $stats['checked'],
            $stats['dispatched'],
            $stats['skipped'],
            $stats['push_sent'],
            $stats['push_failed']
        ));

        return self::SUCCESS;
    }
}
