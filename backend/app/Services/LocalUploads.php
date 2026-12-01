<?php

namespace App\Services;

use App\Jobs\DeleteTransfer;
use App\Models\TransferFile;
use App\Models\UploadSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class LocalUploads
{
    public function __construct(private ObjectStorage $storage) {}

    public function partCount(TransferFile $file): int
    {
        return $file->declared_size < config('sharing.multipart_threshold') ? 1 : (int) ceil($file->declared_size / config('sharing.chunk_bytes'));
    }

    private function partSize(TransferFile $file, int $part): int
    {
        abort_unless($part >= 1 && $part <= $this->partCount($file), 422, 'Invalid upload part.');

        return $this->partCount($file) === 1 ? $file->declared_size : min(config('sharing.chunk_bytes'), $file->declared_size - ($part - 1) * config('sharing.chunk_bytes'));
    }

    private function partKey(TransferFile $file, int $part): string
    {
        return 'chunks/'.$file->id.'/'.$part;
    }

    public function operate(TransferFile $file, UploadSession $session, string $action, array $data): array
    {
        if ($session->state === 'complete') {
            return ['complete' => true];
        }
        if ($action === 'init') {
            $session->update(['state' => 'uploading', 'multipart_id' => $file->declared_size < config('sharing.multipart_threshold') ? null : 'local:'.$session->id]);
            $file->update(['state' => 'uploading']);
            if ($file->declared_size < config('sharing.multipart_threshold')) {
                return ['method' => 'PUT', 'url' => $this->partUrl($file, 1), 'headers' => []];
            }

            return ['uploadId' => $session->id, 'key' => $file->id];
        }
        abort_unless($session->state === 'uploading', 409, 'Upload has not started.');
        if ($action === 'sign') {
            $part = (int) ($data['partNumber'] ?? 0);
            $this->partSize($file, $part);

            return ['url' => $this->partUrl($file, $part), 'headers' => []];
        }
        if ($action === 'parts') {
            $parts = [];
            foreach ($this->storage->disk()->files('chunks/'.$file->id) as $key) {
                $number = basename($key);
                if (ctype_digit($number)) {
                    $parts[] = ['PartNumber' => (int) $number, 'Size' => $this->storage->disk()->size($key), 'ETag' => '"'.hash_file('md5', $this->storage->disk()->path($key)).'"'];
                }
            }
            usort($parts, fn ($a, $b) => $a['PartNumber'] <=> $b['PartNumber']);

            return $parts;
        }
        if ($action === 'abort') {
            $session->update(['state' => 'aborted']);
            $file->transfer->update(['state' => 'failed']);
            DB::afterCommit(fn () => DeleteTransfer::dispatch($file->transfer_id));

            return ['aborted' => true];
        }
        abort_unless($action === 'complete', 404);
        $disk = $this->storage->disk();
        for ($part = 1; $part <= $this->partCount($file); $part++) {
            $key = $this->partKey($file, $part);
            abort_unless($disk->exists($key) && $disk->size($key) === $this->partSize($file, $part), 422, 'Missing or invalid upload parts.');
        }
        $disk->makeDirectory('staging');
        abort_if(disk_free_space(dirname($disk->path($file->object_key))) < $file->declared_size + 104857600, 507, 'Insufficient storage space.');
        $output = fopen($disk->path($file->object_key), 'wb');
        if (! $output) {
            throw new \RuntimeException('Cannot assemble upload.');
        }
        try {
            for ($part = 1; $part <= $this->partCount($file); $part++) {
                $input = $disk->readStream($this->partKey($file, $part));
                try {
                    if (stream_copy_to_stream($input, $output) !== $this->partSize($file, $part)) {
                        throw new \RuntimeException('Upload part changed during assembly.');
                    }
                } finally {
                    fclose($input);
                }
            }
        } finally {
            fclose($output);
        }
        $metadata = ['size' => $disk->size($file->object_key)];
        abort_unless($metadata['size'] === $file->declared_size, 422, 'Stored size does not match declared size.');
        $sealed = $this->storage->seal($file->object_key, $metadata);
        $session->update(['state' => 'complete']);
        $file->update(['state' => 'uploaded', 'verified_size' => $metadata['size'], 'object_key' => $sealed]);
        DB::afterCommit(fn () => $disk->deleteDirectory('chunks/'.$file->id));

        return ['complete' => true];
    }

    private function partUrl(TransferFile $file, int $part): string
    {
        return $this->storage->temporaryLocalUrl('local.upload', ['file' => $file->id, 'part' => $part]);
    }

    public function receive(Request $request, TransferFile $file, int $part): string
    {
        $expected = DB::transaction(function () use ($file, $part) {
            $this->assertUploadOpen($file);

            return $this->partSize($file, $part);
        }, 3);
        if ($request->headers->has('Content-Length')) {
            abort_unless((int) $request->header('Content-Length') === $expected, 422, 'Upload part size does not match.');
        }
        $disk = $this->storage->disk();
        $directory = 'chunks/'.$file->id;
        $disk->makeDirectory($directory);
        abort_if(disk_free_space($disk->path($directory)) < $expected + 104857600, 507, 'Insufficient storage space.');
        $temporary = $directory.'/'.Str::uuid().'.tmp';
        $input = $request->getContent(true);
        $output = fopen($disk->path($temporary), 'wb');
        if (! $output) {
            throw new \RuntimeException('Cannot write upload part.');
        }
        try {
            try {
                $size = stream_copy_to_stream($input, $output, $expected + 1);
            } finally {
                fclose($input);
                fclose($output);
            }
            abort_unless($size === $expected, 422, 'Upload part size does not match.');
            $etag = '"'.hash_file('md5', $disk->path($temporary)).'"';
            DB::transaction(function () use ($file, $disk, $temporary, $part) {
                $this->assertUploadOpen($file);
                $disk->move($temporary, $this->partKey($file, $part));
            }, 3);

            return $etag;
        } finally {
            if ($disk->exists($temporary)) {
                $disk->delete($temporary);
            }
        }
    }

    private function assertUploadOpen(TransferFile $file): void
    {
        $transfer = $file->transfer()->lockForUpdate()->firstOrFail();
        $session = $file->upload()->lockForUpdate()->firstOrFail();
        abort_unless($transfer->state === 'uploading' && $transfer->expires_at->isFuture() && $transfer->upload_deadline->isFuture() && $session->state === 'uploading', 409, 'Upload is closed.');
    }
}
