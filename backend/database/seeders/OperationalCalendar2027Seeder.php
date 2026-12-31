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
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-01-05',
                'end_date' => null,
                'title' => 'Isra Mikraj Nabi Muhammad SAW 1448 H',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-02-06',
                'end_date' => null,
                'title' => 'Tahun Baru Imlek 2578 Kongzili',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-03-08',
                'end_date' => null,
                'title' => 'Hari Suci Nyepi (Tahun Baru Saka 1949)',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-03-10',
                'end_date' => '2027-03-11',
                'title' => 'Idul Fitri 1448 Hijriah',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional (10 - 11 Maret 2027)',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-03-26',
                'end_date' => null,
                'title' => 'Wafat Yesus Kristus',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-03-28',
                'end_date' => null,
                'title' => 'Kebangkitan Yesus Kristus (Paskah)',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-05-01',
                'end_date' => null,
                'title' => 'Hari Buruh Internasional',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-05-06',
                'end_date' => null,
                'title' => 'Kenaikan Yesus Kristus',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-05-17',
                'end_date' => null,
                'title' => 'Idul Adha 1448 Hijriah',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-05-20',
                'end_date' => null,
                'title' => 'Hari Raya Waisak 2571 BE',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-06-01',
                'end_date' => null,
                'title' => 'Hari Lahir Pancasila',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-06-06',
                'end_date' => null,
                'title' => '1 Muharam Tahun Baru Islam 1449 Hijriah',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-08-15',
                'end_date' => null,
                'title' => 'Maulid Nabi Muhammad SAW',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-08-17',
                'end_date' => null,
                'title' => 'Proklamasi Kemerdekaan',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-12-25',
                'end_date' => null,
                'title' => 'Kelahiran Yesus Kristus',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            [
                'event_date' => '2027-12-26',
                'end_date' => null,
                'title' => 'Isra Mikraj Nabi Muhammad SAW 1449 H',
                'category' => 'holiday',
                'description' => 'Hari Libur Nasional',
                'reminder_days_before' => 1,
            ],
            // Semester Financial Report Closing 2027
            [
                'event_date' => '2027-06-30',
                'end_date' => null,
                'title' => 'Semester Financial Report Closing',
                'category' => 'closing',
                'description' => 'Penutupan laporan keuangan semester I 2027. Revisi dapat dilakukan bila ada perubahan.',
                'reminder_days_before' => 2,
            ],
        ];

        // Jadwal Buka–Tutup Buku Bulanan 2027 (pola 4-4-5, potongan Semester I 30 Jun & tutup tahun 31 Des)
        $accountingPeriods = [
            ['name' => 'Januari',   'weeks' => 'W1–W4',   'start' => '2027-01-01', 'end' => '2027-01-31', 'note' => 'W1 berisi 1–10 Jan'],
            ['name' => 'Februari',  'weeks' => 'W5–W8',   'start' => '2027-02-01', 'end' => '2027-02-28', 'note' => '4 minggu penuh'],
            ['name' => 'Maret',     'weeks' => 'W9–W13',  'start' => '2027-03-01', 'end' => '2027-04-04', 'note' => 'Termasuk 1–4 Apr'],
            ['name' => 'April',     'weeks' => 'W14–W17', 'start' => '2027-04-05', 'end' => '2027-05-02', 'note' => 'Termasuk 1–2 Mei'],
            ['name' => 'Mei',       'weeks' => 'W18–W21', 'start' => '2027-05-03', 'end' => '2027-05-30', 'note' => '4 minggu penuh'],
            ['name' => 'Juni',      'weeks' => 'W22–W26', 'start' => '2027-05-31', 'end' => '2027-06-30', 'note' => 'Termasuk 31 Mei; Semester I Closing'],
            ['name' => 'Juli',      'weeks' => 'W27–W30', 'start' => '2027-07-01', 'end' => '2027-08-01', 'note' => 'Mulai 1 Jul, termasuk 1 Agu'],
            ['name' => 'Agustus',   'weeks' => 'W31–W34', 'start' => '2027-08-02', 'end' => '2027-08-29', 'note' => '4 minggu penuh'],
            ['name' => 'September', 'weeks' => 'W35–W39', 'start' => '2027-08-30', 'end' => '2027-10-03', 'note' => 'Termasuk 30–31 Agu & 1–3 Okt'],
            ['name' => 'Oktober',   'weeks' => 'W40–W43', 'start' => '2027-10-04', 'end' => '2027-10-31', 'note' => '4 minggu penuh'],
            ['name' => 'November',  'weeks' => 'W44–W47', 'start' => '2027-11-01', 'end' => '2027-11-28', 'note' => '4 minggu penuh'],
            ['name' => 'Desember',  'weeks' => 'W48–W52', 'start' => '2027-11-29', 'end' => '2027-12-31', 'note' => 'Termasuk 29–30 Nov; tutup tahun 31 Des'],
        ];

        foreach ($accountingPeriods as $period) {
            $rangeLabel = sprintf(
                'Periode Buku %s 2027 (%s): %s s/d %s. %s.',
                $period['name'],
                $period['weeks'],
                $period['start'],
                $period['end'],
                $period['note']
            );

            $events[] = [
                'event_date' => $period['start'],
                'end_date' => null,
                'title' => "Buka Buku {$period['name']} 2027",
                'category' => 'operational',
                'description' => $rangeLabel,
                'reminder_days_before' => 2,
            ];

            $events[] = [
                'event_date' => $period['end'],
                'end_date' => null,
                'title' => "Tutup Buku {$period['name']} 2027",
                'category' => 'closing',
                'description' => $rangeLabel,
                'reminder_days_before' => 2,
            ];
        }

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
                    'reminder_days_before' => $item['reminder_days_before'],
                    'reminder_time' => '08:00:00',
                    'source' => $source,
                ]
            );
        }
    }
}
