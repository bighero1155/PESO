<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * CDSP (Career Development Support Program): a school/institution asks PESO to visit.
 * Own tables on purpose: it is a request -> admin approval flow, not a person pre-registering,
 * so it does not use `applicants` or the generic `events` tables.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cdsp_activities', function (Blueprint $t) {
            $t->id();
            $t->string('institution', 250);
            $t->date('event_date');
            $t->string('time_range', 60);

            // Teacher who asked (null for activities the admin recorded or that were seeded).
            $t->string('teacher_name', 150)->nullable();
            $t->string('teacher_email', 254)->nullable();
            $t->string('teacher_contact', 40)->nullable();
            $t->string('teacher_position', 100)->nullable();

            $t->json('groups');                        // participant groups the teacher asked for (labels only)
            $t->json('headcounts')->nullable();        // admin-entered [{label, female, male}]
            $t->json('topics');
            $t->json('photos')->nullable();            // Google Drive share links

            $t->string('status', 12)->default('pending');   // pending | approved | rejected | cancelled
            $t->string('status_reason', 300)->nullable();   // reject / cancel reason
            $t->string('reviewed_by', 100)->nullable();
            $t->timestamp('reviewed_at')->nullable();
            $t->timestamps();

            $t->index(['status', 'event_date']);
            $t->index('event_date');
            $t->index('teacher_email');
        });

        Schema::create('cdsp_unavailable_dates', function (Blueprint $t) {
            $t->id();
            $t->date('date');
            $t->string('period', 4)->default('full');  // full | am | pm
            $t->string('label', 200)->default('');     // reason shown to the public
            $t->timestamps();

            $t->unique(['date', 'period']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cdsp_unavailable_dates');
        Schema::dropIfExists('cdsp_activities');
    }
};