<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cdsp_schedules', function (Blueprint $table) {
            $table->id();
            $table->string('institution');
            $table->date('event_date');
            $table->string('time_range');
            $table->string('teacher_name');
            $table->string('teacher_email');
            $table->string('teacher_contact');
            $table->string('teacher_position')->nullable();
            $table->json('participants');
            $table->json('topics');
            $table->enum('status', ['pending_approval', 'approved', 'rejected'])
                  ->default('pending_approval');

            $table->timestamp('approved_at')->nullable();
            $table->string('rejection_reason')->nullable();

            $table->timestamps();

            $table->index('status');
            $table->index('event_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cdsp_schedules');
    }
};