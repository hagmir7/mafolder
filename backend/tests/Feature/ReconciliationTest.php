<?php

namespace Tests\Feature;

use App\Jobs\ReconcileStorage;
use App\Models\Transfer;
use App\Services\ObjectStorage;
use Aws\S3\S3Client;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReconciliationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['filesystems.default' => 's3']);
    }

    public function test_preserves_archive_destination_during_generation_before_key_is_saved(): void
    {
        $this->freezeTime();
        Storage::fake('s3');
        $transfer = Transfer::create(['title' => 'Generating', 'token' => bin2hex(random_bytes(24)), 'expires_at' => now()->addDay(), 'upload_deadline' => now()->addHour(), 'state' => 'ready']);
        DB::table('archives')->insert(['id' => (string) Str::uuid(), 'transfer_id' => $transfer->id, 'state' => 'generating', 'object_key' => null, 'created_at' => now(), 'updated_at' => now()]);
        $key = 'archives/'.$transfer->id.'.zip';
        Storage::disk('s3')->put($key, 'retry destination');
        $client = \Mockery::mock(S3Client::class);
        $client->shouldReceive('listObjectsV2')->once()->andReturn(['Contents' => [['Key' => $key, 'LastModified' => now()->subDays(3)]], 'IsTruncated' => false]);
        $storage = \Mockery::mock(ObjectStorage::class);
        $storage->shouldReceive('local')->andReturn(false);
        $storage->shouldReceive('client')->andReturn($client);

        (new ReconcileStorage('archives/'))->handle($storage);

        Storage::disk('s3')->assertExists($key);
    }

    public function test_inventory_preserves_referenced_and_recent_objects_and_paginates(): void
    {
        Queue::fake();
        Storage::fake('s3');
        $disk = Storage::disk('s3');
        foreach (['sealed/keep', 'sealed/old-orphan', 'sealed/recent-orphan'] as $key) {
            $disk->put($key, 'test');
        }
        $t = Transfer::create(['title' => 'Keep', 'token' => bin2hex(random_bytes(24)), 'expires_at' => now()->addDay(), 'upload_deadline' => now()->addHour(), 'state' => 'ready']);
        $t->files()->create(['name' => 'keep.txt', 'object_key' => 'sealed/keep', 'declared_size' => 4, 'verified_size' => 4, 'state' => 'ready']);
        $client = \Mockery::mock(S3Client::class);
        $client->shouldReceive('listObjectsV2')->once()->andReturn(['Contents' => [
            ['Key' => 'sealed/keep', 'LastModified' => now()->subDays(3)], ['Key' => 'sealed/old-orphan', 'LastModified' => now()->subDays(3)], ['Key' => 'sealed/recent-orphan', 'LastModified' => now()->subHour()],
        ], 'IsTruncated' => true, 'NextContinuationToken' => 'next-page']);
        $storage = \Mockery::mock(ObjectStorage::class);
        $storage->shouldReceive('local')->andReturn(false);
        $storage->shouldReceive('client')->andReturn($client);
        $storage->shouldReceive('disk')->andReturn($disk);
        (new ReconcileStorage('sealed/'))->handle($storage);
        $disk->assertExists('sealed/keep');
        $disk->assertExists('sealed/recent-orphan');
        $disk->assertMissing('sealed/old-orphan');
        Queue::assertPushed(ReconcileStorage::class, fn ($job) => $job->cursor === 'next-page');
    }
}
