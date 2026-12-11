<?php

namespace App\Jobs;

use App\Models\Transfer;
use App\Services\ArchiveNames;
use App\Services\ObjectStorage;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\DB;

class BuildArchive implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 7200;

    public function __construct(public string $transferId)
    {
        $this->timeout = config('sharing.job_timeout');
    }

    public function retryUntil(): \DateTime
    {
        return now()->addDay();
    }

    public function middleware(): array
    {
        return [(new WithoutOverlapping('objects:'.$this->transferId))->shared()->expireAfter(config('sharing.job_timeout') + 100)];
    }

    public function handle(ObjectStorage $storage): void
    {
        $t = Transfer::with('files')->find($this->transferId);
        if (! $t?->available()) {
            return;
        }
        $a = DB::table('archives')->where('transfer_id', $t->id)->first();
        if (! $a || $a->state === 'ready') {
            return;
        }
        $size = $t->files->sum('verified_size');
        $temporaryBytes = $size * ($storage->local() ? 1 : 2);
        if ($size > config('sharing.archive_bytes') || $temporaryBytes > config('sharing.temp_bytes') || disk_free_space(sys_get_temp_dir()) < $temporaryBytes + 104857600) {
            throw new \RuntimeException('Archive temporary disk budget exceeded.');
        }
        DB::table('archives')->where('id', $a->id)->update(['state' => 'generating', 'updated_at' => now()]);
        $path = tempnam(sys_get_temp_dir(), 'zip-');
        $sources = [];
        $names = new ArchiveNames;
        try {
            $zip = new \ZipArchive;
            if ($zip->open($path, \ZipArchive::OVERWRITE) !== true) {
                throw new \RuntimeException('Cannot open ZIP.');
            }
            foreach ($t->files as $f) {
                if ($storage->local()) {
                    $local = $storage->disk()->path($f->object_key);
                } else {
                    $local = tempnam(sys_get_temp_dir(), 'source-');
                    $sources[] = $local;
                    $in = $storage->disk()->readStream($f->object_key);
                    $out = fopen($local, 'wb');
                    try {
                        stream_copy_to_stream($in, $out);
                    } finally {
                        fclose($in);
                        fclose($out);
                    }
                }
                if (! is_file($local) || filesize($local) !== (int) $f->verified_size || ! $zip->addFile($local, $names->unique($f->name, $f->relative_path))) {
                    throw new \RuntimeException('Cannot add a file to the ZIP.');
                }
            }
            if (! $zip->close()) {
                throw new \RuntimeException('ZIP creation failed.');
            }
            $key = 'archives/'.$t->id.'.zip';
            $stream = fopen($path, 'rb');
            try {
                if (! $storage->disk()->put($key, $stream)) {
                    throw new \RuntimeException('Cannot save the ZIP.');
                }
            } finally {
                fclose($stream);
            }
            DB::table('archives')->where('id', $a->id)->update(['state' => 'ready', 'object_key' => $key, 'updated_at' => now()]);
        } finally {
            unset($zip);
            @unlink($path);
            foreach ($sources as $local) {
                @unlink($local);
            }
        }
    }

    public function failed(?\Throwable $e): void
    {
        DB::table('archives')->where('transfer_id', $this->transferId)->update(['state' => 'failed', 'updated_at' => now()]);
    }
}
