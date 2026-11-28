<?php

namespace App\Services;

use Aws\S3\S3Client;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class ObjectStorage
{
    public function local(): bool
    {
        return config('filesystems.default') === 'local';
    }

    public function temporaryLocalUrl(string $route, array $parameters): string
    {
        $path = URL::temporarySignedRoute($route, now()->addSeconds(config('sharing.url_seconds')), $parameters, absolute: false);

        return rtrim(config('app.url'), '/').$path;
    }

    public function client(): S3Client
    {
        $c = config('filesystems.disks.s3');

        return new S3Client(['version' => 'latest', 'region' => $c['region'], 'endpoint' => $c['endpoint'] ?? null,
            'use_path_style_endpoint' => $c['use_path_style_endpoint'] ?? false,
            'credentials' => ['key' => $c['key'], 'secret' => $c['secret']]]);
    }

    public function args(string $key): array
    {
        return ['Bucket' => config('filesystems.disks.s3.bucket'), 'Key' => $key];
    }

    public function signed(string $operation, array $args): string
    {
        $s3 = $this->client();

        return (string) $s3->createPresignedRequest($s3->getCommand($operation, $args), '+'.config('sharing.url_seconds').' seconds')->getUri();
    }

    public function metadata(string $key): array
    {
        if ($this->local()) {
            return ['size' => $this->disk()->size($key), 'etag' => hash_file('sha256', $this->disk()->path($key))];
        }
        $r = $this->client()->headObject($this->args($key));

        return ['size' => (int) $r['ContentLength'], 'etag' => $r['ETag']];
    }

    public function seal(string $key, array $metadata): string
    {
        $sealed = 'sealed/'.hash('sha256', $key);
        if ($this->local()) {
            $this->disk()->move($key, $sealed);

            return $sealed;
        }
        $copy = [
            'CopySource' => config('filesystems.disks.s3.bucket').'/'.str_replace('%2F', '/', rawurlencode($key)),
            'CopySourceIfMatch' => $metadata['etag'],
        ];
        if ($metadata['size'] <= 5 * 1024 ** 3) {
            $this->client()->copyObject($this->args($sealed) + $copy + ['MetadataDirective' => 'REPLACE', 'ContentType' => 'application/octet-stream']);
        } else {
            $client = $this->client();
            $base = $this->args($sealed);
            $upload = $client->createMultipartUpload($base + ['ContentType' => 'application/octet-stream']);
            $parts = [];
            try {
                $chunk = 512 * 1024 ** 2;
                for ($offset = 0,$number = 1; $offset < $metadata['size']; $offset += $chunk,$number++) {
                    $part = $client->uploadPartCopy($base + $copy + ['UploadId' => $upload['UploadId'], 'PartNumber' => $number, 'CopySourceRange' => 'bytes='.$offset.'-'.min($metadata['size'] - 1, $offset + $chunk - 1)]);
                    $parts[] = ['PartNumber' => $number, 'ETag' => $part['CopyPartResult']['ETag']];
                }
                $client->completeMultipartUpload($base + ['UploadId' => $upload['UploadId'], 'MultipartUpload' => ['Parts' => $parts]]);
            } catch (\Throwable $e) {
                $client->abortMultipartUpload($base + ['UploadId' => $upload['UploadId']]);
                throw $e;
            }
        }

        // Never sign a write URL to the sealed namespace. Staging is also lifecycle-expired.
        // Keep staging until its lifecycle expires: a crash before DB commit must be retryable.
        return $sealed;
    }

    public function download(string $key, string $name, bool $inline = false, ?string $mime = null): string
    {
        if ($this->local()) {
            abort_unless($this->disk()->exists($key), 404, 'File unavailable.');

            return $this->temporaryLocalUrl('local.download', ['key' => $key, 'name' => $name, 'inline' => $inline ? 1 : 0, 'mime' => $mime ?? 'application/octet-stream']);
        }
        $fallback = preg_replace('/[^a-zA-Z0-9._-]/', '_', $name);

        return $this->signed('GetObject', $this->args($key) + [
            'ResponseContentDisposition' => ($inline ? 'inline' : 'attachment').'; filename="'.$fallback.'"; filename*=UTF-8\'\''.rawurlencode($name),
            'ResponseContentType' => $inline ? ($mime ?? 'application/octet-stream') : 'application/octet-stream',
            'ResponseCacheControl' => 'private, no-store',
        ]);
    }

    public function disk()
    {
        return Storage::disk($this->local() ? 'local' : 's3');
    }
}
