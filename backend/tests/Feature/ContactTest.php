<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class ContactTest extends TestCase
{
    use RefreshDatabase;

    private function payload(): array
    {
        return ['name' => 'A visitor', 'email' => 'visitor@example.com', 'topic' => 'support', 'message' => 'Please help me understand transfer expiration.'];
    }

    public function test_guest_contact_message_is_received_without_exposing_it(): void
    {
        $data = $this->payload();

        $response = $this->postJson('/api/v1/contact', $data);

        $response->assertCreated()->assertExactJson(['message' => 'Your message has been received by the MaFolder support inbox.']);
        $this->assertDatabaseHas('contact_messages', $data + ['state' => 'open']);
        $this->getJson('/api/v1/admin/messages')->assertUnauthorized();
    }

    #[TestWith(['name', ''])]
    #[TestWith(['email', 'invalid'])]
    #[TestWith(['topic', 'invalid'])]
    #[TestWith(['message', 'Too short'])]
    public function test_invalid_contact_messages_return_422_without_saving(string $field, string $value): void
    {
        $data = array_replace($this->payload(), [$field => $value]);

        $this->postJson('/api/v1/contact', $data)->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertDatabaseCount('contact_messages', 0);
    }

    public function test_contact_submission_is_rate_limited_after_three_messages(): void
    {
        for ($i = 0; $i < 3; $i++) {
            $this->postJson('/api/v1/contact', $this->payload())->assertCreated();
        }

        $this->postJson('/api/v1/contact', $this->payload())->assertTooManyRequests();

        $this->assertDatabaseCount('contact_messages', 3);
    }

    public function test_non_admin_cannot_read_resolve_or_delete_contact_messages(): void
    {
        $this->postJson('/api/v1/contact', $this->payload())->assertCreated();
        $id = DB::table('contact_messages')->value('id');
        $this->actingAs(User::factory()->create());

        $this->getJson('/api/v1/admin/messages')->assertForbidden();
        $this->postJson('/api/v1/admin/messages/'.$id.'/resolve')->assertForbidden();
        $this->deleteJson('/api/v1/admin/messages/'.$id)->assertForbidden();

        $this->assertDatabaseHas('contact_messages', ['id' => $id, 'state' => 'open']);
    }

    public function test_admin_can_read_resolve_and_delete_a_contact_message(): void
    {
        $this->postJson('/api/v1/contact', $this->payload())->assertCreated();
        $id = DB::table('contact_messages')->value('id');
        $admin = User::factory()->create(['is_admin' => true]);
        $this->actingAs($admin);

        $this->getJson('/api/v1/admin/messages?q=visitor')->assertOk()->assertJsonPath('data.0.email', 'visitor@example.com');
        $this->postJson('/api/v1/admin/messages/'.$id.'/resolve')->assertOk()->assertJsonPath('state', 'resolved');

        $this->assertDatabaseHas('contact_messages', ['id' => $id, 'state' => 'resolved']);
        $this->assertDatabaseHas('admin_audit_logs', ['user_id' => $admin->id, 'action' => 'contact.resolved', 'subject' => (string) $id]);

        $this->deleteJson('/api/v1/admin/messages/'.$id)->assertOk()->assertJsonPath('state', 'deleted');
        $this->assertDatabaseCount('contact_messages', 0);
        $this->assertDatabaseHas('admin_audit_logs', ['user_id' => $admin->id, 'action' => 'contact.deleted', 'subject' => (string) $id]);
    }

    public function test_cleanup_removes_messages_older_than_90_days(): void
    {
        $this->freezeTime();
        DB::table('contact_messages')->insert($this->payload() + ['state' => 'open', 'created_at' => now()->subDays(91), 'updated_at' => now()]);
        $this->postJson('/api/v1/contact', $this->payload())->assertCreated();

        $this->artisan('sharing:cleanup')->assertSuccessful();

        $this->assertDatabaseCount('contact_messages', 1);
        $this->assertDatabaseHas('contact_messages', ['created_at' => now()->toDateTimeString()]);
    }
}
