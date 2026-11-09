<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('job_listings', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('company', 150);
            $table->string('position', 150);
            $table->string('location', 100)->default('');
            $table->string('salary_range', 100)->default('');
            $table->unsignedTinyInteger('min_age')->default(18);
            $table->unsignedTinyInteger('max_age')->default(65);
            $table->unsignedTinyInteger('min_education_rank')->default(1);
            $table->json('required_skills')->nullable();
            $table->text('description')->nullable();
            $table->string('employer_email', 254)->nullable();
            $table->boolean('is_active')->default(true);
            $table->date('expires_on')->nullable();
            $table->timestamps();

            $table->index(['is_active', 'expires_on']);
        });

        Schema::create('applicants', function (Blueprint $table) {
            $table->id();
            $table->string('email', 254)->unique();
            $table->string('first_name', 60);
            $table->string('middle_name', 60)->default('');
            $table->string('last_name', 60);
            $table->string('contact', 20);
            $table->string('address', 300);
            $table->date('birthday');
            $table->string('gender', 10);
            $table->string('civil_status', 20);
            $table->string('has_disability', 10);
            $table->string('disability_details', 300)->nullable();
            $table->string('employment_status', 15);
            $table->string('employment_type', 50)->nullable();
            $table->text('employment_type_detail')->nullable();
            $table->unsignedSmallInteger('months_looking_for_work')->nullable();
            $table->string('unemployed_reason', 60)->nullable();
            $table->text('unemployed_reason_detail')->nullable();
            $table->string('ofw_status', 5);
            $table->string('four_ps_beneficiary', 5);
            $table->string('preferred_occupation', 100);
            $table->string('preferred_work_location', 100);
            $table->json('languages');
            $table->string('other_language', 40)->nullable();
            $table->string('school', 150);
            $table->string('degree', 150);
            $table->unsignedTinyInteger('education_rank');
            $table->json('skills')->nullable();
            $table->string('resume_link', 500);
            $table->timestamps();
        });

        Schema::create('applications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('applicant_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('job_id')->constrained('job_listings')->restrictOnDelete();
            $table->string('company', 150);
            $table->string('position', 150);
            $table->string('referral_status', 20)->default('pending');
            $table->string('employer_email', 254)->nullable();
            $table->text('referral_error')->nullable();
            $table->timestamp('referred_at')->nullable();
            $table->timestamps();

            $table->unique(['applicant_id', 'job_id']);
            $table->index('referral_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('applications');
        Schema::dropIfExists('applicants');
        Schema::dropIfExists('job_listings');
    }
};