<?php

namespace App\Services;

use App\Jobs\DeleteTransfer;
use App\Models\TransferFile;
use App\Models\UploadSession;
use Aws\S3\Exception\S3Exception;
use Illuminate\Support\Facades\DB;

class UploadService
{
    public function __construct(private ObjectStorage $storage) {}

    public function operate(TransferFile $file, string $action, array $data): array
    {
        return DB::transaction(function () use ($file, $action, $data) {
            $t = $file->transfer()->lockForUpdate()->firstOrFail();
            abort_unless($t->state === 'uploading' && $t->upload_deadline->isFuture() && $t->expires_at->isFuture(), 409, 'Upload is closed.');
            $s = $file->upload()->lockForUpdate()->firstOrFail();
            if (config('filesystems.default') === 'local') {
                return app(LocalUploads::class)->operate($file, $s, $action, $data);
            }
            $args = $this->storage->args($file->object_key);
            if ($s->state === 'complete') {
                return ['complete' => true];
            }
            if ($action === 'init') {
                if ($file->declared_size < config('sharing.multipart_threshold')) {
                    $s->update(['state' => 'uploading']);
                    $file->update(['state' => 'uploading']);

                    return ['method' => 'PUT', 'url' => $this->storage->signed('PutObject', $args), 'headers' => []];
                }
                if (! $s->multipart_id) {
                    $r = $this->storage->client()->createMultipartUpload($args + ['ContentType' => 'application/octet-stream']);
                    $s->update(['multipart_id' => $r['UploadId'], 'state' => 'uploading']);
                    $file->update(['state' => 'uploading']);
                }

                return ['uploadId' => $s->id, 'key' => $file->id];
            }
            if ($action === 'sign') {
                abort_unless($s->multipart_id, 409);
                $part = (int) ($data['partNumber'] ?? 0);
                abort_unless($part >= 1 && $part <= ceil($file->declared_size / config('sharing.chunk_bytes')), 422);

                return ['url' => $this->storage->signed('UploadPart', $args + ['UploadId' => $s->multipart_id, 'PartNumber' => $part]), 'headers' => []];
            }
            if ($action === 'parts') {
                $parts = [];
                $marker = 0;
                do {
                    $r = $this->storage->client()->listParts($args + ['UploadId' => $s->multipart_id, 'PartNumberMarker' => $marker]);
                    foreach ($r['Parts'] ?? [] as $p) {
                        $parts[] = ['PartNumber' => $p['PartNumber'], 'Size' => $p['Size'], 'ETag' => $p['ETag']];
                    }
                    $marker = $r['NextPartNumberMarker'] ?? 0;
                } while ($r['IsTruncated']);

                return $parts;
            }
            if ($action === 'abort') {
                if ($s->multipart_id) {
                    $this->storage->client()->abortMultipartUpload($args + ['UploadId' => $s->multipart_id]);
                }
                $s->update(['state' => 'aborted']);
                $t->update(['state' => 'failed']);
                DB::afterCommit(fn () => DeleteTransfer::dispatch($t->id));

                return ['aborted' => true];
            }
            abort_unless($action === 'complete', 404);
            if ($s->multipart_id) {
                // A previous CompleteMultipartUpload may have succeeded before the response was lost.
                try {
                    $meta = $this->storage->metadata($file->object_key);
                } catch (S3Exception $e) {
                    if ($e->getStatusCode() !== 404) {
                        throw $e;
                    }
                    $parts = $this->operateParts($s, $args);
                    abort_unless(count($parts) === (int) ceil($file->declared_size / config('sharing.chunk_bytes')), 422, 'Missing upload parts.');
                    $this->storage->client()->completeMultipartUpload($args + ['UploadId' => $s->multipart_id, 'MultipartUpload' => ['Parts' => $parts]]);
                }
            }
            $meta = $this->storage->metadata($file->object_key);
            abort_unless($meta['size'] === $file->declared_size, 422, 'Stored size does not match declared size.');
            $sealed = $this->storage->seal($file->object_key, $meta);
            $s->update(['state' => 'complete']);
            $file->update(['state' => 'uploaded', 'verified_size' => $meta['size'], 'object_key' => $sealed]);

            return ['complete' => true];
        }, 3);
    }

    private function operateParts(UploadSession $s, array $args): array
    {
        $r = $this->storage->client()->listParts($args + ['UploadId' => $s->multipart_id, 'MaxParts' => 1000]);

        return array_map(fn ($p) => ['PartNumber' => $p['PartNumber'], 'ETag' => $p['ETag']], $r['Parts'] ?? []);
    }
}
