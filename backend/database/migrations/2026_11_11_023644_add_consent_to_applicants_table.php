<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('applicants', 'consent_given_at')) {
            Schema::table('applicants', function (Blueprint $table) {
                $table->timestamp('consent_given_at')->nullable()->after('resume_link');
            });
        }
    }

    public function down(): void
    {
        Schema::table('applicants', function (Blueprint $table) {
            $table->dropColumn('consent_given_at');
        });
    }
};