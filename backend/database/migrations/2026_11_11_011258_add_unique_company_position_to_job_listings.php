<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Database-level guard so two admins can't create the same position twice at the
// same moment. MySQL's default collation is case-insensitive, so this also blocks
// "Cashier" vs "cashier". If it fails, you already have duplicate test rows:
// delete or rename them and run it again.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('job_listings', function (Blueprint $table) {
            $table->unique(['company', 'position'], 'job_listings_company_position_unique');
        });
    }

    public function down(): void
    {
        Schema::table('job_listings', function (Blueprint $table) {
            $table->dropUnique('job_listings_company_position_unique');
        });
    }
};