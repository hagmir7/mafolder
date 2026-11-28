<?php

namespace App\Jobs;

use App\Models\Transfer;
use App\Services\ObjectStorage;
use App\Services\Scanner;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\DB;

class ProcessTransfer implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public int $timeout = 7200;

    public function __construct(public string $transferId)
    {
        $this->timeout = config('sharing.job_timeout');
    }

    public function backoff(): array
    {
        return [30, 120, 600];
    }

    public function middleware(): array
    {
        return [(new WithoutOverlapping('objects:'.$this->transferId))->shared()->expireAfter(config('sharing.job_timeout') + 100)];
    }

    public function handle(Scanner $scanner, ObjectStorage $storage): void
    {
        $t = Transfer::with('files')->find($this->transferId);
        if (! $t || $t->state !== 'processing' || $t->expires_at->isPast()) {
            return;
        }
        foreach ($t->files as $f) {
            if ($f->state === 'ready') {
                continue;
            }
            $scanning = config('sharing.malware_scanning_enabled');
            $f->update(['state' => $scanning ? 'scanning' : 'preparing']);
            $local = $storage->local();
            $temp = $local ? $storage->disk()->path($f->object_key) : tempnam(sys_get_temp_dir(), 'prepare-');
            try {
                if (! $local) {
                    abort_if($f->verified_size > config('sharing.temp_bytes') || disk_free_space(sys_get_temp_dir()) < $f->verified_size + 104857600, 507);
                    $in = $storage->disk()->readStream($f->object_key);
                    $out = fopen($temp, 'wb');
                    try {
                        stream_copy_to_stream($in, $out);
                    } finally {
                        fclose($in);
                        fclose($out);
                    }
                }
                clearstatcache(true, $temp);
                if (filesize($temp) !== $f->verified_size) {
                    throw new \RuntimeException('Stored size changed.');
                }
                if ($scanning) {
                    try {
                        $clean = $scanner->scan($temp);
                    } catch (\Throwable $error) {
                        $f->update(['state' => 'scan_pending']);

                        throw $error;
                    }
                    if (! $clean) {
                        $f->update(['state' => 'rejected']);
                        Transfer::whereKey($t->id)->where('state', 'processing')->update(['state' => 'failed']);
                        DeleteTransfer::dispatch($t->id);

                        return;
                    }
                }
                $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($temp);
                $f->update(['mime' => $mime, 'state' => 'ready', 'malware_scanned' => $scanning]);
            } finally {
                if (! $local) {
                    @unlink($temp);
                }
            }
        }
        DB::transaction(function () use ($t) {
            $locked = Transfer::whereKey($t->id)->lockForUpdate()->first();
            if ($locked->state === 'processing' && ! $locked->files()->where('state', '!=', 'ready')->exists()) {
                $locked->update(['state' => 'ready']);
                DB::table('storage_reservations')->where('transfer_id', $t->id)->update(['state' => 'committed']);
                DB::afterCommit(fn () => $locked->files->each(fn ($f) => GeneratePreview::dispatch($f->id)));
            }
        });
    }

    public function failed(?\Throwable $e): void
    {
        Transfer::whereKey($this->transferId)->where('state', 'processing')->update(['state' => 'failed']);
        DeleteTransfer::dispatch($this->transferId);
    }
}
