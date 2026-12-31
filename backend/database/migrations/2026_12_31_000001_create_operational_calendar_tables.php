<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('operational_events', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->text('description')->nullable();
            $table->date('event_date')->index();
            $table->date('end_date')->nullable();
            $table->string('category', 30)->default('reminder')->index(); // holiday | closing | operational | reminder
            $table->string('scope', 20)->default('personal')->index(); // role | personal
            $table->string('target_role', 50)->nullable()->index();
            $table->foreignId('owner_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('reminder_enabled')->default(true);
            $table->unsignedTinyInteger('reminder_days_before')->default(0);
            $table->time('reminder_time')->default('08:00:00');
            $table->boolean('is_system_default')->default(false);
            $table->string('source', 120)->nullable();
            $table->timestamps();

            $table->index(['event_date', 'scope']);
            $table->index(['owner_user_id', 'event_date']);
        });

        Schema::create('operational_event_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('operational_event_id')->constrained('operational_events')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->date('remind_for_date');
            $table->date('sent_date');
            $table->string('channel', 20)->default('both'); // in_app | fcm | both
            $table->timestamp('sent_at')->useCurrent();

            $table->unique(
                ['operational_event_id', 'user_id', 'remind_for_date', 'sent_date'],
                'op_event_rem_unique'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('operational_event_reminders');
        Schema::dropIfExists('operational_events');
    }
};
