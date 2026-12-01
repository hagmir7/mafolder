<?php

namespace Tests\Feature;

use App\Jobs\BuildArchive;
use App\Jobs\DeleteTransfer;
use App\Jobs\GeneratePreview;
use App\Jobs\ProcessTransfer;
use App\Jobs\ReconcileStorage;
use App\Models\Transfer;
use App\Models\TransferFile;
use App\Services\DisabledScanner;
use App\Services\LocalUploads;
use App\Services\ObjectStorage;
use App\Services\Scanner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Component\HttpFoundation\HeaderBag;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class LocalStorageTest extends TestCase
{
    use RefreshDatabase;

    private const CONTENT = 'A local file.';

    protected function setUp(): void
    {
        parent::setUp();
        config(['filesystems.default' => 'local', 'sharing.malware_scanning_enabled' => true, 'filesystems.disks.s3.region' => null, 'filesystems.disks.s3.key' => null, 'filesystems.disks.s3.secret' => null]);
        Storage::fake('local', ['throw' => true]);
        Queue::fake();
    }

    private function create(string $content = self::CONTENT, array $settings = []): array
    {
        $created = $this->postJson('/api/v1/transfers', $settings + ['files' => [['name' => 'hello.txt', 'size' => strlen($content)]]])->assertCreated()->json();
        $file = Transfer::findOrFail($created['data']['id'])->files()->firstOrFail();
        $this->withHeader('X-Management-Token', $created['management_token']);

        return [$created, $file, '/api/v1/transfers/'.$file->transfer_id.'/files/'.$file->id];
    }

    private function putPart(string $url, string $content)
    {
        return $this->call('PUT', $url, [], [], [], ['CONTENT_TYPE' => 'application/octet-stream', 'HTTP_ORIGIN' => config('sharing.frontend')], $content);
    }

    private function uploaded(array $settings = []): array
    {
        [$created, $file, $base] = $this->create(settings: $settings);
        $url = $this->postJson($base.'/init')->assertOk()->json('url');
        $this->putPart($url, self::CONTENT)->assertOk();
        $this->postJson($base.'/complete')->assertOk()->assertJsonPath('complete', true);

        return [$created, $file->fresh(), $base, $url];
    }

    private function scan(TransferFile $file, bool $clean): void
    {
        $file->transfer->update(['state' => 'processing']);
        $scanner = \Mockery::mock(Scanner::class);
        $scanner->shouldReceive('scan')->once()->andReturn($clean);
        (new ProcessTransfer($file->transfer_id))->handle($scanner, new ObjectStorage);
    }

    public function test_local_upload_works_without_s3_and_sealed_files_cannot_be_overwritten(): void
    {
        [$created, $file, $base, $url] = $this->uploaded();

        $this->assertSame(self::CONTENT, Storage::disk('local')->get($file->object_key));
        $this->assertStringStartsWith('sealed/', $file->object_key);
        $this->assertDatabaseHas('upload_sessions', ['transfer_file_id' => $file->id, 'state' => 'complete']);
        $this->postJson($base.'/complete')->assertOk()->assertJsonPath('complete', true);
        $this->putPart($url, str_repeat('x', strlen(self::CONTENT)))->assertConflict();
        $this->assertSame(self::CONTENT, Storage::disk('local')->get($file->object_key));
        $this->postJson('/api/v1/transfers/'.$file->transfer_id.'/finalize')->assertOk()->assertJsonPath('data.state', 'processing');
        Queue::assertPushed(ProcessTransfer::class, fn ($job) => $job->transferId === $created['data']['id']);
        $this->assertSame([], Storage::disk('local')->files('chunks/'.$file->id));
    }

    public function test_signed_upload_rejects_missing_changed_and_expired_signatures(): void
    {
        $this->freezeTime();
        [, $file, $base] = $this->create();
        $url = $this->postJson($base.'/init')->assertOk()->json('url');

        $this->putPart(strtok($url, '?'), self::CONTENT)->assertForbidden();
        $this->putPart(str_replace('/1?', '/2?', $url), self::CONTENT)->assertForbidden();
        $this->travel(3)->minutes();
        $this->putPart($url, self::CONTENT)->assertForbidden();
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    #[TestWith(['short'])]
    #[TestWith(['An upload that is too long'])]
    public function test_wrong_part_sizes_return_422_without_saving(string $content): void
    {
        [, $file, $base] = $this->create();
        $url = $this->postJson($base.'/init')->assertOk()->json('url');

        $this->putPart($url, $content)->assertUnprocessable();

        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->postJson($base.'/complete')->assertUnprocessable();
        $this->assertDatabaseHas('transfer_files', ['id' => $file->id, 'state' => 'uploading']);
    }

    public function test_multipart_upload_can_resume_replace_a_part_and_complete_in_order(): void
    {
        config(['sharing.multipart_threshold' => 8, 'sharing.chunk_bytes' => 8]);
        [, $file, $base] = $this->create('abcdefghijklmnopq');
        $this->postJson($base.'/init')->assertOk()->assertJsonPath('key', $file->id);
        $first = $this->postJson($base.'/sign', ['partNumber' => 1])->assertOk()->json('url');
        $last = $this->postJson($base.'/sign', ['partNumber' => 3])->assertOk()->json('url');

        $this->putPart($last, 'q')->assertOk()->assertHeader('Access-Control-Expose-Headers', 'ETag');
        $this->postJson($base.'/complete')->assertUnprocessable();
        $this->putPart($first, 'XXXXXXXX')->assertOk();
        $this->postJson($base.'/parts')->assertOk()->assertJsonPath('0.PartNumber', 1)->assertJsonPath('1.PartNumber', 3);
        $this->putPart($first, 'abcdefgh')->assertOk();
        $second = $this->postJson($base.'/sign', ['partNumber' => 2])->assertOk()->json('url');
        $this->putPart($second, 'ijklmnop')->assertOk();
        $this->postJson($base.'/sign', ['partNumber' => 4])->assertUnprocessable();
        $this->postJson($base.'/complete')->assertOk();

        $this->assertSame('abcdefghijklmnopq', Storage::disk('local')->get($file->fresh()->object_key));
    }

    public function test_unauthorized_user_cannot_initialize_or_sign_local_uploads(): void
    {
        [, $file, $base] = $this->create();
        $this->withHeader('X-Management-Token', 'incorrect');

        $this->postJson($base.'/init')->assertForbidden();
        $this->postJson($base.'/sign', ['partNumber' => 1])->assertForbidden();
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_revoking_a_transfer_closes_previously_signed_uploads(): void
    {
        [, $file, $base] = $this->create();
        $url = $this->postJson($base.'/init')->assertOk()->json('url');
        $this->deleteJson('/api/v1/transfers/'.$file->transfer_id)->assertNoContent();

        $this->putPart($url, self::CONTENT)->assertConflict();

        $this->assertSame([], Storage::disk('local')->allFiles());
        Queue::assertPushed(DeleteTransfer::class);
    }

    public function test_chunk_streaming_releases_database_locks_and_rechecks_revocation_before_saving(): void
    {
        [, $file, $base] = $this->create();
        $this->postJson($base.'/init')->assertOk();
        $transactionLevel = DB::transactionLevel();
        $request = \Mockery::mock(Request::class)->makePartial();
        $request->headers = new HeaderBag;
        $request->shouldReceive('getContent')->with(true)->once()->andReturnUsing(function () use ($file, $transactionLevel) {
            $this->assertSame($transactionLevel, DB::transactionLevel());
            $file->transfer()->update(['state' => 'revoked']);
            $stream = fopen('php://temp', 'w+b');
            fwrite($stream, self::CONTENT);
            rewind($stream);

            return $stream;
        });

        try {
            app(LocalUploads::class)->receive($request, $file, 1);
            $this->fail('A revoked upload must not publish its chunk.');
        } catch (HttpException $exception) {
            $this->assertSame(409, $exception->getStatusCode());
        }

        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_downloads_require_password_and_authorization_and_expire(): void
    {
        $this->freezeTime();
        [$created, $file] = $this->uploaded(['password' => 'recipient-password', 'download_limit' => 1]);
        $this->scan($file, true);
        $base = '/api/v1/public/'.$created['data']['token'];
        $request = ['idempotency_key' => (string) Str::uuid()];
        $this->postJson($base.'/downloads/'.$file->id, $request)->assertStatus(423);
        $this->postJson($base.'/unlock', ['password' => 'recipient-password'])->assertOk();

        $url = $this->postJson($base.'/downloads/'.$file->id, $request)->assertOk()->json('url');
        $this->get($url)->assertOk()->assertHeader('Content-Type', 'application/octet-stream')->assertDownload('hello.txt');
        $this->get(strtok($url, '?'))->assertForbidden();
        $this->get($url.'&name=changed.txt')->assertForbidden();
        $this->postJson($base.'/downloads/'.$file->id, ['idempotency_key' => (string) Str::uuid()])->assertGone();
        $this->assertSame(1, $file->transfer->fresh()->download_count);
        $this->travel(3)->minutes();
        $this->get($url)->assertForbidden();
        Queue::assertPushed(GeneratePreview::class);
    }

    public function test_small_local_zip_is_built_and_downloadable_without_a_queue_worker(): void
    {
        Queue::fake()->except([BuildArchive::class]);
        [, $file] = $this->uploaded(['download_limit' => 1]);
        $this->scan($file, true);
        $base = '/api/v1/public/'.$file->transfer->token;

        $this->postJson($base.'/archive')->assertOk()->assertJsonPath('state', 'ready');
        $this->assertSame(0, $file->transfer->fresh()->download_count);
        $this->assertDatabaseHas('archives', ['transfer_id' => $file->transfer_id, 'state' => 'ready']);
        $key = 'archives/'.$file->transfer_id.'.zip';
        $zip = new \ZipArchive;
        $this->assertTrue($zip->open(Storage::disk('local')->path($key)));
        $this->assertSame(self::CONTENT, $zip->getFromName('hello.txt'));
        $zip->close();
        $url = $this->postJson($base.'/downloads/archive', ['idempotency_key' => (string) Str::uuid()])->assertOk()->json('url');
        $this->get($url)->assertOk()->assertDownload($file->transfer->title.'.zip');
        $this->assertSame(1, $file->transfer->fresh()->download_count);
        $this->postJson($base.'/downloads/archive', ['idempotency_key' => (string) Str::uuid()])->assertGone();
        Queue::assertNotPushed(BuildArchive::class);
    }

    #[TestWith(['كيف تنظف عقلك من أخطاء التفكير وتنجح؟ - كتاب فن التفكير بوضوح - الجزء الثاني - دوباميكافين.mkv'])]
    #[TestWith(['中文 文件 日本語 한글 résumé 100% #? 🎉.zip'])]
    public function test_unicode_filenames_use_short_ascii_links_and_preserve_the_download_name(string $filename): void
    {
        $this->freezeTime();
        [, $file] = $this->uploaded(['files' => [['name' => $filename, 'size' => strlen(self::CONTENT)]]]);
        $this->scan($file, true);
        $url = $this->postJson('/api/v1/public/'.$file->transfer->token.'/downloads/'.$file->id, ['idempotency_key' => (string) Str::uuid()])->assertOk()->json('url');
        parse_str(parse_url($url, PHP_URL_QUERY), $query);

        $this->assertArrayNotHasKey('name', $query);
        $this->assertArrayNotHasKey('mime', $query);
        $this->assertLessThan(350, strlen($url));
        $this->assertMatchesRegularExpression('/^[\x20-\x7e]+$/', $url);
        $response = $this->get($url)->assertOk();
        $this->assertStringContainsString("filename*=utf-8''".rawurlencode($filename), $response->headers->get('Content-Disposition'));
        $this->get($url.'&name=changed.txt')->assertForbidden();
        $this->travel(3)->minutes();
        $this->get($url)->assertForbidden();
    }

    public function test_unicode_zip_titles_are_resolved_without_a_filename_in_the_url(): void
    {
        Queue::fake()->except([BuildArchive::class]);
        $title = 'ملفات عربية 中文 résumé';
        [, $file] = $this->uploaded(['title' => $title]);
        $this->scan($file, true);
        $base = '/api/v1/public/'.$file->transfer->token;
        $this->postJson($base.'/archive')->assertOk()->assertJsonPath('state', 'ready');

        $url = $this->postJson($base.'/downloads/archive', ['idempotency_key' => (string) Str::uuid()])->assertOk()->json('url');

        $this->assertStringNotContainsString('name=', $url);
        $response = $this->get($url)->assertOk();
        $this->assertStringContainsString("filename*=utf-8''".rawurlencode($title.'.zip'), $response->headers->get('Content-Disposition'));
    }

    public function test_existing_signed_links_with_a_filename_still_work(): void
    {
        [, $file] = $this->uploaded();
        $url = (new ObjectStorage)->temporaryLocalUrl('local.download', ['key' => $file->object_key, 'name' => 'hello.txt', 'inline' => 0, 'mime' => 'application/octet-stream']);

        $this->get($url)->assertOk()->assertDownload('hello.txt');
    }

    #[TestWith(['queued'])]
    #[TestWith(['generating'])]
    public function test_small_stalled_zip_can_recover_without_the_old_queue_worker(string $state): void
    {
        Queue::fake()->except([BuildArchive::class]);
        [, $file] = $this->uploaded();
        $this->scan($file, true);
        DB::table('archives')->insert(['id' => (string) Str::uuid(), 'transfer_id' => $file->transfer_id, 'state' => $state, 'created_at' => now()->subMinutes(10), 'updated_at' => now()->subMinutes(10)]);
        $path = '/api/v1/public/'.$file->transfer->token.'/archive';

        $this->getJson($path)->assertOk()->assertJsonPath('delayed', true);
        $this->postJson($path)->assertOk()->assertJsonPath('state', 'ready')->assertJsonPath('delayed', false);
        $this->assertSame(1, DB::table('archives')->where('transfer_id', $file->transfer_id)->count());
        Queue::assertNotPushed(BuildArchive::class);
    }

    public function test_large_local_zip_is_queued_and_reports_a_delay_without_duplicate_jobs(): void
    {
        $this->freezeTime();
        config(['sharing.archive_sync_bytes' => 1]);
        [, $file] = $this->uploaded();
        $this->scan($file, true);
        $path = '/api/v1/public/'.$file->transfer->token.'/archive';

        $this->postJson($path)->assertOk()->assertJsonPath('state', 'queued')->assertJsonPath('delayed', false);
        $this->postJson($path)->assertOk()->assertJsonPath('state', 'queued');
        Queue::assertPushed(BuildArchive::class, 1);
        $this->travel(91)->seconds();
        $this->getJson($path)->assertOk()->assertJsonPath('delayed', true);
        $this->postJson($path)->assertOk()->assertJsonPath('state', 'queued')->assertJsonPath('delayed', false);
        Queue::assertPushed(BuildArchive::class, 2);
        $this->assertSame(0, $file->transfer->fresh()->download_count);
    }

    public function test_failed_small_zip_can_be_retried_after_its_source_is_restored(): void
    {
        Queue::fake()->except([BuildArchive::class]);
        [, $file] = $this->uploaded();
        $this->scan($file, true);
        Storage::disk('local')->delete($file->object_key);
        $path = '/api/v1/public/'.$file->transfer->token.'/archive';

        $this->postJson($path)->assertStatus(503)->assertJsonPath('message', 'ZIP preparation failed. Please retry or download the files individually.');
        $this->assertDatabaseHas('archives', ['transfer_id' => $file->transfer_id, 'state' => 'failed']);
        Storage::disk('local')->assertMissing('archives/'.$file->transfer_id.'.zip');
        Storage::disk('local')->put($file->object_key, self::CONTENT);
        $this->postJson($path)->assertOk()->assertJsonPath('state', 'ready');
        $this->assertSame(0, $file->transfer->fresh()->download_count);
        Queue::assertNotPushed(BuildArchive::class);
    }

    public function test_zip_preparation_requires_the_password_and_rejects_expired_transfers(): void
    {
        [, $file] = $this->uploaded(['password' => 'recipient-password']);
        $this->scan($file, true);
        $base = '/api/v1/public/'.$file->transfer->token;

        $this->postJson($base.'/archive')->assertStatus(423);
        $this->assertDatabaseMissing('archives', ['transfer_id' => $file->transfer_id]);
        $this->postJson($base.'/unlock', ['password' => 'recipient-password'])->assertOk();
        $file->transfer->update(['expires_at' => now()->subMinute()]);
        $this->postJson($base.'/archive')->assertGone();
        Queue::assertNotPushed(BuildArchive::class);
    }

    public function test_local_zip_generation_and_deletion_use_private_storage(): void
    {
        [, $file] = $this->uploaded();
        $this->scan($file, true);
        $archiveId = (string) Str::uuid();
        DB::table('archives')->insert(['id' => $archiveId, 'transfer_id' => $file->transfer_id, 'state' => 'queued', 'created_at' => now(), 'updated_at' => now()]);

        (new BuildArchive($file->transfer_id))->handle(new ObjectStorage);

        $key = 'archives/'.$file->transfer_id.'.zip';
        $zip = new \ZipArchive;
        $this->assertTrue($zip->open(Storage::disk('local')->path($key)));
        $this->assertSame(self::CONTENT, $zip->getFromName('hello.txt'));
        $zip->close();
        $file->transfer->update(['state' => 'revoked']);
        (new DeleteTransfer($file->transfer_id))->handle(new ObjectStorage);
        Storage::disk('local')->assertMissing([$file->object_key, $key]);
        $this->assertDatabaseHas('storage_reservations', ['transfer_id' => $file->transfer_id, 'state' => 'released']);
    }

    public function test_malware_rejection_keeps_local_files_unavailable(): void
    {
        [$created, $file] = $this->uploaded();

        $this->scan($file, false);

        $this->getJson('/api/v1/public/'.$created['data']['token'])->assertGone();
        $this->assertDatabaseHas('transfer_files', ['id' => $file->id, 'state' => 'rejected']);
        Queue::assertPushed(DeleteTransfer::class);
    }

    public function test_local_reconciliation_removes_old_orphans_but_keeps_live_files(): void
    {
        $this->freezeTime();
        [, $file] = $this->uploaded();
        $disk = Storage::disk('local');
        $orphan = 'sealed/'.str_repeat('f', 64);
        $disk->put($orphan, 'orphan');
        touch($disk->path($orphan), now()->subDays(3)->timestamp);
        touch($disk->path($file->object_key), now()->subDays(3)->timestamp);

        (new ReconcileStorage('sealed/'))->handle(new ObjectStorage);

        $disk->assertMissing($orphan);
        $disk->assertExists($file->object_key);
    }

    public function test_local_storage_initialization_does_not_require_s3_configuration(): void
    {
        $this->artisan('sharing:storage-init')->assertSuccessful();

        $this->assertDirectoryExists(Storage::disk('local')->path('sealed'));
    }

    public function test_local_image_preview_is_reencoded_and_served_only_by_signed_url(): void
    {
        $image = imagecreatetruecolor(2, 2);
        ob_start();
        imagepng($image);
        $png = ob_get_clean();
        imagedestroy($image);
        [$created, $file, $base] = $this->create($png);
        $url = $this->postJson($base.'/init')->assertOk()->json('url');
        $this->putPart($url, $png)->assertOk();
        $this->postJson($base.'/complete')->assertOk();
        $this->scan($file->fresh(), true);

        (new GeneratePreview($file->id))->handle(new ObjectStorage);

        $url = $this->postJson('/api/v1/public/'.$created['data']['token'].'/previews/'.$file->id)->assertOk()->assertJsonPath('mime', 'image/png')->json('url');
        $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->get(strtok($url, '?'))->assertForbidden();
        $this->assertNotNull($file->fresh()->preview_key);
        Queue::assertPushed(GeneratePreview::class);
    }

    public function test_cleanup_removes_local_parts_after_aborted_upload(): void
    {
        [, $file, $base] = $this->create();
        $url = $this->postJson($base.'/init')->assertOk()->json('url');
        $this->putPart($url, self::CONTENT)->assertOk();

        $this->postJson($base.'/abort')->assertOk();
        (new DeleteTransfer($file->transfer_id))->handle(new ObjectStorage);

        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertDatabaseHas('storage_reservations', ['transfer_id' => $file->transfer_id, 'state' => 'released']);
        Queue::assertPushed(DeleteTransfer::class);
    }

    public function test_disabled_scanning_makes_upload_ready_immediately_without_calling_a_scanner(): void
    {
        config(['sharing.malware_scanning_enabled' => false]);
        Queue::fake()->except([ProcessTransfer::class]);
        $scanner = $this->mock(Scanner::class);
        $scanner->shouldNotReceive('scan');
        [$created, $file] = $this->uploaded(['password' => 'recipient-password', 'download_limit' => 1]);

        $this->postJson('/api/v1/transfers/'.$file->transfer_id.'/finalize')->assertOk()->assertJsonPath('data.state', 'ready')->assertJsonPath('data.files.0.malware_scanned', false);

        $base = '/api/v1/public/'.$created['data']['token'];
        $this->getJson($base)->assertStatus(423);
        $this->postJson($base.'/unlock', ['password' => 'recipient-password'])->assertOk();
        $this->getJson($base)->assertOk()->assertJsonPath('data.malware_scanning_enabled', false);
        $url = $this->postJson($base.'/downloads/'.$file->id, ['idempotency_key' => (string) Str::uuid()])->assertOk()->json('url');
        $this->get($url)->assertOk()->assertDownload('hello.txt');
        $this->postJson($base.'/downloads/'.$file->id, ['idempotency_key' => (string) Str::uuid()])->assertGone();
        $this->assertSame(self::CONTENT, Storage::disk('local')->get($file->fresh()->object_key));
        Queue::assertPushed(GeneratePreview::class);
    }

    public function test_pending_scan_can_be_resumed_without_scanning_and_revoked_files_stay_revoked(): void
    {
        config(['sharing.malware_scanning_enabled' => false]);
        Queue::fake()->except([ProcessTransfer::class]);
        $this->mock(Scanner::class)->shouldNotReceive('scan');
        [, $file] = $this->uploaded();
        $file->transfer->update(['state' => 'processing']);
        $file->update(['state' => 'scan_pending']);
        [, $revoked] = $this->uploaded();
        $revoked->transfer->update(['state' => 'revoked']);

        $this->artisan('sharing:resume-processing')->assertSuccessful();

        $this->assertSame('ready', $file->transfer->fresh()->state);
        $this->assertFalse($file->fresh()->malware_scanned);
        $this->assertSame('revoked', $revoked->transfer->fresh()->state);
        Queue::assertPushed(GeneratePreview::class);
    }

    public function test_scanner_check_makes_no_connection_when_scanning_is_disabled(): void
    {
        config(['sharing.malware_scanning_enabled' => false]);

        $this->artisan('sharing:scanner-check')->expectsOutput('Malware scanning is disabled. No scanner connection was attempted.')->assertSuccessful();

        $this->assertInstanceOf(DisabledScanner::class, app(Scanner::class));
    }
}
