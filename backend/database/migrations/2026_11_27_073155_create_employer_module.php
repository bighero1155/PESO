<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        // ── companies ────────────────────────────────────────────────────────
        Schema::create('companies', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('name', 150);
            $table->string('name_key', 150)->unique();     // lowercase letters+digits only: "A.B.C. Co" = "abcco"
            $table->string('location', 150)->nullable();
            $table->string('contact_email', 254)->nullable()->index();   // admin-entered contact: lets that employer claim it
            $table->unsignedBigInteger('owner_user_id')->nullable()->index();
            $table->boolean('self_created')->default(false);             // true = created by the employer (counts toward the cap)
            $table->timestamps();
        });

        // ── employer profiles + documents ────────────────────────────────────
        Schema::create('employer_profiles', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->unique();
            $table->string('position', 100)->default('');
            $table->string('status', 20)->default('pending')->index();   // pending | approved | rejected | disabled
            $table->text('review_note')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->unsignedBigInteger('reviewed_by')->nullable();
            $table->timestamps();
        });

        Schema::create('employer_documents', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->index();
            $table->string('drive_file_id', 100)->unique();   // one file can back only ONE account
            $table->string('name', 100);
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->string('url', 255);                       // rebuilt by us, never the pasted text
            $table->timestamps();
        });

        // ── jobs -> company (and backfill a company for every existing job) ──
        Schema::table('job_listings', function (Blueprint $table) {
            $table->foreignUlid('company_id')->nullable()->after('id')->constrained('companies')->nullOnDelete();
        });

        $byKey = [];
        $jobs  = DB::table('job_listings')->orderBy('created_at')->get(['id', 'company', 'location', 'employer_email']);

        foreach ($jobs as $j) {
            $key = preg_replace('/[^\p{L}\p{N}]+/u', '', mb_strtolower((string) $j->company)) ?? '';
            if ($key === '') {
                $key = 'company' . substr(md5((string) $j->company), 0, 8);
            }

            if (! isset($byKey[$key])) {
                $id = strtolower((string) Str::ulid());
                DB::table('companies')->insert([
                    'id'            => $id,
                    'name'          => $j->company,
                    'name_key'      => mb_substr($key, 0, 150),
                    'location'      => $j->location ?: null,
                    'contact_email' => $j->employer_email ?: null,
                    'owner_user_id' => null,
                    'self_created'  => false,
                    'created_at'    => now(),
                    'updated_at'    => now(),
                ]);
                $byKey[$key] = $id;
            }

            DB::table('job_listings')->where('id', $j->id)->update(['company_id' => $byKey[$key]]);
        }

        // ── hiring fields on applications ────────────────────────────────────
        Schema::table('applications', function (Blueprint $table) {
            $table->string('hire_status', 20)->default('New')->after('position');   // New | Interview | Hired | Not selected
            $table->string('employer_note', 300)->nullable();                        // private, never emailed
            $table->timestamp('hire_status_updated_at')->nullable();
            $table->string('hire_status_updated_by', 254)->nullable();
            $table->index('hire_status');
        });

        // ── audit log: employers write here too, so "admin" -> "actor" ───────
        Schema::table('audit_logs', function (Blueprint $table) {
            $table->renameColumn('admin', 'actor');
        });
    }

    public function down(): void
    {
        Schema::table('audit_logs', function (Blueprint $table) {
            $table->renameColumn('actor', 'admin');
        });

        Schema::table('applications', function (Blueprint $table) {
            $table->dropIndex(['hire_status']);
            $table->dropColumn(['hire_status', 'employer_note', 'hire_status_updated_at', 'hire_status_updated_by']);
        });

        Schema::table('job_listings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('company_id');
        });

        Schema::dropIfExists('employer_documents');
        Schema::dropIfExists('employer_profiles');
        Schema::dropIfExists('companies');
    }
};