<?php

namespace Tests\Feature;

use App\Jobs\BuildArchive;
use App\Models\Transfer;
use App\Services\ObjectStorage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class FolderSharingTest extends TestCase
{
    use RefreshDatabase;

    public function test_folder_paths_survive_creation_and_zip_downloads(): void
    {
        Queue::fake();
        config(['filesystems.default' => 's3']);
        Storage::fake('s3');
        $paths = ['Project/docs/report.txt', 'Project/photos/report.txt', 'Project/docs/report.txt', 'Project/\u0645\u0644\u0641/report.txt'];
        $paths[3] = json_decode('"Project/\u0645\u0644\u0641/report.txt"');
        $created = $this->postJson('/api/v1/transfers', ['files' => array_map(fn (string $path): array => ['name' => 'report.txt', 'relative_path' => $path, 'size' => 12], $paths)])
            ->assertCreated()->assertJsonPath('data.files.0.relative_path', $paths[0])->json();
        $transfer = Transfer::findOrFail($created['data']['id']);
        $transfer->update(['state' => 'ready']);
        foreach ($transfer->files as $file) {
            $file->update(['state' => 'ready', 'verified_size' => 12]);
            Storage::disk('s3')->put($file->object_key, 'hello world!');
        }
        $this->getJson('/api/v1/public/'.$transfer->token)->assertOk()->assertJsonPath('data.files.1.relative_path', $paths[1]);
        $this->postJson('/api/v1/public/'.$transfer->token.'/archive')->assertOk();
        (new BuildArchive($transfer->id))->handle(new ObjectStorage);
        $archive = DB::table('archives')->where('transfer_id', $transfer->id)->first();
        $temp = tempnam(sys_get_temp_dir(), 'folder-test');
        $zip = new \ZipArchive;
        try {
            file_put_contents($temp, Storage::disk('s3')->get($archive->object_key));
            $this->assertTrue($zip->open($temp));
            foreach ([$paths[0], $paths[1], 'Project/docs/report (2).txt', $paths[3]] as $path) {
                $this->assertSame('hello world!', $zip->getFromName($path));
            }
        } finally {
            $zip->close();
            unlink($temp);
        }
    }

    #[TestWith(['../report.txt'])]
    #[TestWith(['/Project/report.txt'])]
    #[TestWith(['Project/../report.txt'])]
    #[TestWith(['C:/Project/report.txt'])]
    #[TestWith(['Project\\report.txt'])]
    #[TestWith(['Project//report.txt'])]
    #[TestWith(['Project/other.txt'])]
    public function test_unsafe_or_mismatched_folder_paths_are_rejected(string $path): void
    {
        $this->postJson('/api/v1/transfers', ['files' => [['name' => 'report.txt', 'relative_path' => $path, 'size' => 12]]])
            ->assertUnprocessable()->assertJsonValidationErrors('files.0.relative_path');
        $this->assertDatabaseCount('transfers', 0);
    }
}
