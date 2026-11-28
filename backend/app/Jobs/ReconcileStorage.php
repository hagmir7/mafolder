<?php

namespace App\Jobs;

use App\Services\ObjectStorage;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ReconcileStorage implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public int $timeout = 300;

    public function __construct(public string $prefix, public ?string $cursor = null) {}

    public function handle(ObjectStorage $storage): void
    {
        if (! in_array($this->prefix, ['sealed/', 'previews/', 'archives/']) && ! ($storage->local() && $this->prefix === 'staging/')) {
            throw new \LogicException('Invalid reconciliation namespace.');
        }
        if ($storage->local()) {
            $keys = $storage->disk()->files($this->prefix);
            sort($keys, SORT_STRING);
            $keys = array_values(array_filter($keys, fn ($key) => $this->cursor === null || strcmp($key, $this->cursor) > 0));
            $batch = array_slice($keys, 0, 1000);
            $page = ['Contents' => array_map(fn ($key) => ['Key' => $key, 'LastModified' => Carbon::createFromTimestamp($storage->disk()->lastModified($key))], $batch), 'IsTruncated' => count($keys) > 1000, 'NextContinuationToken' => end($batch) ?: null];
        } else {
            $args = ['Bucket' => config('filesystems.disks.s3.bucket'), 'Prefix' => $this->prefix, 'MaxKeys' => 1000];
            if ($this->cursor) {
                $args['ContinuationToken'] = $this->cursor;
            }
            $page = $storage->client()->listObjectsV2($args);
        }
        $candidates = [];
        foreach ($page['Contents'] ?? [] as $object) {
            if (Carbon::parse($object['LastModified'])->lt(now()->subDays(2))) {
                $candidates[] = $object['Key'];
            }
        }
        if ($candidates) {
            $referenced = DB::table('transfer_files')->whereIn('object_key', $candidates)->pluck('object_key')->merge(DB::table('transfer_files')->whereIn('preview_key', $candidates)->pluck('preview_key'))->merge(DB::table('archives')->whereIn('object_key', $candidates)->pluck('object_key'))->all();
            // Protect deterministic destinations while a retry is writing before its SQL update.
            if ($this->prefix === 'archives/') {
                $ids = array_map(fn ($key) => pathinfo($key, PATHINFO_FILENAME), $candidates);
                $referenced = array_merge($referenced, DB::table('archives')->whereIn('transfer_id', $ids)->pluck('transfer_id')->map(fn ($id) => 'archives/'.$id.'.zip')->all());
            }
            if ($this->prefix === 'previews/') {
                $ids = array_map(fn ($key) => pathinfo($key, PATHINFO_FILENAME), $candidates);
                $referenced = array_merge($referenced, DB::table('transfer_files')->whereIn('id', $ids)->pluck('id')->map(fn ($id) => 'previews/'.$id.'.png')->all());
            }
            $orphaned = array_values(array_diff($candidates, $referenced));
            if ($orphaned) {
                $storage->disk()->delete($orphaned);
            }
        }
        if ($page['IsTruncated'] ?? false) {
            self::dispatch($this->prefix, $page['NextContinuationToken']);
        }
    }
}
