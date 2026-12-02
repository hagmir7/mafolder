<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SessionStatusTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_receive_a_normal_uncacheable_session_response(): void
    {
        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertExactJson(['user' => null])
            ->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_guest_session_check_does_not_unlock_private_routes(): void
    {
        $this->getJson('/api/v1/auth/me')->assertOk();

        $this->getJson('/api/v1/transfers')->assertUnauthorized();
        $this->patchJson('/api/v1/auth/profile', ['name' => 'Changed'])->assertUnauthorized();
        $this->getJson('/api/v1/admin/summary')->assertUnauthorized();
    }

    public function test_signed_in_users_still_receive_their_own_session_details(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('storage_bytes', 0)
            ->assertJsonPath('quota_bytes', config('sharing.quota_bytes'))
            ->assertJsonMissingPath('user.password')
            ->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_suspended_users_cannot_load_a_session(): void
    {
        $user = User::factory()->create(['suspended' => true]);

        $this->actingAs($user)->getJson('/api/v1/auth/me')->assertForbidden();
    }
}
