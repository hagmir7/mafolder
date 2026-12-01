<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class AccountSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_signed_verification_marks_only_matching_account(): void
    {
        $u = User::factory()->unverified()->create();
        $this->actingAs($u);
        $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(5), ['id' => $u->id, 'hash' => sha1($u->email)]);
        $this->get($url)->assertRedirect();
        $this->assertNotNull($u->fresh()->email_verified_at);
        $other = User::factory()->create();
        $this->actingAs($other)->get($url)->assertForbidden();
    }

    public function test_reset_token_changes_password_and_cannot_be_replayed(): void
    {
        $u = User::factory()->create();
        $token = Password::createToken($u);
        $data = ['email' => $u->email, 'token' => $token, 'password' => 'a-new-secure-password', 'password_confirmation' => 'a-new-secure-password'];
        $this->postJson('/api/v1/auth/reset-password', $data)->assertOk();
        $this->assertTrue(Hash::check($data['password'], $u->fresh()->password));
        $this->postJson('/api/v1/auth/reset-password', $data)->assertUnprocessable();
    }

    public function test_forgot_password_does_not_disclose_account_existence(): void
    {
        Notification::fake();
        $u = User::factory()->create();
        $a = $this->postJson('/api/v1/auth/forgot-password', ['email' => $u->email])->assertOk()->json();
        $b = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'missing@example.test'])->assertOk()->json();
        $this->assertSame($a, $b);
    }

    public function test_profile_password_requires_current_secret(): void
    {
        $u = User::factory()->create();
        $this->actingAs($u);
        $this->patchJson('/api/v1/auth/profile', ['current_password' => 'wrong', 'password' => 'a-new-secure-password', 'password_confirmation' => 'a-new-secure-password'])->assertUnprocessable();
    }

    public function test_guests_can_upload_five_gib_but_cannot_exceed_the_file_or_transfer_limit(): void
    {
        $limit = 5 * 1024 ** 3;
        $this->getJson('/api/v1/capabilities')->assertOk()->assertJsonPath('max_file_bytes', $limit)->assertJsonPath('max_bytes', $limit);
        $this->postJson('/api/v1/transfers', ['files' => [['name' => 'big.bin', 'size' => $limit]]])->assertCreated();
        $this->postJson('/api/v1/transfers', ['files' => [['name' => 'too-big.bin', 'size' => $limit + 1]]])->assertUnprocessable()->assertJsonValidationErrors('files.0.size');
        $this->postJson('/api/v1/transfers', ['files' => [['name' => 'first.bin', 'size' => $limit], ['name' => 'second.bin', 'size' => 1]]])->assertUnprocessable();
        $this->assertDatabaseCount('transfers', 1);
        $this->assertDatabaseCount('storage_reservations', 1);
    }
}
