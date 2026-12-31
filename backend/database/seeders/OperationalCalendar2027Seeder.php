<?php

namespace Database\Seeders;

use App\Models\OperationalEvent;
use Illuminate\Database\Seeder;

class OperationalCalendar2027Seeder extends Seeder
{
    public function run(): void
    {
        $source = 'PT. Indofood Sukses Makmur Tbk — Operational Calendar Year 2027';

        $events = [
            // Hari Libur Nasional 2027
            [
                'event_date' => '2027-01-01',
                'end_date' => null,
                'title' => 'Tahun Baru 2027 Masehi',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-01-05',
                'end_date' => null,
                'title' => 'Isra Mikraj Nabi Muhammad SAW 1448 H',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-02-06',
                'end_date' => null,
                'title' => 'Tahun Baru Imlek 2578 Kongzili',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-03-08',
                'end_date' => null,
                'title' => 'Hari Suci Nyepi (Tahun Baru Saka 1949)',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-03-10',
                'end_date' => '2027-03-11',
                'title' => 'Idul Fitri 1448 Hijriah',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional (10 - 11 Maret 2027)',
            ],
            [
                'event_date' => '2027-03-26',
                'end_date' => null,
                'title' => 'Wafat Yesus Kristus',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-03-28',
                'end_date' => null,
                'title' => 'Kebangkitan Yesus Kristus (Paskah)',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-05-01',
                'end_date' => null,
                'title' => 'Hari Buruh Internasional',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-05-06',
                'end_date' => null,
                'title' => 'Kenaikan Yesus Kristus',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-05-17',
                'end_date' => null,
                'title' => 'Idul Adha 1448 Hijriah',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-05-20',
                'end_date' => null,
                'title' => 'Hari Raya Waisak 2571 BE',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-06-01',
                'end_date' => null,
                'title' => 'Hari Lahir Pancasila',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-06-06',
                'end_date' => null,
                'title' => '1 Muharam Tahun Baru Islam 1449 Hijriah',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-08-15',
                'end_date' => null,
                'title' => 'Maulid Nabi Muhammad SAW',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-08-17',
                'end_date' => null,
                'title' => 'Proklamasi Kemerdekaan',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-12-25',
                'end_date' => null,
                'title' => 'Kelahiran Yesus Kristus',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            [
                'event_date' => '2027-12-26',
                'end_date' => null,
                'title' => 'Isra Mikraj Nabi Muhammad SAW 1449 H',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
            ],
            // Semester Financial Report Closing 2027
            [
                'event_date' => '2027-06-30',
                'end_date' => null,
                'title' => 'Semester Financial Report Closing',
                'category' => 'closing',
                'description' => 'Penutupan laporan keuangan semester I 2027. Revisi dapat dilakukan bila ada perubahan.',
            ],
        ];

        foreach ($events as $item) {
            OperationalEvent::updateOrCreate(
                [
                    'title' => $item['title'],
                    'event_date' => $item['event_date'],
                    'is_system_default' => true,
                ],
                [
                    'end_date' => $item['end_date'],
                    'description' => $item['description'],
                    'category' => $item['category'],
                    'scope' => 'role',
                    'target_role' => 'accounting',
                    'owner_user_id' => null,
                    'reminder_enabled' => true,
                    'reminder_days_before' => $item['category'] === 'closing' ? 3 : 1,
                    'reminder_time' => '08:00:00',
                    'source' => $source,
                ]
            );
        }
    }
}
