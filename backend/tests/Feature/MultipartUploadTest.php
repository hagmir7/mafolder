<?php

namespace Tests\Feature;

use App\Models\Transfer;
use App\Services\ObjectStorage;
use Aws\Command;
use Aws\S3\Exception\S3Exception;
use Aws\S3\S3Client;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MultipartUploadTest extends TestCase
{
    use RefreshDatabase;

    public function test_completes_all_uploaded_parts_and_duplicate_request_does_not_complete_again(): void
    {
        $this->freezeTime();
        config(['filesystems.default' => 's3', 'sharing.chunk_bytes' => 16 * 1024 ** 2, 'sharing.multipart_threshold' => 32 * 1024 ** 2]);
        $created = $this->postJson('/api/v1/transfers', ['title' => 'Multipart delivery', 'files' => [['name' => 'large.bin', 'size' => 50331648]]])->assertCreated()->json();
        $file = Transfer::findOrFail($created['data']['id'])->files()->firstOrFail();
        $file->upload->update(['multipart_id' => 'provider-upload', 'state' => 'uploading']);
        $client = \Mockery::mock(S3Client::class);
        $client->shouldReceive('listParts')->once()->andReturn(['Parts' => [
            ['PartNumber' => 1, 'ETag' => 'one'], ['PartNumber' => 2, 'ETag' => 'two'], ['PartNumber' => 3, 'ETag' => 'three'],
        ]]);
        $client->shouldReceive('completeMultipartUpload')->once()->andReturn([]);
        $reads = 0;
        $this->mock(ObjectStorage::class, function ($mock) use ($client, &$reads): void {
            $mock->shouldReceive('args')->andReturn([]);
            $mock->shouldReceive('client')->andReturn($client);
            $mock->shouldReceive('metadata')->twice()->andReturnUsing(function () use (&$reads): array {
                if ($reads++ === 0) {
                    throw new S3Exception('No object until completion', new Command('HeadObject'), ['response' => new Response(404)]);
                }

                return ['size' => 50331648, 'etag' => 'complete-etag'];
            });
            $mock->shouldReceive('seal')->once()->andReturn('sealed/verified-upload');
        });

        $this->withHeader('X-Management-Token', $created['management_token']);
        $path = '/api/v1/transfers/'.$file->transfer_id.'/files/'.$file->id.'/complete';
        $this->postJson($path)->assertOk()->assertJsonPath('complete', true);
        $this->postJson($path)->assertOk()->assertJsonPath('complete', true);

        $this->assertDatabaseHas('transfer_files', ['id' => $file->id, 'state' => 'uploaded', 'verified_size' => 50331648, 'object_key' => 'sealed/verified-upload']);
        $this->assertDatabaseHas('upload_sessions', ['transfer_file_id' => $file->id, 'state' => 'complete']);
    }
}
