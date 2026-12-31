<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OperationalEvent;
use App\Models\Setting;
use App\Models\User;
use App\Services\OperationalCalendarReminderService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OperationalEventController extends Controller
{
    public function index(Request $request)
    {
        $validated = $request->validate([
            'year' => ['nullable', 'integer', 'min:2020', 'max:2100'],
            'month' => ['nullable', 'integer', 'min:1', 'max:12'],
            'category' => ['nullable', Rule::in(OperationalEvent::CATEGORIES)],
            'scope' => ['nullable', Rule::in(OperationalEvent::SCOPES)],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);
        $isAdmin = $this->isAdmin($userRoles);

        $query = OperationalEvent::query()
            ->with('owner:id,name')
            ->where(function ($q) use ($user, $userRoles, $isAdmin) {
                $q->where(function ($personal) use ($user) {
                    $personal->where('scope', 'personal')
                        ->where('owner_user_id', $user->id);
                })->orWhere(function ($roleQuery) use ($userRoles, $isAdmin) {
                    $roleQuery->where('scope', 'role');
                    if (! $isAdmin) {
                        $roleQuery->whereIn('target_role', $userRoles->isEmpty() ? ['__none__'] : $userRoles->all());
                    }
                });
            });

        if (! empty($validated['year'])) {
            $year = (int) $validated['year'];
            $query->where(function ($q) use ($year) {
                $q->whereYear('event_date', $year)
                    ->orWhereYear('end_date', $year);
            });
        }

        if (! empty($validated['month']) && ! empty($validated['year'])) {
            $monthStart = sprintf('%04d-%02d-01', (int) $validated['year'], (int) $validated['month']);
            $monthEnd = date('Y-m-t', strtotime($monthStart));
            $query->where(function ($q) use ($monthStart, $monthEnd) {
                $q->whereBetween('event_date', [$monthStart, $monthEnd])
                    ->orWhereBetween('end_date', [$monthStart, $monthEnd])
                    ->orWhere(function ($span) use ($monthStart, $monthEnd) {
                        $span->where('event_date', '<=', $monthStart)
                            ->where('end_date', '>=', $monthEnd);
                    });
            });
        }

        if (! empty($validated['category'])) {
            $query->where('category', $validated['category']);
        }

        if (! empty($validated['scope'])) {
            $query->where('scope', $validated['scope']);
        }

        if (! empty($validated['search'])) {
            $term = '%'.addcslashes($validated['search'], '%_\\').'%';
            $query->where(function ($q) use ($term) {
                $q->where('title', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        $events = $query
            ->orderBy('event_date')
            ->orderByRaw("CASE category WHEN 'closing' THEN 1 WHEN 'holiday' THEN 2 WHEN 'operational' THEN 3 ELSE 4 END")
            ->orderBy('title')
            ->get()
            ->map(fn (OperationalEvent $event) => $this->transform($event, $user, $userRoles, $isAdmin));

        return response()->json([
            'data' => $events,
            'meta' => [
                'can_manage_accounting' => $this->canManageRoleScope($userRoles),
                'total' => $events->count(),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'event_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:event_date'],
            'category' => ['required', Rule::in(OperationalEvent::CATEGORIES)],
            'scope' => ['nullable', Rule::in(OperationalEvent::SCOPES)],
            'target_role' => ['nullable', 'string', 'max:50'],
            'reminder_enabled' => ['nullable', 'boolean'],
            'reminder_days_before' => ['nullable', 'integer', 'min:0', 'max:30'],
            'reminder_time' => ['nullable', 'date_format:H:i'],
        ]);

        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);
        $scope = $validated['scope'] ?? 'personal';

        if ($scope === 'role' && ! $this->canManageRoleScope($userRoles)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk membuat agenda untuk semua role akunting.',
            ], 403);
        }

        $event = OperationalEvent::create([
            'title' => trim($validated['title']),
            'description' => isset($validated['description']) ? trim($validated['description']) : null,
            'event_date' => $validated['event_date'],
            'end_date' => $validated['end_date'] ?? null,
            'category' => $validated['category'],
            'scope' => $scope,
            'target_role' => $scope === 'role' ? strtolower(trim($validated['target_role'] ?? 'accounting')) : null,
            'owner_user_id' => $user->id,
            'reminder_enabled' => $validated['reminder_enabled'] ?? true,
            'reminder_days_before' => $validated['reminder_days_before'] ?? 0,
            'reminder_time' => ($validated['reminder_time'] ?? '08:00').':00',
            'is_system_default' => false,
            'source' => 'manual',
        ]);

        $event->load('owner:id,name');

        return response()->json([
            'message' => 'Agenda berhasil ditambahkan.',
            'data' => $this->transform($event, $user, $userRoles, $this->isAdmin($userRoles)),
        ], 201);
    }

    public function bulkStore(Request $request)
    {
        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);

        if (! $this->canManageRoleScope($userRoles)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk menambahkan kalender tahunan secara massal.',
            ], 403);
        }

        $validated = $request->validate([
            'source' => ['nullable', 'string', 'max:120'],
            'scope' => ['nullable', Rule::in(OperationalEvent::SCOPES)],
            'target_role' => ['nullable', 'string', 'max:50'],
            'events' => ['required', 'array', 'min:1', 'max:200'],
            'events.*.title' => ['required', 'string', 'max:200'],
            'events.*.description' => ['nullable', 'string', 'max:2000'],
            'events.*.event_date' => ['required', 'date'],
            'events.*.end_date' => ['nullable', 'date'],
            'events.*.category' => ['required', Rule::in(OperationalEvent::CATEGORIES)],
            'events.*.reminder_enabled' => ['nullable', 'boolean'],
            'events.*.reminder_days_before' => ['nullable', 'integer', 'min:0', 'max:30'],
            'events.*.reminder_time' => ['nullable', 'date_format:H:i'],
        ]);

        $scope = $validated['scope'] ?? 'role';
        $targetRole = $scope === 'role'
            ? strtolower(trim($validated['target_role'] ?? 'accounting'))
            : null;
        $source = isset($validated['source']) && trim($validated['source']) !== ''
            ? trim($validated['source'])
            : 'Kalender Tutup Buku';

        $created = 0;
        $skipped = 0;

        foreach ($validated['events'] as $row) {
            $title = trim($row['title']);
            $eventDate = $row['event_date'];
            $endDate = ! empty($row['end_date']) && $row['end_date'] >= $eventDate ? $row['end_date'] : null;

            $exists = OperationalEvent::query()
                ->where('title', $title)
                ->whereDate('event_date', $eventDate)
                ->where('scope', $scope)
                ->when($scope === 'role', fn ($q) => $q->where('target_role', $targetRole))
                ->when($scope === 'personal', fn ($q) => $q->where('owner_user_id', $user->id))
                ->exists();

            if ($exists) {
                $skipped++;

                continue;
            }

            OperationalEvent::create([
                'title' => $title,
                'description' => isset($row['description']) ? trim($row['description']) : null,
                'event_date' => $eventDate,
                'end_date' => $endDate,
                'category' => $row['category'],
                'scope' => $scope,
                'target_role' => $targetRole,
                'owner_user_id' => $user->id,
                'reminder_enabled' => $row['reminder_enabled'] ?? true,
                'reminder_days_before' => $row['reminder_days_before'] ?? ($row['category'] === 'closing' ? 3 : 1),
                'reminder_time' => ($row['reminder_time'] ?? '08:00').':00',
                'is_system_default' => false,
                'source' => $source,
            ]);
            $created++;
        }

        return response()->json([
            'message' => sprintf('Berhasil menambahkan %d agenda%s.', $created, $skipped > 0 ? " ($skipped duplikat dilewati)" : ''),
            'data' => [
                'created' => $created,
                'skipped' => $skipped,
            ],
        ], 201);
    }

    public function resetInvoiceSchedule(Request $request)
    {
        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);

        if (! $this->canManageRoleScope($userRoles)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk mereset jadwal penerimaan invoice.',
            ], 403);
        }

        $validated = $request->validate([
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date', 'after_or_equal:from_date'],
            'year' => ['nullable', 'integer', 'min:2020', 'max:2100'],
            'target_role' => ['nullable', 'string', 'max:50'],
        ]);

        $targetRole = strtolower(trim($validated['target_role'] ?? 'accounting'));

        $query = OperationalEvent::query()
            ->where('scope', 'role')
            ->where('target_role', $targetRole)
            ->where('source', 'like', 'Jadwal Penerimaan Invoice%');

        if (! empty($validated['from_date'])) {
            $query->whereDate('event_date', '>=', $validated['from_date']);
        }

        if (! empty($validated['to_date'])) {
            $query->whereDate('event_date', '<=', $validated['to_date']);
        }

        if (! empty($validated['year'])) {
            $query->whereYear('event_date', (int) $validated['year']);
        }

        $deleted = $query->delete();

        return response()->json([
            'message' => sprintf('Berhasil menghapus %d agenda jadwal invoice.', $deleted),
            'data' => [
                'deleted' => $deleted,
            ],
        ]);
    }

    public function getInvoiceConfig()
    {
        $raw = Setting::query()->where('key', 'calendar_invoice_config')->value('value');
        $config = is_string($raw) ? json_decode($raw, true) : null;

        if (! is_array($config)) {
            $config = [
                'stages' => [
                    ['id' => 'stage-1', 'targetDay' => 1],
                    ['id' => 'stage-2', 'targetDay' => 15],
                ],
                'workingDaysOfWeek' => [1, 2, 3, 4, 5],
                'receiptDaysOfWeek' => [2, 4],
                'receiptsPerPeriod' => 4,
                'skipHolidays' => true,
                'reminderEnabled' => true,
                'reminderDaysBefore' => 0,
                'reminderTime' => '08:00',
            ];
        }

        return response()->json(['data' => $config]);
    }

    public function saveInvoiceConfig(Request $request)
    {
        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);

        if (! $this->canManageRoleScope($userRoles)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk menyimpan pengaturan jadwal invoice.',
            ], 403);
        }

        $validated = $request->validate([
            'stages' => ['required', 'array', 'min:1', 'max:10'],
            'stages.*.id' => ['required', 'string', 'max:60'],
            'stages.*.targetDay' => ['required', 'integer', 'min:1', 'max:31'],
            'workingDaysOfWeek' => ['required', 'array', 'min:1', 'max:7'],
            'workingDaysOfWeek.*' => ['integer', 'min:0', 'max:6'],
            'receiptDaysOfWeek' => ['required', 'array', 'min:1', 'max:7'],
            'receiptDaysOfWeek.*' => ['integer', 'min:0', 'max:6'],
            'receiptsPerPeriod' => ['required', 'integer', 'min:1', 'max:20'],
            'skipHolidays' => ['required', 'boolean'],
            'reminderEnabled' => ['required', 'boolean'],
            'reminderDaysBefore' => ['required', 'integer', 'min:0', 'max:30'],
            'reminderTime' => ['required', 'date_format:H:i'],
            'endDate' => ['nullable', 'date'],
        ]);

        Setting::updateOrCreate(
            ['key' => 'calendar_invoice_config'],
            ['value' => json_encode($validated)]
        );

        return response()->json([
            'message' => 'Pengaturan jadwal invoice berhasil disimpan.',
            'data' => $validated,
        ]);
    }

    public function show(Request $request, OperationalEvent $event)
    {
        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);
        $isAdmin = $this->isAdmin($userRoles);

        if (! $this->canView($event, $user, $userRoles, $isAdmin)) {
            return response()->json(['message' => 'Agenda tidak ditemukan.'], 404);
        }

        $event->load('owner:id,name');

        return response()->json([
            'data' => $this->transform($event, $user, $userRoles, $isAdmin),
        ]);
    }

    public function update(Request $request, OperationalEvent $event)
    {
        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);
        $isAdmin = $this->isAdmin($userRoles);

        if (! $this->canEdit($event, $user, $userRoles, $isAdmin)) {
            return response()->json(['message' => 'Anda tidak memiliki akses untuk mengubah agenda ini.'], 403);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'event_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:event_date'],
            'category' => ['sometimes', 'required', Rule::in(OperationalEvent::CATEGORIES)],
            'scope' => ['sometimes', Rule::in(OperationalEvent::SCOPES)],
            'target_role' => ['nullable', 'string', 'max:50'],
            'reminder_enabled' => ['nullable', 'boolean'],
            'reminder_days_before' => ['nullable', 'integer', 'min:0', 'max:30'],
            'reminder_time' => ['nullable', 'date_format:H:i'],
        ]);

        $newScope = $validated['scope'] ?? $event->scope;
        if ($newScope === 'role' && ! $this->canManageRoleScope($userRoles)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk mengatur agenda ke role akunting.',
            ], 403);
        }

        $payload = [];
        foreach (['title', 'description', 'event_date', 'end_date', 'category', 'reminder_enabled', 'reminder_days_before'] as $field) {
            if (array_key_exists($field, $validated)) {
                $payload[$field] = is_string($validated[$field]) ? trim($validated[$field]) : $validated[$field];
            }
        }

        if (array_key_exists('reminder_time', $validated) && $validated['reminder_time'] !== null) {
            $payload['reminder_time'] = $validated['reminder_time'].':00';
        }

        if (array_key_exists('scope', $validated)) {
            $payload['scope'] = $newScope;
            $payload['target_role'] = $newScope === 'role'
                ? strtolower(trim($validated['target_role'] ?? $event->target_role ?? 'accounting'))
                : null;
        }

        $event->update($payload);
        $event->load('owner:id,name');

        return response()->json([
            'message' => 'Agenda berhasil diperbarui.',
            'data' => $this->transform($event, $user, $userRoles, $isAdmin),
        ]);
    }

    public function destroy(Request $request, OperationalEvent $event)
    {
        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);
        $isAdmin = $this->isAdmin($userRoles);

        if (! $this->canDelete($event, $user, $userRoles, $isAdmin)) {
            return response()->json(['message' => 'Anda tidak memiliki akses untuk menghapus agenda ini.'], 403);
        }

        $event->delete();

        return response()->json([
            'message' => 'Agenda berhasil dihapus.',
        ]);
    }

    public function remindNow(
        Request $request,
        OperationalEvent $event,
        OperationalCalendarReminderService $reminderService
    ) {
        $user = $request->user();
        $userRoles = $this->normalizedRoles($user);
        $isAdmin = $this->isAdmin($userRoles);

        if (! $this->canView($event, $user, $userRoles, $isAdmin)) {
            return response()->json(['message' => 'Agenda tidak ditemukan.'], 404);
        }

        $validated = $request->validate([
            'only_me' => ['nullable', 'boolean'],
        ]);

        $onlyMe = $validated['only_me'] ?? true;
        if (! $onlyMe && $event->scope === 'role' && ! $this->canManageRoleScope($userRoles)) {
            $onlyMe = true;
        }

        $result = $reminderService->sendReminderNow($event, $user, $onlyMe);

        return response()->json([
            'message' => $result['fcm_configured']
                ? sprintf(
                    'Pengingat dikirim ke %d penerima (FCM berhasil: %d, gagal: %d).',
                    $result['recipients'],
                    $result['push_sent'],
                    $result['push_failed']
                )
                : sprintf(
                    'Notifikasi in-app dikirim ke %d penerima. FCM belum aktif/dikonfigurasi.',
                    $result['recipients']
                ),
            'data' => $result,
        ]);
    }

    private function transform(OperationalEvent $event, User $user, $userRoles, bool $isAdmin): array
    {
        return [
            'id' => $event->id,
            'title' => $event->title,
            'description' => $event->description,
            'event_date' => $event->event_date?->format('Y-m-d'),
            'end_date' => $event->end_date?->format('Y-m-d'),
            'category' => $event->category,
            'scope' => $event->scope,
            'target_role' => $event->target_role,
            'owner_user_id' => $event->owner_user_id,
            'owner_name' => $event->owner?->name,
            'reminder_enabled' => $event->reminder_enabled,
            'reminder_days_before' => $event->reminder_days_before,
            'reminder_time' => $event->reminder_time ? substr($event->reminder_time, 0, 5) : '08:00',
            'is_system_default' => $event->is_system_default,
            'source' => $event->source,
            'can_edit' => $this->canEdit($event, $user, $userRoles, $isAdmin),
            'can_delete' => $this->canDelete($event, $user, $userRoles, $isAdmin),
            'created_at' => $event->created_at,
            'updated_at' => $event->updated_at,
        ];
    }

    private function normalizedRoles(User $user)
    {
        return $user->getRoleNames()->map(fn (string $role) => strtolower(trim($role)));
    }

    private function isAdmin($userRoles): bool
    {
        return $userRoles->contains('super-admin') || $userRoles->contains('admin');
    }

    private function canManageRoleScope($userRoles): bool
    {
        return $userRoles->contains('super-admin')
            || $userRoles->contains('admin')
            || $userRoles->contains('accounting');
    }

    private function canView(OperationalEvent $event, User $user, $userRoles, bool $isAdmin): bool
    {
        if ($event->scope === 'personal') {
            return (int) $event->owner_user_id === (int) $user->id;
        }

        return $isAdmin || $userRoles->contains(strtolower((string) $event->target_role));
    }

    private function canEdit(OperationalEvent $event, User $user, $userRoles, bool $isAdmin): bool
    {
        if ($event->scope === 'personal') {
            return (int) $event->owner_user_id === (int) $user->id;
        }

        return $this->canManageRoleScope($userRoles);
    }

    private function canDelete(OperationalEvent $event, User $user, $userRoles, bool $isAdmin): bool
    {
        if ($event->scope === 'personal') {
            return (int) $event->owner_user_id === (int) $user->id;
        }

        if ($event->is_system_default) {
            return $isAdmin;
        }

        return $isAdmin || (int) $event->owner_user_id === (int) $user->id;
    }
}
