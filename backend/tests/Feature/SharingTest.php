<?php

namespace Tests\Feature;

use App\Jobs\BuildArchive;
use App\Jobs\DeleteTransfer;
use App\Jobs\ProcessTransfer;
use App\Models\Transfer;
use App\Models\User;
use App\Services\ArchiveNames;
use App\Services\ObjectStorage;
use App\Services\Scanner;
use Aws\S3\S3Client;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class SharingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['filesystems.default' => 's3', 'sharing.malware_scanning_enabled' => true]);
        Queue::fake();
        Notification::fake();
    }

    private function create(array $overrides = []): array
    {
        return $this->postJson('/api/v1/transfers', array_replace(['title' => 'Design delivery', 'files' => [['name' => 'example.txt', 'size' => 12]]], $overrides))->assertCreated()->json();
    }

    private function ready(array $options = []): array
    {
        $data = $this->create($options);
        $t = Transfer::find($data['data']['id']);
        $t->update(['state' => 'ready']);
        $t->files()->update(['state' => 'ready', 'verified_size' => 12]);

        return [$t, $data];
    }

    public function test_transfers_accept_all_file_extensions_and_extensionless_files(): void
    {
        $names = ['installer.exe', 'utility.com', 'script.bat', 'script.cmd', 'screen.scr', 'installer.msi', 'script.ps1', 'APP.EXE', 'page.php', 'archive.zip', 'unknown.customformat', 'README'];
        $files = array_map(fn (string $name): array => ['name' => $name, 'size' => 12], $names);

        $created = $this->create(['files' => $files]);

        $transfer = Transfer::findOrFail($created['data']['id']);
        $this->assertEqualsCanonicalizing($names, $transfer->files()->pluck('name')->all());
        $this->assertDatabaseHas('storage_reservations', ['transfer_id' => $transfer->id, 'bytes' => 12 * count($names), 'state' => 'reserved']);
    }

    public function test_new_transfers_use_short_url_safe_tokens_that_resolve(): void
    {
        [$transfer] = $this->ready();

        $this->assertMatchesRegularExpression('/^[A-Za-z0-9_-]{22}$/', $transfer->token);
        $this->getJson('/api/v1/public/'.$transfer->token)->assertOk()->assertJsonPath('data.id', $transfer->id);
    }

    public function test_existing_long_transfer_urls_still_resolve(): void
    {
        [$transfer] = $this->ready();
        $legacyToken = str_repeat('a1', 24);
        $transfer->update(['token' => $legacyToken]);

        $this->getJson('/api/v1/public/'.$legacyToken)->assertOk()->assertJsonPath('data.id', $transfer->id);
    }

    public function test_guest_credential_is_separate_hashed_and_required(): void
    {
        $d = $this->create();
        $t = Transfer::find($d['data']['id']);
        $this->assertNotEquals($t->token, $d['management_token']);
        $this->assertSame(hash('sha256', $d['management_token']), $t->management_hash);
        $this->getJson('/api/v1/transfers/'.$t->id)->assertForbidden();
        $this->withHeader('X-Management-Token', $t->token)->patchJson('/api/v1/transfers/'.$t->id, ['title' => 'stolen'])->assertForbidden();
        $this->withHeader('X-Management-Token', $d['management_token'])->patchJson('/api/v1/transfers/'.$t->id, ['title' => 'Updated'])->assertOk()->assertJsonPath('data.title', 'Updated');
        $this->assertArrayNotHasKey('management_hash', $d['data']);
    }

    public function test_processing_lists_file_statuses_but_does_not_allow_downloads_or_previews(): void
    {
        $this->freezeTime();
        $created = $this->create(['files' => [['name' => 'checked.txt', 'size' => 12], ['name' => 'pending.txt', 'size' => 20]]]);
        $transfer = Transfer::findOrFail($created['data']['id']);
        $transfer->update(['state' => 'processing', 'updated_at' => now()->subMinutes(2)]);
        $transfer->files()->update(['state' => 'uploaded']);
        $file = $transfer->files()->where('name', 'checked.txt')->firstOrFail();
        $file->update(['state' => 'ready']);
        $base = '/api/v1/public/'.$transfer->token;

        $response = $this->getJson($base)->assertOk()->assertJsonPath('state', 'processing')->assertJsonPath('delayed', true)->assertJsonCount(2, 'data.files');

        $this->assertArrayNotHasKey('object_key', $response->json('data.files.0'));
        $this->assertArrayNotHasKey('management_hash', $response->json('data'));
        $this->postJson($base.'/downloads/'.$file->id, ['idempotency_key' => (string) Str::uuid()])->assertGone();
        $this->postJson($base.'/previews/'.$file->id)->assertGone();
        $this->assertSame(0, $transfer->fresh()->download_count);
    }

    public function test_password_protects_filenames_while_checks_are_pending(): void
    {
        $created = $this->create(['password' => 'recipient-password']);
        $transfer = Transfer::findOrFail($created['data']['id']);
        $transfer->update(['state' => 'processing']);
        $base = '/api/v1/public/'.$transfer->token;

        $this->getJson($base)->assertStatus(423)->assertJsonMissingPath('data.files');
        $this->postJson($base.'/unlock', ['password' => 'recipient-password'])->assertOk();
        $this->getJson($base)->assertOk()->assertJsonPath('state', 'processing')->assertJsonPath('data.files.0.name', 'example.txt');
    }

    public function test_account_owner_and_admin_authorization(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $this->actingAs($owner);
        $d = $this->create();
        $this->assertNull($d['management_token']);
        $this->actingAs($other)->getJson('/api/v1/transfers/'.$d['data']['id'])->assertForbidden();
        $this->actingAs($other)->getJson('/api/v1/admin/summary')->assertForbidden();
        $other->forceFill(['is_admin' => true])->save();
        $this->getJson('/api/v1/admin/summary')->assertOk();
        $this->postJson('/api/v1/admin/transfers/'.$d['data']['id'].'/revoke')->assertOk();
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'transfer.revoked']);
    }

    public function test_password_session_is_transfer_scoped_and_invalidated_by_change(): void
    {
        [$t,$d] = $this->ready(['password' => 'correct-horse']);
        [$other] = $this->ready(['password' => 'correct-horse']);
        $this->getJson('/api/v1/public/'.$t->token)->assertStatus(423);
        $this->postJson('/api/v1/public/'.$t->token.'/unlock', ['password' => 'wrong'])->assertUnprocessable();
        $this->postJson('/api/v1/public/'.$t->token.'/unlock', ['password' => 'correct-horse'])->assertOk();
        $this->getJson('/api/v1/public/'.$t->token)->assertOk();
        $this->getJson('/api/v1/public/'.$other->token)->assertStatus(423);
        $this->withHeader('X-Management-Token', $d['management_token'])->patchJson('/api/v1/transfers/'.$t->id, ['password' => 'new-password'])->assertOk();
        $this->getJson('/api/v1/public/'.$t->token)->assertStatus(423);
    }

    public function test_download_limit_and_idempotent_retry(): void
    {
        [$t] = $this->ready(['download_limit' => 1]);
        $f = $t->files()->first();
        $this->mock(ObjectStorage::class, fn ($m) => $m->shouldReceive('download')->twice()->andReturn('https://storage.test/signed'));
        $key = (string) Str::uuid();
        $path = '/api/v1/public/'.$t->token.'/downloads/'.$f->id;
        $this->postJson($path, ['idempotency_key' => $key])->assertOk();
        $this->postJson($path, ['idempotency_key' => $key])->assertOk()->assertJsonPath('replayed', true);
        $this->postJson($path, ['idempotency_key' => (string) Str::uuid()])->assertGone();
        $this->assertSame(1, $t->fresh()->download_count);
        $this->assertDatabaseCount('download_authorizations', 1);
    }

    public function test_expiration_and_revocation_are_checked_without_scheduler(): void
    {
        [$t] = $this->ready();
        $t->update(['expires_at' => now()->subSecond()]);
        $this->getJson('/api/v1/public/'.$t->token)->assertGone();
        $this->postJson('/api/v1/public/'.$t->token.'/downloads/'.$t->files()->first()->id, ['idempotency_key' => (string) Str::uuid()])->assertGone();
        $t->update(['expires_at' => now()->addDay(), 'state' => 'revoked']);
        $this->getJson('/api/v1/public/'.$t->token)->assertGone();
    }

    public function test_pending_scans_never_authorize_downloads(): void
    {
        $d = $this->create();
        $t = Transfer::find($d['data']['id']);
        $t->update(['state' => 'processing']);
        $this->postJson('/api/v1/public/'.$t->token.'/downloads/'.$t->files()->first()->id, ['idempotency_key' => (string) Str::uuid()])->assertGone();
        $this->assertSame(0, $t->fresh()->download_count);
    }

    public function test_quota_reservations_include_other_in_flight_transfers(): void
    {
        config(['sharing.quota_bytes' => 20]);
        $this->actingAs(User::factory()->create());
        $this->create();
        $this->postJson('/api/v1/transfers', ['title' => 'Second', 'files' => [['name' => 'second.txt', 'size' => 12]]])->assertUnprocessable();
        $this->assertDatabaseCount('storage_reservations', 1);
    }

    public function test_size_mismatch_cannot_complete_or_finalize(): void
    {
        $d = $this->create();
        $f = Transfer::find($d['data']['id'])->files()->first();
        $this->mock(ObjectStorage::class, function ($m) {
            $m->shouldReceive('args')->andReturn([]);
            $m->shouldReceive('metadata')->andReturn(['size' => 13, 'etag' => 'abc']);
        });
        $this->withHeader('X-Management-Token', $d['management_token'])->postJson('/api/v1/transfers/'.$f->transfer_id.'/files/'.$f->id.'/complete')->assertUnprocessable();
        $this->postJson('/api/v1/transfers/'.$f->transfer_id.'/finalize')->assertUnprocessable();
        $this->assertSame('pending', $f->fresh()->state);
    }

    public function test_completion_and_finalization_are_idempotent(): void
    {
        $d = $this->create();
        $f = Transfer::find($d['data']['id'])->files()->first();
        $this->mock(ObjectStorage::class, function ($m) {
            $m->shouldReceive('args')->andReturn([]);
            $m->shouldReceive('metadata')->once()->andReturn(['size' => 12, 'etag' => 'abc']);
            $m->shouldReceive('seal')->once()->andReturn('sealed/private');
        });
        $this->withHeader('X-Management-Token', $d['management_token']);
        for ($i = 0; $i < 2; $i++) {
            $this->postJson('/api/v1/transfers/'.$f->transfer_id.'/files/'.$f->id.'/complete')->assertOk();
        }
        for ($i = 0; $i < 2; $i++) {
            $this->postJson('/api/v1/transfers/'.$f->transfer_id.'/finalize')->assertOk();
        }
        Queue::assertPushed(ProcessTransfer::class, 1);
        $this->assertSame('sealed/private', $f->fresh()->object_key);
    }

    public function test_multipart_reconciliation_and_completion_retries(): void
    {
        config(['sharing.multipart_threshold' => 1, 'sharing.chunk_bytes' => 8]);
        $d = $this->create();
        $t = Transfer::find($d['data']['id']);
        $f = $t->files()->first();
        $f->upload->update(['multipart_id' => 'provider-upload', 'state' => 'uploading']);
        $client = \Mockery::mock(S3Client::class);
        $client->shouldReceive('listParts')->once()->andReturn(['Parts' => [['PartNumber' => 1, 'Size' => 8, 'ETag' => 'one'], ['PartNumber' => 2, 'Size' => 4, 'ETag' => 'two']], 'IsTruncated' => false]);
        $this->mock(ObjectStorage::class, function ($m) use ($client) {
            $m->shouldReceive('args')->andReturn([]);
            $m->shouldReceive('client')->andReturn($client);
            $m->shouldReceive('metadata')->andReturn(['size' => 12, 'etag' => 'abc']);
            $m->shouldReceive('seal')->once()->andReturn('sealed/multipart');
        });
        $base = '/api/v1/transfers/'.$t->id.'/files/'.$f->id;
        $this->withHeader('X-Management-Token', $d['management_token'])->postJson($base.'/parts')->assertOk()->assertJsonCount(2);
        $this->postJson($base.'/complete')->assertOk();
        $this->postJson($base.'/complete')->assertOk();
        $this->assertSame('complete', $f->upload->fresh()->state);
    }

    public function test_clean_scanner_makes_transfer_ready(): void
    {
        $d = $this->create();
        $t = Transfer::find($d['data']['id']);
        $t->update(['state' => 'processing']);
        $f = $t->files()->first();
        $f->update(['state' => 'uploaded', 'verified_size' => 12]);
        Storage::fake('s3');
        Storage::disk('s3')->put($f->object_key, 'hello world!');
        $scanner = \Mockery::mock(Scanner::class);
        $scanner->shouldReceive('scan')->once()->andReturn(true);
        (new ProcessTransfer($t->id))->handle($scanner, new ObjectStorage);
        $this->assertSame('ready', $t->fresh()->state);
        $this->assertSame('text/plain', $f->fresh()->mime);
        $this->assertTrue($f->fresh()->malware_scanned);
        $this->assertDatabaseHas('storage_reservations', ['transfer_id' => $t->id, 'state' => 'committed']);
    }

    public function test_malware_fails_whole_transfer(): void
    {
        $d = $this->create();
        $t = Transfer::find($d['data']['id']);
        $t->update(['state' => 'processing']);
        $f = $t->files()->first();
        $f->update(['state' => 'uploaded', 'verified_size' => 12]);
        Storage::fake('s3');
        Storage::disk('s3')->put($f->object_key, 'hello world!');
        $scanner = \Mockery::mock(Scanner::class);
        $scanner->shouldReceive('scan')->andReturn(false);
        (new ProcessTransfer($t->id))->handle($scanner, new ObjectStorage);
        $this->assertSame('failed', $t->fresh()->state);
        $this->assertSame('rejected', $f->fresh()->state);
        Queue::assertPushed(DeleteTransfer::class);
    }

    public function test_scanner_outage_remains_processing_for_retry(): void
    {
        $d = $this->create();
        $t = Transfer::find($d['data']['id']);
        $t->update(['state' => 'processing']);
        $f = $t->files()->first();
        $f->update(['state' => 'uploaded', 'verified_size' => 12]);
        Storage::fake('s3');
        Storage::disk('s3')->put($f->object_key, 'hello world!');
        $scanner = \Mockery::mock(Scanner::class);
        $scanner->shouldReceive('scan')->andThrow(new \RuntimeException('offline'));
        try {
            (new ProcessTransfer($t->id))->handle($scanner, new ObjectStorage);
            $this->fail('Scanner outage must throw for queue retry.');
        } catch (\RuntimeException $e) {
            $this->assertSame('offline', $e->getMessage());
        }
        $this->assertSame('processing', $t->fresh()->state);
        $this->assertSame('scan_pending', $f->fresh()->state);
        $this->assertFalse($t->fresh()->available());
        (new ProcessTransfer($t->id))->failed(new \RuntimeException('offline'));
        $this->assertSame('failed', $t->fresh()->state);
    }

    public function test_cleanup_releases_reservation_only_after_deletion(): void
    {
        $d = $this->create();
        $t = Transfer::find($d['data']['id']);
        $f = $t->files()->first();
        Storage::fake('s3');
        Storage::disk('s3')->put($f->object_key, 'hello world!');
        $t->update(['upload_deadline' => now()->subSecond()]);
        $this->artisan('sharing:cleanup')->assertSuccessful();
        $this->assertSame('expired', $t->fresh()->state);
        Queue::assertPushed(DeleteTransfer::class);
        $job = new DeleteTransfer($t->id);
        $job->handle(new ObjectStorage);
        $job->handle(new ObjectStorage);
        Storage::disk('s3')->assertMissing($f->object_key);
        $this->assertDatabaseHas('storage_reservations', ['transfer_id' => $t->id, 'state' => 'released']);
    }

    public function test_zip_names_are_safe_and_duplicates_are_predictable(): void
    {
        $n = new ArchiveNames;
        $this->assertSame('report.pdf', $n->unique('../../report.pdf'));
        $this->assertSame('report (2).pdf', $n->unique('C:\\secret\\report.pdf'));
        $this->assertSame('file', $n->unique('..'));
    }

    public function test_archive_job_streams_sources_and_preparation_does_not_count(): void
    {
        [$t] = $this->ready();
        $f = $t->files()->first();
        Storage::fake('s3');
        Storage::disk('s3')->put($f->object_key, 'hello world!');
        $path = '/api/v1/public/'.$t->token.'/archive';
        $this->postJson($path)->assertOk()->assertJsonPath('state', 'queued');
        $this->postJson($path)->assertOk();
        Queue::assertPushed(BuildArchive::class, 1);
        (new BuildArchive($t->id))->handle(new ObjectStorage);
        $this->getJson($path)->assertOk()->assertJsonPath('state', 'ready');
        $this->assertSame(0, $t->fresh()->download_count);
        $a = DB::table('archives')->where('transfer_id', $t->id)->first();
        $temp = tempnam(sys_get_temp_dir(), 'testzip');
        file_put_contents($temp, Storage::disk('s3')->get($a->object_key));
        $zip = new \ZipArchive;
        $zip->open($temp);
        $this->assertSame('hello world!', $zip->getFromName('example.txt'));
        $zip->close();
        unlink($temp);
    }

    public function test_registration_verification_login_and_suspension(): void
    {
        $this->postJson('/api/v1/auth/register', ['name' => 'Sender', 'email' => 'sender@example.test', 'password' => 'very-long-password', 'password_confirmation' => 'very-long-password'])->assertCreated();
        $u = User::where('email', 'sender@example.test')->first();
        Notification::assertSentTo($u, VerifyEmail::class);
        $this->getJson('/api/v1/auth/me')->assertOk();
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'wrong'])->assertUnprocessable();
        $u->forceFill(['suspended' => true])->save();
        $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'very-long-password'])->assertUnprocessable();
    }
}
