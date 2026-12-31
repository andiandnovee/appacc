<?php

use App\Http\Controllers\Admin\RoleManagementController;
use App\Http\Controllers\Admin\UserManagementController;
use App\Http\Controllers\Api\AuditEventController;
use App\Http\Controllers\Api\AuditNotificationController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BusinessAreaController;
use App\Http\Controllers\Api\CompanyController;
use App\Http\Controllers\Api\CostCenterController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\F53ImportController;
use App\Http\Controllers\Api\GLAccountController;
use App\Http\Controllers\Api\InvoiceReceiptController;
use App\Http\Controllers\Api\OperationalEventController;
use App\Http\Controllers\Api\PgrController;
use App\Http\Controllers\Api\PphImportController;
use App\Http\Controllers\Api\SapImportController;
use App\Http\Controllers\Api\StageController;
use App\Http\Controllers\Api\UserDeviceController;
use App\Http\Controllers\Api\VehicleController;
use App\Http\Controllers\Api\VehicleCostImportController;
use App\Http\Controllers\Api\VehicleLogbookController;
use App\Http\Controllers\Api\VehicleSelectController;
use App\Http\Controllers\Api\VendorController;
use App\Http\Controllers\Auth\MobileAuthController;
use App\Http\Controllers\Auth\SocialAuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\PermissionController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\SettingController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

// ── PUBLIC ────────────────────────────────────────────────────────────────

Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/refresh', [AuthController::class, 'refresh']);

    Route::post('/exchange', [SocialAuthController::class, 'exchange']);
    Route::post('/google/mobile', [MobileAuthController::class, 'googleMobile']);

    Route::prefix('{provider}')->group(function () {
        Route::get('/redirect', [SocialAuthController::class, 'redirect']);
        Route::get('/callback', [SocialAuthController::class, 'callback']);
    });
});

// ── PROTECTED (JWT) ───────────────────────────────────────────────────────

Route::middleware('auth:api')->group(function () {

    // Auth
    Route::prefix('auth')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });

    Route::post('user/devices', [UserDeviceController::class, 'store']);
    Route::delete('user/devices', [UserDeviceController::class, 'destroy']);

    Route::prefix('notifications')->group(function () {
        Route::get('/', [AuditNotificationController::class, 'index']);
        Route::get('/unread-count', [AuditNotificationController::class, 'unreadCount']);
        Route::post('/read-all', [AuditNotificationController::class, 'markAllRead']);
        Route::post('/{id}/read', [AuditNotificationController::class, 'markRead']);
    });

    // Kalender Operasional & Agenda Pengingat
    Route::prefix('calendar')->group(function () {
        Route::get('events', [OperationalEventController::class, 'index']);
        Route::post('events', [OperationalEventController::class, 'store']);
        Route::post('events/bulk', [OperationalEventController::class, 'bulkStore']);
        Route::post('events/reset-invoice', [OperationalEventController::class, 'resetInvoiceSchedule']);
        Route::get('invoice-config', [OperationalEventController::class, 'getInvoiceConfig']);
        Route::put('invoice-config', [OperationalEventController::class, 'saveInvoiceConfig']);
        Route::get('events/{event}', [OperationalEventController::class, 'show']);
        Route::put('events/{event}', [OperationalEventController::class, 'update']);
        Route::delete('events/{event}', [OperationalEventController::class, 'destroy']);
        Route::post('events/{event}/remind-now', [OperationalEventController::class, 'remindNow']);
    });

    // Dashboard
    Route::prefix('dashboard')->group(function () {
        Route::get('/stats', [DashboardController::class, 'stats']);
        Route::get('/activity', [DashboardController::class, 'activity']);
    });

    Route::patch('user/sap-profile', [UserController::class, 'updateSapProfile']);

    // Users
    Route::prefix('users')->group(function () {
        Route::get('/', [UserController::class, 'index']);
        Route::post('/', [UserController::class, 'store'])->middleware('check-permission:create users');
        Route::get('/{id}', [UserController::class, 'show']);
        Route::put('/{id}', [UserController::class, 'update'])->middleware('check-permission:edit users');
        Route::delete('/{id}', [UserController::class, 'destroy'])->middleware('check-permission:delete users');
        Route::post('/{id}/assign-role', [UserController::class, 'assignRole'])->middleware('check-permission:edit users');
    });

    // Roles
    Route::prefix('roles')->group(function () {
        Route::get('/', [RoleController::class, 'index'])->middleware('check-permission:view roles');
        Route::post('/', [RoleController::class, 'store'])->middleware('check-permission:create roles');
        Route::put('/{id}', [RoleController::class, 'update'])->middleware('check-permission:edit roles');
        Route::delete('/{id}', [RoleController::class, 'destroy'])->middleware('check-permission:delete roles');
    });

    // Permissions
    Route::get('/permissions', [PermissionController::class, 'index']);

    // Settings
    Route::prefix('settings')->group(function () {
        Route::get('/', [SettingController::class, 'index']);
        Route::put('/', [SettingController::class, 'update'])->middleware('check-permission:edit settings');
    });

    // GL account master uses granular permissions so roles can be configured independently.
    Route::get('gl-accounts', [GLAccountController::class, 'index'])->middleware('check-permission:view gl accounts');
    Route::get('gl-accounts/{glAccount}', [GLAccountController::class, 'show'])->middleware('check-permission:view gl accounts');
    Route::post('gl-accounts', [GLAccountController::class, 'store'])->middleware('check-permission:create gl accounts');
    Route::put('gl-accounts/{glAccount}', [GLAccountController::class, 'update'])->middleware('check-permission:edit gl accounts');
    Route::delete('gl-accounts/{glAccount}', [GLAccountController::class, 'destroy'])->middleware('check-permission:delete gl accounts');

    // ── ROLE: accounting ──────────────────────────────────────────────────
    Route::middleware('role:accounting')->group(function () {

        // Vendors — search harus sebelum apiResource
        // Vendors — static routes HARUS sebelum apiResource
        Route::delete('vendors/{vendor}/force-delete', [VendorController::class, 'forceDelete']);
        Route::post('vendors/{vendor}/restore', [VendorController::class, 'restore']);
        Route::get('vendors/select-options', [VendorController::class, 'selectOptions']); // ← tambah ini
        Route::get('vendors/search', [VendorController::class, 'search']);
        Route::apiResource('vendors', VendorController::class);

        // Master data — read only

        Route::get('/companies/select-options', [CompanyController::class, 'selectOptions']);
        Route::get('companies', [CompanyController::class, 'index']);
        Route::get('companies/{company}', [CompanyController::class, 'show']);
        Route::post('companies', [CompanyController::class, 'store']);
        Route::put('companies/{company}', [CompanyController::class, 'update']);
        Route::delete('companies/{company}', [CompanyController::class, 'destroy']);
        Route::get('stages', [StageController::class, 'index']);
        Route::get('stages/{stage}', [StageController::class, 'show']);
        Route::apiResource('stages', \App\Http\Controllers\Api\StageController::class);

        Route::get('business-areas', [BusinessAreaController::class, 'index']);
        Route::get('business-areas/{businessArea}', [BusinessAreaController::class, 'show']);

        // Invoice receipts
        Route::get('receipts/search', [InvoiceReceiptController::class, 'search']);
        Route::apiResource('receipts', InvoiceReceiptController::class);
        Route::get('pgr', [PgrController::class, 'index']);
        // Business Areas

        Route::get('busa/search', [BusinessAreaController::class, 'search']);
        Route::apiResource('busa', BusinessAreaController::class)->parameters(['busa' => 'businessArea']);
        Route::patch('busa/{businessArea}/set-current', [BusinessAreaController::class, 'setCurrent']);

        Route::get('invoice-receipts/{invoiceReceipt}/statuses', [InvoiceReceiptController::class, 'statuses']);
        Route::post('invoice-receipts/{invoiceReceipt}/statuses', [InvoiceReceiptController::class, 'addStatus']);

        // routes/api.php
        Route::post('/receipts/import-icat-chunk', [InvoiceReceiptController::class, 'importIcatChunk']);

        Route::apiResource('cost-centers', CostCenterController::class);
        Route::apiResource('customers', CustomerController::class);

        // SAP PO Import
        // SAP PO Import
        Route::post('sap/import-po', [SapImportController::class, 'importPo']);
        Route::post('sap/import-po-chunk', [SapImportController::class, 'importPoChunk']);
        Route::get('sap/po-lookup', [SapImportController::class, 'poLookup']);
        Route::prefix('sap')->group(function () {
            Route::post('f53-import', [F53ImportController::class, 'importChunk']);
            Route::get('f53-data', [F53ImportController::class, 'getData']);
            Route::delete('f53-data', [F53ImportController::class, 'destroy']);
        });

        Route::prefix('vehicles')->group(function () {

            // Dropdown kendaraan — dipakai di VehicleLogbookPage filter
            Route::get('select-options', [VehicleSelectController::class, 'selectOptions']);
            // routes/api.php
            Route::get('plate-lookup', [VehicleController::class, 'plateLookup']);

            // Cost center lookup + import biaya SAP
            Route::post('cost-center-lookup', [VehicleCostImportController::class, 'lookup']);
            Route::post('cost-import', [VehicleCostImportController::class, 'import']);

            // Logbook
            Route::get('logbook', [VehicleLogbookController::class, 'index']);
            Route::post('logbook/detail', [VehicleLogbookController::class, 'storeDetail']);
            Route::put('logbook/detail/{detail}', [VehicleLogbookController::class, 'updateDetail']);
            Route::delete('logbook/detail/{detail}', [VehicleLogbookController::class, 'destroyDetail']);
            Route::get('logbook/beban-search', [VehicleLogbookController::class, 'bebanSearch']);
            Route::post('logbook/{headerId}/recalculate', [VehicleLogbookController::class, 'recalculate_endpoint']);

            Route::post('logbook/{headerId}/carryover', [VehicleLogbookController::class, 'carryover']);

            Route::get('logbook/summary', [VehicleLogbookController::class, 'summary']);

            Route::delete('logbook/bulk', [VehicleLogbookController::class, 'bulkDelete']);

            // Tambahkan ke routes/api.php, di dalam route group vehicles

            // Tambahkan ke routes/api.php, di dalam route group vehicles

            Route::get('logbook/print', [VehicleLogbookController::class, 'printData']);
            Route::get('logbook/print-all', [VehicleLogbookController::class, 'printAll']);
            Route::get('logbook/export-zf0002', [VehicleLogbookController::class, 'exportZf0002']);
            Route::get('logbook/export-skf', [VehicleLogbookController::class, 'exportSkf']);

        });
        Route::apiResource('vehicles', VehicleController::class);

        // PPh Import & Report
        Route::post('sap/import-pph-chunk', [PphImportController::class, 'importChunk']);
        Route::get('sap/import-pph-incomplete', [PphImportController::class, 'incompleteBatches']);
        Route::get('sap/pph-companies', [PphImportController::class, 'companyList']);
        Route::get('sap/pph-batches', [PphImportController::class, 'batchList']);
        Route::get('sap/pph-data', [PphImportController::class, 'getData']);
        Route::get('sap/pph-report', [PphImportController::class, 'report']);
        Route::patch('sap/vendor-gl-cost', [PphImportController::class, 'updateVendorGlCost']);
        // routes/api.php
        Route::delete('/sap/pph-data', [PphImportController::class, 'destroy']);
        Route::patch('/vendors/{vendor}/pkp', [VendorController::class, 'updatePkp']);
    });

    // ── ROLE: super-admin ─────────────────────────────────────────────────
    Route::middleware('role:super-admin')->prefix('admin')->name('admin.')->group(function () {

        Route::prefix('audit')->group(function () {
            Route::get('events', [AuditEventController::class, 'index']);
            Route::get('catalog', [AuditEventController::class, 'catalog']);
            Route::get('status', [AuditEventController::class, 'status']);
            Route::post('test-push', [AuditEventController::class, 'testPush']);
            Route::put('rules/{rule}', [AuditEventController::class, 'updateRule']);
        });

        Route::get('/users', [UserManagementController::class, 'index']);
        Route::put('/users/{user}/roles', [UserManagementController::class, 'assignRoles']);
        Route::delete('/users/{user}', [UserManagementController::class, 'destroy']);

        Route::get('/roles', [RoleManagementController::class, 'index']);
        Route::post('/roles', [RoleManagementController::class, 'store']);
        Route::put('/roles/{role}', [RoleManagementController::class, 'update']);
        Route::delete('/roles/{role}', [RoleManagementController::class, 'destroy']);
    });
});
