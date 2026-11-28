<?php

namespace App\Services;

use App\Jobs\NotifyDownload;
use App\Models\Transfer;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DownloadService
{
    public function __construct(private ObjectStorage $storage) {}

    public function issue(Transfer $transfer, string $target, string $key, ?\Closure $authorize = null): array
    {
        return DB::transaction(function () use ($transfer, $target, $key, $authorize) {
            $t = Transfer::whereKey($transfer->id)->lockForUpdate()->firstOrFail();
            abort_unless($t->available(), 410, 'Transfer unavailable.');
            if ($authorize) {
                $authorize($t);
            }
            if ($target === 'archive') {
                $archive = DB::table('archives')->where('transfer_id', $t->id)->where('state', 'ready')->first();
                abort_unless($archive, 409, 'Archive is not ready.');
                $object = $archive->object_key;
                $name = $t->title.'.zip';
            } else {
                $file = $t->files()->whereKey($target)->where('state', 'ready')->firstOrFail();
                $object = $file->object_key;
                $name = $file->name;
            }
            $prior = DB::table('download_authorizations')->where('transfer_id', $t->id)->where('idempotency_key', $key)->first();
            if ($prior) {
                abort_unless($prior->target === $target, 409, 'Idempotency key already used for another target.');
                abort_if(now()->gte($prior->expires_at), 409, 'Authorization expired. Use a new idempotency key.');
                $url = $this->storage->download($object, $name);

                return ['url' => $url, 'expires_at' => $prior->expires_at, 'replayed' => true];
            }
            abort_if($t->download_limit && $t->download_count >= $t->download_limit, 410, 'Download limit reached.');
            // Sign before committing the counter: storage failures do not consume a count.
            $url = $this->storage->download($object, $name);
            $expires = now()->addSeconds(config('sharing.url_seconds'));
            DB::table('download_authorizations')->insert(['id' => Str::uuid(), 'transfer_id' => $t->id, 'target' => $target, 'idempotency_key' => $key, 'expires_at' => $expires, 'created_at' => now(), 'updated_at' => now()]);
            $t->increment('download_count');
            if ($t->user_id && $t->notify) {
                DB::afterCommit(fn () => NotifyDownload::dispatch($t->id));
            }

            return ['url' => $url, 'expires_at' => $expires];
        }, 3);
    }
}
