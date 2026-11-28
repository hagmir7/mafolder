<?php

use App\Jobs\DeleteTransfer;
use App\Jobs\ReconcileStorage;
use App\Models\Transfer;
use App\Models\TransferFile;
use App\Models\User;
use App\Services\ClamAvScanner;
use App\Services\ObjectStorage;
use Aws\S3\Exception\S3Exception;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Artisan::command('sharing:cleanup', function () {
    Transfer::whereNotIn('state', ['deleted', 'revoked', 'expired', 'failed'])->where(function ($q) {
        $q->where('expires_at', '<=', now())->orWhere(fn ($q) => $q->where('state', 'uploading')->where('upload_deadline', '<=', now()));
    })->chunkById(100, function ($rows) {
        foreach ($rows as $t) {
            DB::transaction(function () use ($t) {
                $locked = Transfer::whereKey($t->id)->lockForUpdate()->first();
                if (! in_array($locked->state, ['deleted', 'revoked', 'expired', 'failed'])) {
                    $locked->update(['state' => 'expired']);
                }
            });
        }
    });
    Transfer::whereIn('state', ['deleted', 'revoked', 'expired', 'failed'])->whereHas('files', fn ($q) => $q->where('state', '!=', 'deleted'))->chunkById(100, fn ($rows) => $rows->each(fn ($t) => DeleteTransfer::dispatch($t->id)));
    DB::table('download_authorizations')->where('created_at', '<', now()->subDays(config('sharing.event_days')))->delete();
    DB::table('contact_messages')->where('created_at', '<', now()->subDays(90))->delete();
    $storage = app(ObjectStorage::class);
    if ($storage->local()) {
        foreach ($storage->disk()->directories('chunks') as $directory) {
            $file = TransferFile::with('upload')->find(basename($directory));
            if ($file?->upload?->state === 'complete') {
                $storage->disk()->deleteDirectory($directory);
            }
        }
    }
    $this->info('Cleanup queued.');
});
Artisan::command('sharing:create-admin', function () {
    $name = $this->ask('Name');
    $email = $this->ask('Email');
    $password = $this->secret('Password (at least 12 characters)');
    $data = validator(compact('name', 'email', 'password'), ['name' => 'required|max:100', 'email' => 'required|email|unique:users', 'password' => 'required|min:12'])->validate();
    $u = User::create($data);
    $u->forceFill(['is_admin' => true, 'email_verified_at' => now()])->save();
    $this->info('Admin created.');
});
Schedule::command('sharing:cleanup')->everyFiveMinutes()->withoutOverlapping();
Artisan::command('sharing:reconcile', function () {
    $prefixes = app(ObjectStorage::class)->local() ? ['sealed/', 'previews/', 'archives/', 'staging/'] : ['sealed/', 'previews/', 'archives/'];
    foreach ($prefixes as $prefix) {
        ReconcileStorage::dispatch($prefix);
    }$this->info('Orphan reconciliation queued (48-hour minimum age).');
});
Schedule::command('sharing:reconcile')->daily()->withoutOverlapping();

Artisan::command('sharing:storage-init', function () {
    $storage = app(ObjectStorage::class);
    if ($storage->local()) {
        foreach (['chunks', 'staging', 'sealed', 'previews', 'archives'] as $directory) {
            $storage->disk()->makeDirectory($directory);
        }
        $this->info('Private local storage initialized. No public storage link is needed.');

        return;
    }
    $client = $storage->client();
    $bucket = config('filesystems.disks.s3.bucket');
    try {
        $client->headBucket(['Bucket' => $bucket]);
    } catch (S3Exception $e) {
        if ($e->getStatusCode() !== 404) {
            throw $e;
        }$client->createBucket(['Bucket' => $bucket]);
    }
    $client->putBucketCors(['Bucket' => $bucket, 'CORSConfiguration' => ['CORSRules' => [[
        'AllowedOrigins' => [config('sharing.frontend')], 'AllowedMethods' => ['GET', 'HEAD', 'PUT', 'POST', 'DELETE'], 'AllowedHeaders' => ['*'], 'ExposeHeaders' => ['ETag'], 'MaxAgeSeconds' => 600,
    ]]]]);
    $client->putBucketLifecycleConfiguration(['Bucket' => $bucket, 'LifecycleConfiguration' => ['Rules' => [
        ['ID' => 'expire-staging', 'Status' => 'Enabled', 'Filter' => ['Prefix' => 'staging/'], 'Expiration' => ['Days' => 1]],
        ['ID' => 'abort-incomplete', 'Status' => 'Enabled', 'Filter' => ['Prefix' => ''], 'AbortIncompleteMultipartUpload' => ['DaysAfterInitiation' => 1]],
    ]]]);
    $this->info('Private bucket CORS and lifecycle configured. No public ACL was granted.');
});
Artisan::command('sharing:scanner-check', function () {
    $scanner = app(ClamAvScanner::class);
    $path = tempnam(sys_get_temp_dir(), 'scanner-check');
    try {
        file_put_contents($path, 'A harmless clean scan integration fixture.');
        if (! $scanner->scan($path)) {
            throw new RuntimeException('Clean fixture was rejected.');
        }
        file_put_contents($path, base64_decode('WDVPIVAlQEFQWzRcUFpYNTQoUF4pN0NDKTd9JEVJQ0FSLVNUQU5EQVJELUFOVElWSVJVUy1URVNULUZJTEUhJEgrSCo='));
        if ($scanner->scan($path)) {
            throw new RuntimeException('EICAR fixture was not rejected.');
        }
        $this->info('ClamAV clean and EICAR integration checks passed.');
    } finally {
        @unlink($path);
    }
});
