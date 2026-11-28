<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->boolean('is_admin')->default(false);
            $t->boolean('suspended')->default(false);
            $t->boolean('notify_downloads')->default(true);
        });
        Schema::create('transfers', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignId('user_id')->nullable()->constrained();
            $t->string('token', 64)->unique();
            $t->string('management_hash', 64)->nullable();
            $t->string('title');
            $t->text('message')->nullable();
            $t->string('password')->nullable();
            $t->string('state')->default('uploading')->index();
            $t->timestamp('expires_at')->index();
            $t->unsignedInteger('download_limit')->nullable();
            $t->unsignedInteger('download_count')->default(0);
            $t->boolean('notify')->default(true);
            $t->timestamp('upload_deadline');
            $t->timestamps();
            $t->index(['user_id', 'created_at']);
        });
        Schema::create('transfer_files', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('transfer_id')->constrained()->cascadeOnDelete();
            $t->string('name');
            $t->string('object_key')->unique();
            $t->unsignedBigInteger('declared_size');
            $t->unsignedBigInteger('verified_size')->nullable();
            $t->string('mime')->nullable();
            $t->string('state')->default('pending');
            $t->string('preview_key')->nullable()->index();
            $t->timestamps();
        });
        Schema::create('upload_sessions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('transfer_file_id')->unique()->constrained()->cascadeOnDelete();
            $t->text('multipart_id')->nullable();
            $t->string('state')->default('pending');
            $t->timestamp('expires_at');
            $t->timestamps();
        });
        Schema::create('storage_reservations', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('transfer_id')->unique()->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->nullable()->constrained();
            $t->unsignedBigInteger('bytes');
            $t->string('state')->default('reserved')->index();
            $t->timestamps();
            $t->index(['user_id', 'state']);
        });
        Schema::create('download_authorizations', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('transfer_id')->constrained()->cascadeOnDelete();
            $t->string('idempotency_key', 100);
            $t->string('target', 80);
            $t->timestamp('expires_at');
            $t->timestamps();
            $t->unique(['transfer_id', 'idempotency_key']);
        });
        Schema::create('archives', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('transfer_id')->unique()->constrained()->cascadeOnDelete();
            $t->string('state')->default('queued');
            $t->string('object_key')->nullable()->index();
            $t->timestamps();
        });
        Schema::create('abuse_reports', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('transfer_id')->constrained();
            $t->text('reason');
            $t->string('email')->nullable();
            $t->string('state')->default('open')->index();
            $t->timestamps();
        });
        Schema::create('admin_audit_logs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->string('action');
            $t->string('subject');
            $t->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['admin_audit_logs', 'abuse_reports', 'archives', 'download_authorizations', 'storage_reservations', 'upload_sessions', 'transfer_files', 'transfers'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['is_admin', 'suspended', 'notify_downloads']));
    }
};
