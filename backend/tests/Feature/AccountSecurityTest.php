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

    public function test_file_limit_reflects_scanner_capacity(): void
    {
        $this->getJson('/api/v1/capabilities')->assertOk()->assertJsonPath('max_file_bytes', 1900 * 1024 ** 2);
        $this->postJson('/api/v1/transfers', ['title' => 'Too large', 'files' => [['name' => 'big.bin', 'size' => 2 * 1024 ** 3]]])->assertUnprocessable();
    }
}
