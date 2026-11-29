<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Generic events: one set of tables for Job Fairs, LRA and SRA (column `kind`).
 * People are NOT stored here: a registration points at the shared `applicants` row.
 * Also relaxes `applicants` so fair-only registrants (no resume) can be saved.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('events', function (Blueprint $t) {
            $t->ulid('id')->primary();
            $t->string('kind', 10);                       // fair | lra | sra
            $t->string('name', 200);
            $t->string('image_link', 500)->nullable();    // Google Drive link
            $t->date('event_date');
            $t->string('event_time', 60)->default('');
            $t->string('venue', 250)->default('');
            $t->date('deadline')->nullable();             // last day to register (Philippine time)
            $t->boolean('is_active')->default(false);
            $t->timestamps();

            $t->index(['kind', 'is_active', 'event_date']);
        });

        Schema::create('event_positions', function (Blueprint $t) {
            $t->id();
            $t->foreignUlid('event_id')->constrained('events')->cascadeOnDelete();
            $t->foreignUlid('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $t->string('company', 150);
            $t->string('position', 150);
            $t->string('position_key', 310);              // lower(company)||lower(position)
            $t->string('employer_email', 254)->nullable();
            $t->unsignedTinyInteger('min_education_rank')->default(0);
            $t->json('required_skills')->nullable();
            $t->text('description')->nullable();
            $t->timestamps();

            $t->unique(['event_id', 'position_key']);
        });

        Schema::create('event_registrations', function (Blueprint $t) {
            $t->id();
            $t->foreignUlid('event_id')->constrained('events')->cascadeOnDelete();
            $t->foreignId('applicant_id')->constrained('applicants')->cascadeOnDelete();
            $t->timestamps();

            $t->unique(['event_id', 'applicant_id']);    // one registration per person per event
            $t->index('applicant_id');
        });

        Schema::create('event_registration_positions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('event_registration_id')->constrained('event_registrations')->cascadeOnDelete();
            $t->foreignId('event_position_id')->nullable()->constrained('event_positions')->nullOnDelete();
            $t->string('company', 150);                   // snapshots survive a removed position
            $t->string('position', 150);

            $t->index('event_registration_id');
            $t->index('event_position_id');
        });

        // Job Fair registrants share `applicants` but have no resume, and the fair form
        // allows longer occupation / location / contact text than the Jobs form.
        Schema::table('applicants', function (Blueprint $t) {
            $t->string('resume_link', 500)->nullable()->change();
            $t->string('preferred_occupation', 300)->change();
            $t->string('preferred_work_location', 200)->change();
            $t->string('contact', 30)->change();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_registration_positions');
        Schema::dropIfExists('event_registrations');
        Schema::dropIfExists('event_positions');
        Schema::dropIfExists('events');
        // The `applicants` column changes are not reversed: shrinking them could cut real data.
    }
};