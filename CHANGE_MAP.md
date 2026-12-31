# Peta Perubahan Aktif

## 2026-12-31 — Koreksi palet mode terang/gelap dan persistensi state `Collapsible`

- **Ringkasan:** melembutkan kontras mode terang (latar slate lembut `#dde3ec` dan permukaan `#eff2f6` agar tidak silau), merapikan kontras teks/border dan token semantik pada mode gelap, menambahkan `color-scheme` + skrip inisialisasi tema awal di `index.html` serta `@custom-variant dark` Tailwind v4 di `index.css`, dan memperbaiki alias CSS background/teks yang belum terdefinisi (`--bg-page`, `--bg-elevated`, `--bg-subtle`, `--bg-muted`, `--bg-input`, serta `Navbar.module.css`). Komponen shared `Collapsible` kini otomatis mengingat status terbuka/tertutup per user, halaman (`pathname`), dan judul/kunci (`storageKey`) di `localStorage` baik untuk mode uncontrolled maupun controlled.
- **Modul/file:** `frontend/src/assets/css/tokens.css`, `frontend/src/index.css`, `frontend/index.html`, `frontend/src/components/ui/Themetoggle.tsx`, `frontend/src/components/ui/Navbar.module.css`, `frontend/src/pages/invoice/DebetNota/DebetNota.module.css`, `frontend/src/pages/invoice/StnkJournal/StnkJournal.module.css`, `frontend/src/components/ui/Collapsible.tsx`, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency.
- **Status/verifikasi:** menunggu ESLint dan production build frontend akhir.

## 2026-12-31 — Persistensi pengaturan jadwal invoice, default push Hari H, dan Geser dari Sini

- **Ringkasan:** mengaktifkan push reminder default pada **Hari H (`H-0`, `08:00`)** untuk setiap tanggal penerimaan invoice, menyimpan pengaturan generator terakhir ke tabel `settings` (`calendar_invoice_config`), serta menambahkan tombol **Geser dari Sini** pada panel samping tanggal penerimaan invoice untuk memajukan/memundurkan jadwal mulai tanggal tertentu sehingga periode setelahnya otomatis bergeser mengikuti pengaturan tersimpan. Penggantian otomatis memakai tanggal paling awal antara tanggal asli dan tanggal baru agar tidak meninggalkan jadwal duplikat saat digeser mundur maupun maju.
- **Modul/file:** `backend/app/Http/Controllers/Api/OperationalEventController.php`, `backend/routes/api.php`, `frontend/src/pages/calendar/invoiceSchedule.ts`, `frontend/src/pages/calendar/index.tsx`, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** menambah endpoint `GET` dan `PUT /api/calendar/invoice-config` di bawah `auth:api` (simpan dibatasi role `super-admin`, `admin`, `accounting`). Tidak ada migration atau dependency baru; memakai tabel `settings`.
- **Status/verifikasi:** `php -l`, Pint (2 file), `route:list --path=calendar`, ESLint (`index.tsx` & `invoiceSchedule.ts`), dan production build frontend (`vite build`) lulus.

## 2026-12-31 — Perbaikan `Button type="submit"` dan layout footer `Modal` di dalam `<form>`

- **Ringkasan:** memperbaiki komponen shared `Button` agar `type="submit"` tidak tertimpa menjadi `type="button"` (sebelumnya `type: "button"` dipasang setelah `...restProps`, sehingga seluruh tombol submit modal tidak memicu `onSubmit`), serta menambahkan aturan `.panel > form` (flex column + `min-height: 0`) pada `Modal.module.css` agar `Modal.Body` dapat scroll dan `Modal.Footer` selalu terlihat.
- **Modul/file:** `frontend/src/components/ui/Button.tsx`, `frontend/src/components/ui/Modal.module.css`, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency.
- **Status/verifikasi:** ESLint `Button.tsx` (0 error; 2 warning lama unused import) dan production build frontend (`vite build`) berhasil.

## 2026-12-31 — Generator & reset jadwal penerimaan invoice pada Kalender Operasional

- **Ringkasan:** menambahkan modal **Generate Jadwal Invoice** di `/calendar` dengan konfigurasi tahap pembayaran per bulan (array dinamis, default 2 tahap: tgl `1` & `15`), **hari kerja** (default Senin s/d Jumat, menjadi acuan tanggal pembayaran tentatif), hari penerimaan mingguan (default Selasa & Kamis), jumlah penerimaan per periode (default `4`), rentang **tanggal mulai s/d tanggal akhir** generate (bisa berbeda pola per rentang), skip otomatis hari Libur Nasional (`holiday`), preview editable per periode (edit nama, geser/hapus/extend `+ Hari`, edit tanggal bayar tentatif), serta tombol reset per rentang / per tahun. Di tampilan kalender, hanya **1 periode invoice aktif** yang diberi warna highlight khusus; periode non-aktif tampil polos dan infonya muncul saat hover.
- **Modul/file:** `backend/app/Http/Controllers/Api/OperationalEventController.php`, `backend/routes/api.php`, `frontend/src/pages/calendar/invoiceSchedule.ts`, `frontend/src/pages/calendar/index.tsx`, `frontend/src/pages/calendar/Calendar.module.css`, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** menambah endpoint `POST /api/calendar/events/reset-invoice` (mendukung filter `from_date`, `to_date`, `year`) di bawah `auth:api` (dibatasi role `super-admin`, `admin`, `accounting`, hanya menghapus `source` berawalan `Jadwal Penerimaan Invoice`). Tidak ada perubahan schema database atau dependency baru.
- **Status/verifikasi:** `php -l`, Pint, ESLint (`index.tsx` & `invoiceSchedule.ts`), dan production build frontend (`vite build`) lulus.

## 2026-12-31 — Perbaikan registrasi ulang token web push FCM setelah login ulang

- **Ringkasan:** memperbaiki status tombol **Push Aktif** pada `/notifications` dan `/calendar` agar mengecek ketersediaan token lokal (`isWebPushRegistered()`) selain izin browser, serta membuat `initializeForegroundPush()` otomatis mendaftarkan ulang device token FCM saat izin browser sudah `granted` namun token terhapus setelah logout. Sebelumnya `active_devices` tetap `0` setelah logout/login ulang meskipun UI menampilkan push aktif.
- **Modul/file:** `frontend/src/lib/webPush.ts`, `frontend/src/pages/notifications/index.tsx`, `frontend/src/pages/calendar/index.tsx`, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency.
- **Status/verifikasi:** menunggu ESLint dan build frontend.

## 2026-12-31 — Perbaikan race condition OAuth callback Google ke `/login`

- **Ringkasan:** mencegah `AuthProvider` memanggil `GET /api/auth/me` saat halaman `/auth/callback` dimuat dan mencegah `forceLogout()` pada interceptor Axios mengalihkan browser ke `/login` saat berada di `/login` atau `/auth/callback`. Sebelumnya, request `/auth/me` → `/auth/refresh` yang gagal (401 karena cookie belum terpasang) memaksa redirect ke `/login` sebelum `POST /api/auth/exchange` selesai.
- **Modul/file:** `frontend/src/hooks/useAuth.tsx`, `frontend/src/api/axios.ts`, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency.
- **Status/verifikasi:** menunggu ESLint dan build frontend.

## 2026-12-31 — Kalender Operasional & Tutup Buku Bulanan terintegrasi Push/FCM

- **Ringkasan:** menambahkan fitur Kalender Operasional & Agenda Pengingat di `/calendar` (tampilan Bulanan dengan nomor minggu ISO, Tahunan 12 bulan, dan Daftar Agenda) dengan **style default Kalender Operasional (Tutup Buku)** yang memotong grid bulan & kartu 12 bulan tepat pada batas Buka–Tutup Buku (contoh: April 2027 = `05 Apr – 02 Mei`), serta toggle ke **Kalender Tahunan (Original)** standar masehi. Data default dari **PT. Indofood Sukses Makmur Tbk — Operational Calendar Year 2027** (17 libur nasional + 1 Semester Financial Report Closing pada 30 Juni 2027 + **12 jadwal Buka Buku & 12 Tutup Buku bulanan** pola 4–4–5) di-seed dengan target default seluruh user role `accounting`; seluruh Buka Buku, Tutup Buku, dan Closing masuk antrian pengingat **H-2 hari sebelumnya** pukul `08:00`. Panel tanggal menampilkan banner **Periode Buku aktif** secara otomatis dari pasangan event Buka–Tutup Buku. Modal **Tambah Kalender Tahun Baru** mendukung pemilihan rentang **Dari Week – Sampai Week** (W1–W53) per bulan yang langsung menghitung tanggal otomatis (termasuk edit manual jika ada pemotongan tengah minggu) dengan default antrian notif H-2.
- **Modul/file:** `backend/database/migrations/2026_12_31_000001_create_operational_calendar_tables.php`, `backend/app/Models/OperationalEvent.php`, `backend/app/Models/OperationalEventReminder.php`, `backend/database/seeders/OperationalCalendar2027Seeder.php`, `backend/database/seeders/DatabaseSeeder.php`, `backend/app/Services/OperationalCalendarReminderService.php`, `backend/app/Console/Commands/SendOperationalCalendarReminders.php`, `backend/app/Http/Controllers/Api/OperationalEventController.php`, `backend/routes/api.php`, `backend/routes/console.php`, `frontend/src/pages/calendar/index.tsx`, `frontend/src/pages/calendar/Calendar.module.css`, `frontend/src/App.tsx`, `frontend/src/components/ui/Sidebar.tsx`, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** menambah tabel `operational_events` dan `operational_event_reminders`, serta endpoint `/api/calendar/events` (CRUD, `bulk`, dan `remind-now`) di bawah `auth:api`. Tidak ada dependency baru.
- **Status/verifikasi:** menunggu hasil lint/build akhir dan migrasi+seeder perlu dijalankan pada database lingkungan deployment.

## 2026-12-31 — Perapihan Audit Activity, pengaturan role penerima, dan status FCM admin

- **Ringkasan:** halaman `/admin/audit-activity` dirapikan menjadi tiga tab (`Riwayat Event`, `Rule Notifikasi`, `Status FCM & Log`) memakai komponen `Tabs`. Tab `Rule Notifikasi` menambahkan filter rule, chip toggle cepat untuk `actor` dan seluruh role guard `api`, serta dropdown tambah user spesifik (`user:<id>`). Tab `Status FCM & Log` menampilkan status konfigurasi FCM, driver queue/pending jobs, device aktif, tombol tes kirim push, dan log `notification_logs` terbaru.
- **Modul/file:** `backend/routes/api.php`, `backend/app/Http/Controllers/Api/AuditEventController.php`, `frontend/src/pages/admin/AuditActivity/index.tsx`, `frontend/src/pages/admin/AuditActivity/AuditActivity.module.css`, serta artefak `frontend/dist`.
- **Dampak API/database/dependency:** menambah dua endpoint khusus `super-admin`: `GET /api/admin/audit/status` dan `POST /api/admin/audit/test-push`. Tidak ada perubahan schema database atau dependency.
- **Status/verifikasi:** `php -l`, Pint, dan `route:list --path=admin/audit` lulus; ESLint `AuditActivity/index.tsx` lulus tanpa error; production build frontend (`vite build`) berhasil (peringatan chunk besar lama tetap muncul).

## 2026-12-23 — Perubahan sumber nilai Last KM pada logbook kendaraan

- **Ringkasan:** perhitungan `last_km` per cost center pada `VehicleLogbookController::summary()` dan `lastKm()` diubah dari `end_km` tertinggi lintas waktu menjadi input terakhir (`year DESC, month DESC, updated_at DESC, id DESC`) pada periode sebelum bulan/tahun yang dipilih (atau periode sebelumnya terakhir yang memiliki data). Label UI ringkasan logbook disesuaikan dari `Last KM (All Time)` menjadi `Last KM (Sebelumnya)`.
- **Modul/file:** `backend/app/Http/Controllers/Api/VehicleLogbookController.php`, `frontend/src/pages/invoice/VehicleLogBook/LogbookSummarySection.tsx`, serta artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan bentuk respons API, schema database, atau dependency; `lastKm()` kini menerima parameter opsional `month` dan `year` (route masih belum terdaftar seperti sebelumnya).
- **Status/verifikasi:** `php -l` lulus, ESLint pada `LogbookSummarySection.tsx` lulus tanpa error (1 warning lama `todayInputValue`), dan production build frontend (`vite build`) berhasil.

## 2026-12-10 — Pengisian Base Line Date pada seluruh export ZF0002

- **Ringkasan:** kolom `Base Line Date` (kolom `Z` / index 25) pada seluruh export upload SAP ZF0002 (`.xlsx` dan `.txt`) kini diisi sama dengan `Posting Date` (format `DD.MM.YYYY`), menggantikan nilai `null` sebelumnya.
- **Modul/file:** `frontend/src/pages/invoice/VehicleLogBook/ExportZF0002.tsx`, `frontend/src/pages/invoice/StnkJournal/exportStnkZf0002.ts`, `frontend/src/pages/invoice/DebetNota/exportDebetNotaZf0002.ts`, serta artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency; kontrak baris output export ZF0002 pada ketiga modul diperbarui.
- **Status/verifikasi:** ESLint pada ketiga file sumber lolos tanpa error/warning dan production build frontend (`vite build`) berhasil.

## 2026-10-30 — Master GL account untuk generator jurnal biaya

- **Ringkasan:** menambahkan migration tabel `gl_accounts` dan seeder berisi 791 akun dari `backend/gl_accounts.sql`; `DatabaseSeeder` kini menjalankan seeder tersebut.
- **Modul/file:** schema dan seeder database backend, termasuk sumber data JSON yang ikut terdistribusi dengan repository.
- **Dampak API/database/dependency:** menambah tabel referensi `gl_accounts`; belum mengubah API atau dependency. Nilai `gl_acc` tidak unik sehingga entri duplikat dari sumber tetap dipertahankan.
- **Status/verifikasi:** pemeriksaan sintaks PHP, struktur JSON, dan `git diff --check` lulus. Migrasi/seed belum dijalankan terhadap database.

## 2026-10-30 — Manajemen GL Account dan permission role

- **Ringkasan:** menambahkan CRUD/list GL Account untuk field `gl_acc`, nama/group akun, sumber group, dan catatan; memperluas editor Role agar permission dapat dibaca dan diatur.
- **Modul/file:** API backend GL Account, seeder permission role, route dan menu web, halaman/form GL Account, editor Role, serta aset build web.
- **Dampak API/database/dependency:** endpoint `/api/gl-accounts` memakai permission `view/create/edit/delete gl accounts`; tidak mengubah schema GL yang sudah dibuat migration sebelumnya. Role `admin` dan `super-admin` mendapat seluruh permission GL dari `RolePermissionSeeder`; role lain dapat dikonfigurasi pada halaman Users & Role.
- **Status/verifikasi:** route terdaftar; PHP lint dan Pint lulus; build frontend lulus; ESLint tanpa error dengan warning yang sudah ada di `UserManagement.tsx` dan file lain. `tsc --noEmit` masih gagal pada sejumlah error TypeScript lama di halaman/komponen lain; tidak ada error pada form/halaman GL setelah koreksi tipe. Perubahan permission aktif setelah `php artisan db:seed --class='Database\Seeders\RolePermissionSeeder'`.

## 2026-10-30 — Detail actor dan aktivitas pada audit/notifikasi

- **Ringkasan:** inbox menampilkan actor, action, subject, dan event; halaman Audit Activity dapat membuka metadata serta perubahan sebelum/sesudah. Notifikasi grup memuat actor terakhir, konteks aktivitas, dan jumlah baris/bagian atau aksi. Percobaan login gagal kini menandai actor sebagai belum terautentikasi tanpa menyimpan email.
- **Modul/file:** audit service dan dispatcher backend, endpoint notifikasi, halaman Audit Activity, inbox notifikasi.
- **Dampak API/database/dependency:** response `/api/notifications` menambahkan field event untuk actor/action/subject/description/waktu; schema dan dependency tetap.
- **Status/verifikasi:** build frontend dan ESLint pada halaman Audit Activity/inbox berhasil; pemeriksaan sintaks PHP dan Pint test dispatcher berhasil. Build memberi peringatan chunk JavaScript besar.

## 2026-10-30 — Pengelompokan notifikasi event berfrekuensi tinggi

- **Ringkasan:** event chunk impor PO/F53/PPh/ICAT digabung per sesi impor; perubahan status digabung per receipt; tambah/edit/hapus baris logbook digabung per header kendaraan dalam jendela lima menit. Audit event detail tetap tersimpan.
- **Modul/file:** dispatcher audit, controller impor dan receipt, serta consumer impor web SAP/receipt.
- **Dampak API/database/dependency:** request chunk menerima field opsional `notification_batch_id` UUID; schema dan dependency tidak berubah. Client lama tetap kompatibel, tetapi perlu mengirim ID sesi untuk mendapatkan pengelompokan impor.
- **Status/verifikasi:** build frontend berhasil (Vite memberi peringatan chunk besar); ESLint target selesai tanpa error dan satu warning unused parameter pada `SapPoImportPage.tsx`; pemeriksaan sintaks PHP lulus untuk semua file backend yang diubah dan Pint lulus untuk dispatcher. Pemeriksaan Pint gabungan lima controller menandai style issues; tidak dilakukan autoformat pada controller tersebut.

## 2026-10-30 — Perapihan input penerima dan notifikasi logbook

- **Ringkasan:** input penerima rule Audit Activity mempertahankan teks yang sedang diketik (termasuk koma); notifikasi logbook dikelompokkan per header kendaraan/periode selama lima menit agar baris berulang tidak membuat inbox dan push penuh.
- **Modul/file:** halaman Audit Activity frontend, dispatcher notifikasi audit, dan relasi event pada model log notifikasi.
- **Dampak API/database/dependency:** tidak ada perubahan kontrak API, schema, atau dependency; audit event per baris tetap dicatat.
- **Status/verifikasi:** build frontend berhasil; pemeriksaan sintaks PHP dan diff menunggu verifikasi akhir.

## 2026-10-28 — Audit Activity dan fondasi FCM web

- **Ringkasan:** menambahkan audit event backend untuk auth, receipt, impor, kendaraan, dan perubahan admin; Audit Activity khusus `super-admin`; inbox notifikasi; registrasi/nonaktifkan web device token; pengirim FCM HTTP v1; dan Firebase Messaging service worker web.
- **Role/permission:** nama role dan permission dinormalisasi lowercase saat disimpan dan oleh migration. Migration menggabungkan duplicate case variants beserta assignment pivot; jika nama sama dalam guard berbeda terdeteksi, migration berhenti sebelum perubahan.
- **Dampak API/database:** migration menambahkan `audit_events`, `audit_notification_rules`, `audit_notifications`, `user_devices`, dan `notification_logs`; endpoint perangkat/notifikasi dan admin audit baru berada di `/api`. Event dicatat tanpa mengubah payload API domain yang ada.
- **Keamanan/operasional:** event menyaring token, password, credential, email, serta key sensitif dari metadata/diff; token perangkat tidak diserialisasi; FCM dinonaktifkan secara default (`FIREBASE_PUSH_ENABLED=false`) dan semua rule/penerima mulai nonaktif/kosong. Tidak ada secret Firebase yang ditambahkan.
- **Client:** web push/inbox selesai di source; mobile tidak termasuk scope sesuai arahan pengguna. iOS belum dikonfigurasi untuk FCM/APNs.
- **Status/verifikasi:** frontend production build berhasil; ESLint selesai tanpa error (dengan warning yang sudah ada di file lain); tes fokus backend lulus (3 tes, 16 assertions); Pint lulus untuk seluruh file PHP terkait; route audit terdaftar; dan `migrate --pretend` berhasil. TypeScript check masih melaporkan error di sejumlah file lama yang tidak terkait. Migration hanya dipreview, belum diterapkan ke database aktual atau diuji terhadap salinan MySQL disposable. Push tetap default-off dan semua penerima/rule belum diaktifkan.
- **2026-10-29:** aset production web dibangun ulang memakai konfigurasi `VITE_FIREBASE_*` lokal. Konfigurasi frontend bersifat client-side dan ikut masuk ke bundle; file lokal `frontend/.env` tidak dimasukkan ke commit. Build berhasil; peringatan chunk besar yang sudah ada tetap muncul.
- **2026-10-29:** Vite sekarang menyediakan `firebase-messaging-config.json` dari `VITE_FIREBASE_*` saat development dan memasukkannya ke hasil production build. Ini memastikan service worker dapat menginisialisasi Firebase saat install tanpa membuat file config manual; tidak mengubah API atau database.
- **2026-10-29:** Firebase Messaging kini diinisialisasi sinkron ketika service worker dievaluasi agar handler `push` terdaftar pada waktu yang diwajibkan browser. Client menunggu registration aktif sebelum meminta FCM token.

Dokumen ini diringkas dari source dan riwayat Git sampai commit `3ac176a9` (10 September 2026), diperiksa pada 16 September 2026. Ini bukan changelog lengkap. Source code tetap menjadi sumber kebenaran utama.

# Arah Pengembangan Saat Ini

Fokus terbaru adalah perluasan modul kendaraan dengan **Jurnal STNK/KIR** dan ekspor upload SAP ZF0002. Implementasi menggabungkan master kendaraan/business area dari backend dengan draft dan konfigurasi vendor STNK/KIR yang saat ini persisten di browser. Perubahan sesudah fitur awal berfokus pada klasifikasi transaksi RO, persistensi draft, format customer/baris export, dan penamaan file export.

Arah signifikan sebelumnya adalah pematangan logbook/biaya kendaraan, kesinambungan KM dan carry-over antarbulan, ekspor SAP, penyempurnaan F53 helper, tampilan receipt, serta presisi desimal PPh vendor.

# Perubahan Utama

## 2026-10-20 — Halaman web dimuat sesuai route

- **Ringkasan:** halaman route SPA menggunakan lazy loading dengan fallback saat halaman sedang dimuat. Bundle entry build turun dari sekitar 1,98 MB (603 kB gzip) menjadi 293 kB (98 kB gzip); chunk besar Excel tetap dimuat bersama fitur yang memerlukannya.
- **Modul/file:** `frontend/src/App.tsx` dan aset `frontend/dist/assets/*`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency; kode halaman dan dependency-nya dimuat saat route terkait dibuka.
- **Status:** build frontend berhasil; Vite masih memperingatkan chunk ekspor Excel sekitar 939 kB.

## 2026-10-20 — Kredit jurnal BusArea Kendaraan memakai vendor RO

- **Ringkasan:** baris kredit jurnal BusArea Kendaraan memakai SAP vendor code dari current BusArea RO; vendor STNK/KIR terpilih tetap dipakai pada jurnal BusArea RO. Aturan lain pada builder ekspor tetap mengikuti implementasi aktif setelah `60c91464`.
- **Koreksi Assignment:** hanya item BusArea RO tanpa cost center memakai `DN`; item RO lain tetap memakai nama vendor STNK/KIR.
- **Koreksi PPh RO:** PPh dihitung dari seluruh jasa BusArea RO memakai tarif dan GL PPh pada header export, lalu hanya ditulis sebagai baris kredit GL di jurnal RO.
- **Modul/file:** `frontend/src/pages/invoice/StnkJournal/exportStnkZf0002.ts`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency; business rule akun vendor kredit Kendaraan, Assignment RO, dan basis PPh RO diperbarui.
- **Status:** perubahan aturan jurnal kendaraan/RO selesai; build frontend berhasil.

## 2026-10-06 — Carryover logbook dapat disisipkan di awal atau akhir

- **Ringkasan:** pemilihan carryover menerima rantai KM yang tersambung ke KM awal atau KM akhir bulan berjalan, sehingga baris dapat disisipkan sebelum atau ditambahkan setelah data yang sudah ada.
- **Modul/file:** `CarryoverPicker.tsx`, halaman `VehicleLogBook/index.tsx`, dan `VehicleLogbookController.php`.
- **Dampak API/database/dependency:** endpoint carryover tetap memakai payload yang sama, tetapi validasinya menerima prepend sebelum KM pertama maupun append setelah KM terakhir; tidak ada perubahan database atau dependency.
- **Status:** implementasi selesai; lint/build frontend dan pemeriksaan sintaks controller backend berhasil.

## 2026-10-01 — Kalkulator pajak publik

- **Ringkasan:** halaman kalkulator pajak statis tersedia tanpa autentikasi pada `/pajak/calc` di host frontend dan backend.
- **Modul/file:** `backend/public/pajak.html`, `backend/routes/web.php`, `frontend/public/pajak/calc/index.html`, serta artefak build `frontend/dist/pajak/calc/index.html`.
- **Dampak API/database/dependency:** tidak ada perubahan database atau dependency; endpoint backend menggunakan route web publik karena route API otomatis memiliki prefix `/api`.
- **Status:** route backend dan aset frontend telah diverifikasi; build frontend berhasil.

## 2026-09-24 — CRUD master customer

- **Ringkasan:** menambahkan halaman manajemen customer dengan pencarian, sorting, pagination, export, tambah, edit, dan soft delete, beserta API resource Laravel.
- **Modul/file:** `frontend/src/pages/invoice/CustomerManagementPage/*`, router/sidebar frontend, `CustomerController`, `CustomerRequest`, `CustomerResource`, model `Customer`, dan route API.
- **Dampak API:** menambahkan resource endpoint `/api/customers`; field payload/response utama adalah `sap_id`, `name`, dan `short_name`.
- **Dampak database/dependency:** tidak ada migration atau dependency baru; memakai tabel `customers` yang sudah dikonsumsi pencarian beban logbook.
- **Status:** implementasi selesai; verifikasi build/lint/backend dicatat pada hasil pengerjaan.

## 2026-09-23 — Preview, penggabungan, dan validasi export logbook ZF0002

- **Ringkasan:** export ZF0002 logbook dapat menggabungkan baris dalam kendaraan yang sama berdasarkan jenis pemakai, kode cost center/customer, dan keterangan. Penggabungan aktif secara default tetapi dapat dimatikan user dari modal preview sebelum download.
- **Validasi:** preview membandingkan jumlah baris, total KM, dan total Rupiah sebelum/sesudah pemrosesan untuk setiap kendaraan. Export diblokir jika total KM atau Rupiah berubah.
- **Modul/file:** `frontend/src/pages/invoice/VehicleLogBook/ExportZF0002.tsx`, `LogbookSummarySection.tsx`, dan `LogbookSummarySection.module.css`.
- **Dampak API/database:** tidak ada; endpoint tetap mengirim detail asli dan agregasi hanya terjadi di browser saat export. Print logbook tetap memakai detail asli tanpa penggabungan.
- **Status:** aktif; build frontend berhasil dan lint file terkait tidak menghasilkan error.

## 2026-09-09–2026-09-10 — Jurnal biaya STNK/KIR dan ekspor ZF0002

- **Ringkasan:** menambahkan halaman `/vehicles/stnk-journal`, UI input biaya per kendaraan, pemisahan baris kendaraan vs RO, vendor STNK/KIR lokal, draft persisten, dan export `.txt`/`.xlsx`.
- **Tujuan terverifikasi:** pesan commit `biaya stnk/kier` dan implementasi page/export menunjukkan pembuatan jurnal upload SAP untuk biaya STNK/KIR.
- **Modul/file:** `frontend/src/pages/invoice/StnkJournal/*`, `frontend/src/stores/stnkVendors.ts`, `frontend/src/stores/stnkDraft.ts`, `frontend/src/App.tsx`, `frontend/src/components/ui/Sidebar.tsx`.
- **Dampak API:** memakai endpoint company select, business area, dan lookup plat; menambahkan `GET /api/vehicles/plate-lookup` dan `PATCH /api/busa/{businessArea}/set-current`.
- **Dampak database:** migration menambah boolean `business_areas.current_bus_area` default false. Tidak ada tabel backend khusus untuk draft/vendor STNK.
- **Dependency:** frontend menambah `uuid` dan type package terkait; export menggunakan ExcelJS/FileSaver yang sudah menjadi dependency frontend.
- **Status:** aktif dan terhubung ke navigasi utama.
- **Follow-up diketahui:** tidak ada TODO eksplisit. Persistensi vendor/draft hanya di browser dan gap migration tabel kendaraan tetap perlu keputusan manusia.

## 2026-09-10 — Koreksi RO, draft, dan nama file export

- **Ringkasan:** empat commit berurutan memperbaiki customer/row RO, kemudian menyimpan draft jurnal, dan mengubah nama file menjadi pola `upload_ZF0002_<jenis>_<company>_<bulan>_<tahun>[_invoice]`.
- **Modul/file:** `StnkJournal/index.tsx`, `exportStnkZf0002.ts`, `stores/stnkDraft.ts`, serta artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan baru setelah landasan tanggal 9 September; perubahan terutama perilaku frontend/export.
- **Status:** selesai menurut commit terakhir `3ac176a9`; belum ditemukan automated test.
- **Follow-up:** validasi output terhadap spesifikasi SAP resmi **Belum terverifikasi**.

## 2026-09-01 — Presisi rate PPh vendor menjadi dua desimal

- **Ringkasan:** form vendor dan validasi backend menerima rate PPh desimal dua digit.
- **Modul/file:** `frontend/src/pages/invoice/VendorManagement/VendorFormModal.tsx`, `backend/app/Http/Requests/UpdateVendorRequest.php`, dan build web.
- **Dampak API/database:** kontrak validasi update vendor berubah; migration schema tidak berubah pada rangkaian commit ini.
- **Status:** aktif.
- **Follow-up:** kesetaraan rule pada request create vs update perlu selalu diverifikasi bila form vendor diubah.

## 2026-06-26–2026-07-01 — Logbook kendaraan, carry-over KM, dan export

- **Ringkasan:** input logbook dipindahkan/dirapikan, double-save dicegah, KM awal diselaraskan dengan bulan lalu, kesinambungan KM diperiksa, dan export per departemen disesuaikan agar assignment tertentu tidak diwajibkan.
- **Modul/file:** `VehicleLogBook/index.tsx`, `LogbookDetailForm.tsx`, `ExportZF0002.tsx`, `VehicleLogbookController.php`, serta build web.
- **Dampak API/database:** perilaku payload dan kalkulasi logbook berubah; flag `is_carry` memiliki migration tanggal 9 Juni 2026. Tidak ada migration pembuat tabel kendaraan/header/detail di repo.
- **Status:** aktif; UI saat ini memblokir kalkulasi/ekspor tertentu jika KM tidak kontinu atau data tidak balance.
- **Follow-up:** automated regression test belum ditemukan.

## 2026-07-02–2026-07-16 — Penyempurnaan F53 Helper

- **Ringkasan:** shortcut SAP F53/PO disesuaikan dan posting date default diarahkan ke tanggal hari ini.
- **Modul/file:** `F53HelperPage/index.tsx`, `utils/sapShortcuts.ts`, dan build web.
- **Dampak API/database:** tidak ada perubahan schema yang terlihat; proses tetap menggunakan endpoint data/import F53 dan membentuk output/shortcut di frontend.
- **Status:** aktif.

## 2026-07-09 — Business area code pada monitor receipt

- **Ringkasan:** halaman receipt menampilkan kode business area secara lebih eksplisit.
- **Modul/file:** `frontend/src/pages/invoice/Receipt/index.tsx` dan build web.
- **Dampak API/database:** tidak ada perubahan kontrak pada commit tersebut; field sudah berasal dari resource/relasi receipt.
- **Status:** aktif.

## Fondasi domain yang masih relevan — Receipt, SAP PO/F53/PPh, dan auth JWT

- **Ringkasan:** backend memiliki CRUD receipt/status, impor ICAT, impor SAP PO/F53/PPh, JWT cookie/bearer, OAuth web/mobile, serta role/permission.
- **Modul/file:** `backend/routes/api.php`, controller API/Auth, service impor, model/request/resource, `frontend/src/api/axios.ts`, `frontend/src/hooks/useAuth.tsx`, dan API/store mobile.
- **Dampak:** ini adalah kontrak bersama web dan mobile; perubahan harus diaudit lintas client.
- **Status:** aktif, tetapi coverage test dan CI tidak ditemukan.
- **Follow-up:** `AuthService` lama masih mengandung pemanggilan token Sanctum meskipun flow aktif JWT; jangan gunakan tanpa klarifikasi/refactor terpisah.

# Perubahan Signifikan Terakhir

## 2026-11-03 — Akses accounting untuk GL dan Debet Nota

- **Ringkasan:** `RolePermissionSeeder` kini memastikan role `accounting` tersedia dan memiliki permission baca `view gl accounts`, yang dipakai menu GL Accounts dan Jurnal Debet Nota serta endpoint baca GL. Route Audit Activity web dibatasi ke super-admin; API audit sudah berada di middleware `role:super-admin`.
- **Modul/file:** `backend/database/seeders/RolePermissionSeeder.php`, `frontend/src/App.tsx`, serta artefak `frontend/dist`.
- **Dampak API/database:** tidak ada perubahan kontrak atau schema. Seeder menambah role accounting bila belum ada dan menambahkan permission baca; role accounting tetap memperoleh akses domain sesuai group route/policy yang sudah ada. Audit Activity tetap hanya untuk super-admin.
- **Status:** implementasi selesai; perubahan permission pada database aktif memerlukan menjalankan seeder `RolePermissionSeeder`.

## 2026-11-02 — Interface CRUD Companies

- **Ringkasan:** menambahkan halaman web untuk pencarian, pengurutan, pagination, ekspor, tambah, edit, dan hapus Company, beserta validasi backend untuk operasi tulis. SAP ID dan nama wajib; NPWP, alamat, dan rekening bank opsional.
- **Modul/file:** `frontend/src/pages/invoice/CompanyManagementPage/*`, router aktif `frontend/src/App.tsx`, sidebar, `CompanyController`, `CompanyResource`, dan route API.
- **Dampak API/database:** menambahkan `POST`, `PUT`, dan `DELETE /api/companies`; field mengikuti tabel/model yang ada. Delete ditolak jika masih ada Business Area atau Invoice Receipt terkait. Tidak ada migration atau dependency baru.
- **Status/verifikasi:** implementasi selesai; build frontend dan pemeriksaan backend dicatat setelah verifikasi.

## 2026-11-02 — Prediksi akun Debet Nota berbasis kata

- **Ringkasan:** aturan kata kunci untuk GL dan Cost Center disimpan pada Zustand persist; aturan mencocokkan Description lalu mengisi akun/center yang ditemukan di master. Aturan baru juga diterapkan ke draft aktif.
- **Modul/file:** `frontend/src/stores/debetNotaDraft.ts` dan `frontend/src/pages/invoice/DebetNota/`.
- **Dampak API/database/dependency:** tidak ada perubahan API, database, atau dependency; pencarian memakai endpoint master yang sudah tersedia dan aturan tersimpan lokal pada browser.
- **Status:** aktif; GL tetap divalidasi prefix `7` dan Cost Center tetap mengikuti prefix receiver BA ditambah `3`. UI menampilkan konfirmasi pilihan di bawah setiap dropdown.

## 2026-11-02 — Periode export Debet Nota dapat diedit

- **Ringkasan:** nilai Period dari upload ditampilkan sebagai default pada textbox di sebelah tanggal export; pengguna dapat mengubahnya. Nilai textbox dipakai untuk kolom Period dan bulan pada header CTT di export XLSX/TXT.
- **Modul/file:** halaman Debet Nota, helper export ZF0002, dan artefak `frontend/dist`.
- **Dampak API/database/dependency:** tidak ada perubahan API, schema, atau dependency.
- **Status:** aktif; periode export dibatasi ke angka 1–12.

## 2026-10-30 — Draft lokal generator jurnal biaya Debet Nota

- **Ringkasan:** menambahkan satu halaman upload XLS/XLSX dan preview jurnal Debet Nota. File diparsing di browser; baris dan pilihan GL/Cost Center disimpan dalam Zustand persist local storage.
- **Modul/file:** `frontend/src/pages/invoice/DebetNota/*`, `frontend/src/stores/debetNotaDraft.ts`, router aktif `frontend/src/App.tsx`, dan sidebar.
- **Aturan master:** sender BA divalidasi dan vendor kredit diambil dari `sap_vendor_code` sender; receiver BA menentukan Company Code/nama receiver. GL biaya dibatasi ke prefix `7`; Cost Center dibatasi ke `sap_id` berawalan receiver BA ditambah `3`.
- **Riwayat GL:** maksimal 20 GL prefix `7` yang pernah dipilih disimpan lokal di Zustand dan ditampilkan di urutan pertama dropdown dengan penanda Riwayat.
- **Flow master:** data transaksi divalidasi dan disimpan ke Zustand sebelum lookup empat referensi BA/company terpilih. GL dan Cost Center baru dicari saat dropdown disentuh, dengan pencarian server dan cache opsi lokal.
- **Tahap II export:** setelah semua GL/Cost Center terisi dan tanggal dipilih, browser membentuk XLSX atau TXT ZF0002; tiap biaya menjadi baris debit dan totalnya satu baris kredit ke vendor BA pengirim. Tanggal input tidak memiliki nilai awal dan dikosongkan setelah export berhasil.
- **Format export:** header text `CTT DN {Sender BA} {nama bulan periode} {Fiscal Year}`; Reference debit memakai `{Sender CC}-{Sender Doc}` tiap baris, sedangkan Reference kredit memakai gabungan untuk Sender Doc baris pertama sebagai dokumen acuan agregat.
- **Header bulan:** export XLSX dan TXT memakai singkatan bulan tiga huruf pada text header, misalnya `JAN`, `AGS`, dan `SEP`.
- **Dampak API/database/dependency:** tidak ada endpoint atau schema baru dan tidak ada data upload yang dikirim/disimpan backend. Memakai endpoint master yang sudah ada; akses GL memerlukan permission `view gl accounts`. Tidak ada dependency baru.
- **Status:** tahap 1 preview/pemilihan akun dan tahap II export ZF0002 XLSX/TXT tersedia.

Urutan perubahan paling relevan dari Git:

| Tanggal | Commit | Ringkasan | Area |
|---|---|---|---|
| 2026-09-10 | `3ac176a9` | Nama file export STNK/KIR memasukkan jenis vendor dan metadata invoice | STNK export |
| 2026-09-10 | `7a4cf1aa` | Persistensi draft jurnal STNK | STNK UI/state |
| 2026-09-10 | `23eb069d`, `e3541e47` | Koreksi customer/baris RO | STNK UI/export |
| 2026-09-09 | `1cd4e6d4` | Fitur biaya STNK/KIR, current business area, lookup plat | Backend + frontend + schema |
| 2026-09-01 | `9555a16f`–`9ac14775` | Dukungan rate PPh dua desimal | Vendor UI/validation |
| 2026-07-24 | `dc25aca1` | Perbaikan tahun pada form stage/periode | Stage UI |
| 2026-07-16 | `03c94b51` | Default posting date F53 ke hari ini | F53 helper |
| 2026-07-09 | `3df3236f` | Menampilkan business area code pada receipt | Receipt UI |
| 2026-07-02 | `b8ecceb0` | Penyesuaian shortcut F53/PO | F53/SAP utility |
| 2026-06-29–07-01 | beberapa commit | Kontinuitas KM, carry-over, pencegahan double save, export departemen | Vehicle logbook |

## Risiko dan Konteks yang Harus Dibawa ke Perubahan Berikutnya

- **Migration tidak lengkap:** model/controller memakai `vehicles`, `vehicle_cost_headers`, `vehicle_cost_details`, dan `sap_f53_uploads`, tetapi migration pembuatnya tidak ada di repo.
- **State STNK lokal:** `stnk-vendors` dan `stnk-draft` menggunakan local storage Zustand; perubahan browser/perangkat tidak tersinkron ke server.
- **Dua router web:** `App.tsx` aktif; `src/routers/index.tsx` tampak stale dan memiliki daftar route berbeda.
- **Auth campuran berdasarkan client:** production browser memakai cookie, development web bearer storage, mobile SecureStore. Perubahan refresh/login harus diuji pada ketiganya.
- **Otorisasi UI bukan otorisasi:** sidebar tidak menyembunyikan semua menu berdasar permission; backend merupakan enforcement utama.
- **Model duplikat:** `CostCenter.php` dan `Costcenter.php` mendeklarasikan class yang sama.
- **Dokumentasi lama stale:** `INSTALLATION_COMPLETE.md` dan beberapa bagian `RECEIPT_REFACTOR_SUMMARY.md` tidak cocok dengan implementasi saat ini.
- **Build artefact dilacak:** perubahan frontend historis biasanya disertai update `frontend/dist`; pastikan workflow deployment sebelum memutuskan apakah artefak harus ikut berubah.
- **Tidak ada CI/test suite yang terdeteksi:** perubahan business rule membutuhkan verifikasi manual atau test baru yang terarah.
