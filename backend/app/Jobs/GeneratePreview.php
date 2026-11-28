<?php

namespace App\Jobs;

use App\Models\TransferFile;
use App\Services\ObjectStorage;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;

class GeneratePreview implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 300;

    public function __construct(public string $fileId) {}

    public function retryUntil(): \DateTime
    {
        return now()->addDay();
    }

    public function middleware(): array
    {
        $id = TransferFile::find($this->fileId)?->transfer_id ?? $this->fileId;

        return [(new WithoutOverlapping('objects:'.$id))->shared()->expireAfter(max(300, config('sharing.job_timeout')) + 100)];
    }

    public function handle(ObjectStorage $storage): void
    {
        $f = TransferFile::with('transfer')->find($this->fileId);
        if (! $f || $f->state !== 'ready' || ! in_array($f->transfer->state, ['processing', 'ready'])) {
            return;
        }
        // Re-encode raster images, stripping active payloads and metadata. Other previews stay unavailable.
        if (! in_array($f->mime, ['image/jpeg', 'image/png', 'image/webp']) || $f->verified_size > 20 * 1024 ** 2) {
            return;
        }
        $bytes = $storage->disk()->get($f->object_key);
        $size = @getimagesizefromstring($bytes);
        if (! $size || $size[0] * $size[1] > 24000000) {
            return;
        }
        $image = @imagecreatefromstring($bytes);
        if (! $image) {
            return;
        }
        $width = min(1600, imagesx($image));
        $height = max(1, (int) (imagesy($image) * $width / imagesx($image)));
        $preview = imagescale($image, $width, $height);
        ob_start();
        imagepng($preview);
        $png = ob_get_clean();
        imagedestroy($image);
        imagedestroy($preview);
        $key = 'previews/'.$f->id.'.png';
        $storage->disk()->put($key, $png, ['ContentType' => 'image/png']);
        $f->update(['preview_key' => $key]);
    }
}
