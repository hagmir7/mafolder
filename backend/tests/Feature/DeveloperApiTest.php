<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Transfer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class DeveloperApiTest extends TestCase
{
    use RefreshDatabase;

    private function key(?User $user = null, int $used = 0): array
    {
        $user ??= User::factory()->create();
        $token = 'mf_live_'.bin2hex(random_bytes(32));
        $key = ApiKey::create(['user_id' => $user->id, 'name' => 'Test integration', 'prefix' => substr($token, 0, 16), 'token_hash' => hash('sha256', $token), 'used_bytes' => $used]);

        return [$key, $token, $user];
    }

    private function payload(int $bytes = 12): array
    {
        return ['files' => [['name' => 'example.txt', 'size' => $bytes]]];
    }

    public function test_verified_user_can_create_list_and_revoke_keys_without_storing_plaintext(): void
    {
        $user = User::factory()->create();
        $created = $this->actingAs($user)->postJson('/api/v1/api-keys', ['name' => 'Website'])->assertCreated()->assertJsonPath('data.limit_bytes', 10000000000)->assertJsonPath('data.used_bytes', 0)->json();
        $key = ApiKey::findOrFail($created['data']['id']);
        $this->assertSame(hash('sha256', $created['key']), $key->token_hash);
        $this->assertStringNotContainsString($created['key'], $this->getJson('/api/v1/api-keys')->assertOk()->getContent());
        $this->deleteJson('/api/v1/api-keys/'.$key->id)->assertOk();
        $this->withToken($created['key'])->getJson('/api/developer/v1/usage')->assertUnauthorized();
    }

    public function test_guests_unverified_users_and_other_owners_cannot_manage_keys(): void
    {
        $this->postJson('/api/v1/api-keys', ['name' => 'Denied'])->assertUnauthorized();
        $this->actingAs(User::factory()->unverified()->create())->postJson('/api/v1/api-keys', ['name' => 'Denied'])->assertForbidden();
        [$key] = $this->key();
        $this->actingAs(User::factory()->create())->deleteJson('/api/v1/api-keys/'.$key->id)->assertNotFound();
        $this->assertNull($key->fresh()->revoked_at);
    }

    public function test_session_cookies_and_query_keys_do_not_authenticate_developer_requests(): void
    {
        [$key, $token, $user] = $this->key();
        $this->actingAs($user)->getJson('/api/developer/v1/usage')->assertUnauthorized();
        $this->getJson('/api/developer/v1/usage?api_key='.$token)->assertUnauthorized();
        $this->withToken($token)->getJson('/api/developer/v1/usage')->assertOk()->assertJsonPath('data.id', $key->id);
    }

    #[TestWith(['same-request'])]
    #[TestWith(['0'])]
    public function test_lifetime_allowance_is_charged_once_for_idempotent_creations(string $idempotency): void
    {
        [$key, $token] = $this->key(used: 9999999988);
        $this->withToken($token)->withHeader('Idempotency-Key', $idempotency);
        $created = $this->postJson('/api/developer/v1/transfers', $this->payload())->assertCreated()->assertHeaderMissing('Set-Cookie')->assertHeader('X-API-Quota-Remaining', '0')->json('data.id');
        $this->postJson('/api/developer/v1/transfers', $this->payload())->assertOk()->assertJsonPath('data.id', $created);
        $this->postJson('/api/developer/v1/transfers', $this->payload(13))->assertConflict();
        $this->withHeader('Idempotency-Key', 'another')->postJson('/api/developer/v1/transfers', $this->payload())->assertForbidden();
        $this->assertSame(10000000000, $key->fresh()->used_bytes);
        $this->assertDatabaseCount('transfers', 1);
        $this->getJson('/api/developer/v1/usage')->assertOk()->assertJsonPath('data.remaining_bytes', 0);
        Queue::fake();
        $this->deleteJson('/api/developer/v1/transfers/'.$created)->assertNoContent();
        $this->assertSame(10000000000, $key->fresh()->used_bytes);
    }

    public function test_failed_account_quota_or_validation_does_not_consume_key_allowance(): void
    {
        [$key, $token] = $this->key();
        $this->withToken($token)->postJson('/api/developer/v1/transfers', $this->payload(0))->assertUnprocessable();
        config(['sharing.quota_bytes' => 1]);
        $this->postJson('/api/developer/v1/transfers', $this->payload())->assertUnprocessable();
        $this->assertSame(0, $key->fresh()->used_bytes);
        $this->assertDatabaseCount('transfers', 0);
    }

    public function test_keys_cannot_manage_other_keys_transfers_even_for_the_same_admin_owner(): void
    {
        [$key, $token, $user] = $this->key(User::factory()->create(['is_admin' => true]));
        [$other, $otherToken] = $this->key($user);
        $first = $this->withToken($token)->postJson('/api/developer/v1/transfers', $this->payload())->assertCreated()->json('data.id');
        $this->withToken($otherToken)->getJson('/api/developer/v1/transfers/'.$first)->assertForbidden();
        $this->patchJson('/api/developer/v1/transfers/'.$first, ['title' => 'Denied'])->assertForbidden();
        $this->deleteJson('/api/developer/v1/transfers/'.$first)->assertForbidden();
        $this->getJson('/api/developer/v1/transfers')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_suspended_or_unverified_key_owners_are_blocked(): void
    {
        [$key, $token, $user] = $this->key();
        $user->forceFill(['suspended' => true])->save();
        $this->withToken($token)->getJson('/api/developer/v1/usage')->assertForbidden();
        $user->forceFill(['suspended' => false, 'email_verified_at' => null])->save();
        $this->getJson('/api/developer/v1/usage')->assertForbidden();
    }

    public function test_active_key_limit_and_rate_limiting_are_enforced(): void
    {
        $user = User::factory()->create();
        for ($i = 0; $i < 5; $i++) {
            $this->key($user);
        }
        $this->actingAs($user)->postJson('/api/v1/api-keys', ['name' => 'Sixth'])->assertUnprocessable();
        [$key, $token] = $this->key();
        for ($i = 0; $i < 120; $i++) {
            $this->withToken($token)->getJson('/api/developer/v1/usage')->assertOk();
        }
        $this->getJson('/api/developer/v1/usage')->assertTooManyRequests();
    }

    public function test_key_can_upload_local_file_complete_and_finalize_without_csrf_cookies(): void
    {
        config(['filesystems.default' => 'local', 'sharing.malware_scanning_enabled' => false]);
        Storage::fake('local', ['throw' => true]);
        Queue::fake();
        [$key, $token] = $this->key();
        $data = $this->withToken($token)->postJson('/api/developer/v1/transfers', $this->payload())->assertCreated()->json('data');
        $base = '/api/developer/v1/transfers/'.$data['id'].'/files/'.$data['files'][0]['id'];
        $url = $this->postJson($base.'/init')->assertOk()->json('url');
        $this->call('PUT', $url, [], [], [], ['CONTENT_TYPE' => 'application/octet-stream'], 'hello world!')->assertOk();
        $this->postJson($base.'/complete')->assertOk()->assertJsonPath('complete', true);
        $this->postJson('/api/developer/v1/transfers/'.$data['id'].'/finalize')->assertOk();
        $this->assertSame(12, $key->fresh()->used_bytes);
        $this->assertSame(12, (int) Transfer::find($data['id'])->files()->first()->verified_size);
    }
}
