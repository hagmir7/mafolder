<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('api_keys', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->char('token_hash', 64)->unique();
            $table->string('prefix', 20);
            $table->unsignedBigInteger('limit_bytes')->default(10000000000);
            $table->unsignedBigInteger('used_bytes')->default(0);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
        });
        Schema::table('transfers', function (Blueprint $table): void {
            $table->foreignId('api_key_id')->nullable()->constrained()->nullOnDelete();
            $table->string('api_idempotency_key', 100)->nullable();
            $table->char('api_request_hash', 64)->nullable();
            $table->unique(['api_key_id', 'api_idempotency_key']);
        });
    }

    public function down(): void
    {
        Schema::table('transfers', function (Blueprint $table): void {
            $table->dropUnique(['api_key_id', 'api_idempotency_key']);
            $table->dropConstrainedForeignId('api_key_id');
            $table->dropColumn(['api_idempotency_key', 'api_request_hash']);
        });
        Schema::dropIfExists('api_keys');
    }
};
