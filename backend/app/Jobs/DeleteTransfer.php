<?php

namespace App\Jobs;

use App\Models\Transfer;
use App\Services\ObjectStorage;
use Aws\S3\Exception\S3Exception;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\DB;

class DeleteTransfer implements ShouldQueue
{
    use Queueable;

    public int $tries = 8;

    public int $timeout = 7200;

    public function __construct(public string $transferId)
    {
        $this->timeout = config('sharing.job_timeout');
    }

    public function retryUntil(): \DateTime
    {
        return now()->addDay();
    }

    public function backoff(): array
    {
        return [30, 120, 600, 1800];
    }

    public function middleware(): array
    {
        return [(new WithoutOverlapping('objects:'.$this->transferId))->shared()->expireAfter(config('sharing.job_timeout') + 100)];
    }

    public function handle(ObjectStorage $storage): void
    {
        $t = Transfer::with('files.upload')->find($this->transferId);
        if (! $t || ! in_array($t->state, ['deleted', 'expired', 'revoked', 'failed'])) {
            return;
        }
        foreach ($t->files as $f) {
            if (! $storage->local() && $f->upload?->multipart_id && $f->upload->state !== 'complete') {
                try {
                    $storage->client()->abortMultipartUpload($storage->args($f->object_key) + ['UploadId' => $f->upload->multipart_id]);
                } catch (S3Exception $e) {
                    if ($e->getAwsErrorCode() !== 'NoSuchUpload') {
                        throw $e;
                    }
                }
            }
            $storage->disk()->delete(array_filter([$f->object_key, $f->preview_key, 'previews/'.$f->id.'.png']));
            if ($storage->local()) {
                $storage->disk()->deleteDirectory('chunks/'.$f->id);
                if (str_starts_with($f->object_key, 'staging/')) {
                    $storage->disk()->delete('sealed/'.hash('sha256', $f->object_key));
                }
            }
            $f->update(['state' => 'deleted']);
            $f->upload?->update(['state' => 'aborted']);
        }
        $archive = DB::table('archives')->where('transfer_id', $t->id)->first();
        $storage->disk()->delete('archives/'.$t->id.'.zip');
        if ($archive?->object_key) {
            $storage->disk()->delete($archive->object_key);
        }
        DB::table('archives')->where('transfer_id', $t->id)->delete();
        DB::table('storage_reservations')->where('transfer_id', $t->id)->update(['state' => 'released', 'updated_at' => now()]);
    }
}
