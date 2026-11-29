<?php

namespace Tests\Feature;

use App\Models\Transfer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class DeviceSessionTest extends TestCase
{
    use RefreshDatabase;

    private function connection(): array
    {
        return $this->postJson('/api/v1/device-sessions')->assertCreated()->json();
    }

    private function transfer(string $state = 'ready', array $settings = []): array
    {
        $created = $this->postJson('/api/v1/transfers', $settings + ['files' => [['name' => 'phone.txt', 'size' => 12]]])->assertCreated()->json();
        Transfer::whereKey($created['data']['id'])->update(['state' => $state]);

        return $created;
    }

    public function test_connection_keeps_separate_hashed_upload_and_receiver_credentials(): void
    {
        $connection = $this->connection();
        $stored = DB::table('device_sessions')->where('id', $connection['id'])->first();

        $this->assertNotSame($connection['upload_token'], $connection['receiver_token']);
        $this->assertSame(hash('sha256', $connection['upload_token']), $stored->upload_hash);
        $this->assertSame(hash('sha256', $connection['receiver_token']), $stored->receiver_hash);
        $base = '/api/v1/device-sessions/'.$connection['id'];
        $this->withHeader('X-Pairing-Token', $connection['upload_token'])->getJson($base.'/upload')->assertOk()->assertJsonPath('state', 'waiting')->assertJsonMissingPath('receiver_hash');
        $this->getJson($base)->assertNotFound();
        $this->withHeader('X-Receiver-Token', $connection['upload_token'])->getJson($base)->assertNotFound();
        $this->withHeader('X-Receiver-Token', $connection['receiver_token'])->getJson($base)->assertOk()->assertJsonPath('state', 'waiting');
    }

    public function test_phone_delivers_one_transfer_idempotently_and_pc_receives_no_management_access(): void
    {
        $connection = $this->connection();
        $transfer = $this->transfer();
        $base = '/api/v1/device-sessions/'.$connection['id'];
        $this->withHeaders(['X-Pairing-Token' => $connection['upload_token'], 'X-Management-Token' => $transfer['management_token']]);

        $this->postJson($base.'/deliver', ['transfer_id' => $transfer['data']['id']])->assertOk()->assertJsonPath('state', 'delivered');
        $this->postJson($base.'/deliver', ['transfer_id' => $transfer['data']['id']])->assertOk();
        $this->withHeader('X-Receiver-Token', $connection['receiver_token'])->getJson($base)->assertOk()->assertExactJson(['state' => 'received', 'transfer_token' => $transfer['data']['token']]);

        $this->assertDatabaseHas('device_sessions', ['id' => $connection['id'], 'transfer_id' => $transfer['data']['id']]);
        $this->assertSame(0, Transfer::find($transfer['data']['id'])->download_count);
    }

    public function test_phone_cannot_deliver_someone_elses_transfer_or_replace_an_existing_delivery(): void
    {
        $connection = $this->connection();
        $first = $this->transfer();
        $second = $this->transfer();
        $base = '/api/v1/device-sessions/'.$connection['id'];
        $this->withHeaders(['X-Pairing-Token' => $connection['upload_token'], 'X-Management-Token' => $second['management_token']]);

        $this->postJson($base.'/deliver', ['transfer_id' => $first['data']['id']])->assertForbidden();
        $this->withHeader('X-Management-Token', $first['management_token'])->postJson($base.'/deliver', ['transfer_id' => $first['data']['id']])->assertOk();
        $this->withHeader('X-Management-Token', $second['management_token'])->postJson($base.'/deliver', ['transfer_id' => $second['data']['id']])->assertConflict();

        $this->assertDatabaseHas('device_sessions', ['id' => $connection['id'], 'transfer_id' => $first['data']['id']]);
    }

    #[TestWith(['uploading'])]
    #[TestWith(['failed'])]
    #[TestWith(['revoked'])]
    public function test_unfinished_or_unavailable_transfers_are_not_delivered(string $state): void
    {
        $connection = $this->connection();
        $transfer = $this->transfer($state);
        $this->withHeaders(['X-Pairing-Token' => $connection['upload_token'], 'X-Management-Token' => $transfer['management_token']]);

        $this->postJson('/api/v1/device-sessions/'.$connection['id'].'/deliver', ['transfer_id' => $transfer['data']['id']])->assertConflict();

        $this->assertDatabaseHas('device_sessions', ['id' => $connection['id'], 'transfer_id' => null]);
    }

    public function test_expired_connections_are_rejected_and_cleaned_up_and_receivers_can_cancel(): void
    {
        $this->freezeTime();
        $connection = $this->connection();
        $base = '/api/v1/device-sessions/'.$connection['id'];
        $this->withHeaders(['X-Pairing-Token' => $connection['upload_token'], 'X-Receiver-Token' => $connection['receiver_token']]);
        $this->travel(11)->minutes();

        $this->getJson($base)->assertGone();
        $this->getJson($base.'/upload')->assertGone();
        $this->artisan('sharing:cleanup')->assertSuccessful();
        $this->assertDatabaseMissing('device_sessions', ['id' => $connection['id']]);
        $fresh = $this->connection();
        $freshBase = '/api/v1/device-sessions/'.$fresh['id'];
        $this->withHeader('X-Receiver-Token', $fresh['receiver_token'])->deleteJson($freshBase)->assertNoContent();
        $this->withHeader('X-Pairing-Token', $fresh['upload_token'])->getJson($freshBase.'/upload')->assertNotFound();
    }

    public function test_pairing_does_not_unlock_password_protected_transfers(): void
    {
        $connection = $this->connection();
        $transfer = $this->transfer(settings: ['password' => 'phone-password']);
        $base = '/api/v1/device-sessions/'.$connection['id'];
        $this->withHeaders(['X-Pairing-Token' => $connection['upload_token'], 'X-Management-Token' => $transfer['management_token']]);
        $this->postJson($base.'/deliver', ['transfer_id' => $transfer['data']['id']])->assertOk();
        $this->withHeader('X-Receiver-Token', $connection['receiver_token'])->getJson($base)->assertOk();

        $this->getJson('/api/v1/public/'.$transfer['data']['token'])->assertStatus(423);
        Transfer::whereKey($transfer['data']['id'])->update(['state' => 'revoked']);
        $this->getJson($base)->assertGone();
    }

    public function test_creating_connections_is_rate_limited(): void
    {
        for ($index = 0; $index < 5; $index++) {
            $this->connection();
        }

        $this->postJson('/api/v1/device-sessions')->assertTooManyRequests();

        $this->assertDatabaseCount('device_sessions', 5);
    }
}
