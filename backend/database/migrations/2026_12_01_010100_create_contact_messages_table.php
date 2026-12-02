<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contact_messages', function (Blueprint $t) {
            $t->id();
            $t->string('name', 60);
            $t->string('email', 254);          // verified with a code before sending
            $t->string('subject', 60);
            $t->text('message');
            $t->string('status', 8)->default('new');   // new | read | replied
            $t->timestamp('read_at')->nullable();
            $t->timestamp('replied_at')->nullable();
            $t->string('handled_by', 100)->nullable();
            $t->timestamps();

            $t->index(['status', 'created_at']);
            $t->index(['email', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_messages');
    }
};