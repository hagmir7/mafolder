<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class BlogTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $changes = []): array
    {
        return array_replace([
            'title' => 'How to share project files', 'slug' => 'share-project-files',
            'excerpt' => str_repeat('A practical guide to sharing your project files privately. ', 2),
            'content' => "## Prepare your files\n\n".str_repeat('Keep your original files and share the recipient link with people you trust. ', 3),
            'meta_title' => 'Sharing project files', 'meta_description' => null, 'is_published' => false,
        ], $changes);
    }

    public function test_guests_members_and_suspended_admins_cannot_manage_posts(): void
    {
        $this->getJson('/api/v1/admin/blog')->assertUnauthorized();
        $this->postJson('/api/v1/admin/blog', $this->payload(['is_published' => true]))->assertUnauthorized();
        foreach ([['is_admin' => false], ['is_admin' => true, 'suspended' => true]] as $state) {
            $this->actingAs(User::factory()->create($state));
            $this->getJson('/api/v1/admin/blog')->assertForbidden();
            $this->postJson('/api/v1/admin/blog', $this->payload(['is_published' => true]))->assertForbidden();
            $this->patchJson('/api/v1/admin/blog/1', $this->payload())->assertForbidden();
            $this->deleteJson('/api/v1/admin/blog/1')->assertForbidden();
        }
        $this->assertDatabaseCount('blog_posts', 0);
    }

    public function test_drafts_are_private_and_only_published_content_is_public(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $this->actingAs($admin);
        $draft = $this->postJson('/api/v1/admin/blog', $this->payload())->assertCreated()->json('data');
        $this->getJson('/api/v1/admin/blog')->assertJsonPath('data.0.is_published', false);
        $this->getJson('/api/v1/blog')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/blog/'.$draft['slug'])->assertNotFound();
        $this->getJson('/api/v1/blog/sitemap')->assertJsonCount(0, 'data');
        $this->patchJson('/api/v1/admin/blog/'.$draft['id'], $this->payload(['is_published' => true]))->assertOk()->assertJsonPath('data.is_published', true);
        $this->getJson('/api/v1/blog')->assertJsonCount(1, 'data')->assertJsonMissingPath('data.0.content')->assertJsonMissingPath('data.0.author_id');
        $this->getJson('/api/v1/blog/'.$draft['slug'])->assertOk()->assertJsonPath('data.content', trim($this->payload()['content']));
        $this->getJson('/api/v1/blog/sitemap')->assertJsonPath('data.0.slug', $draft['slug']);
        $this->assertDatabaseHas('blog_posts', ['author_id' => $admin->id, 'id' => $draft['id']]);
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'blog.published', 'subject' => (string) $draft['id']]);
    }

    public function test_unpublishing_and_deleting_remove_public_access_immediately(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $post = $this->postJson('/api/v1/admin/blog', $this->payload(['is_published' => true]))->assertCreated()->json('data');
        $this->patchJson('/api/v1/admin/blog/'.$post['id'], $this->payload())->assertOk();
        $this->getJson('/api/v1/blog/'.$post['slug'])->assertNotFound();
        $this->getJson('/api/v1/blog')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/blog/sitemap')->assertJsonCount(0, 'data');
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'blog.unpublished']);
        $this->deleteJson('/api/v1/admin/blog/'.$post['id'])->assertNoContent();
        $this->assertDatabaseCount('blog_posts', 0);
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'blog.deleted']);
    }

    public function test_validation_prevents_duplicate_unsafe_or_changed_published_urls(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $post = $this->postJson('/api/v1/admin/blog', $this->payload(['is_published' => true]))->assertCreated()->json('data');
        $this->postJson('/api/v1/admin/blog', $this->payload())->assertUnprocessable()->assertJsonValidationErrors('slug');
        foreach (['../private', 'sitemap', 'Mixed Case', '<script>'] as $slug) {
            $this->postJson('/api/v1/admin/blog', $this->payload(['slug' => $slug]))->assertUnprocessable()->assertJsonValidationErrors('slug');
        }
        $this->patchJson('/api/v1/admin/blog/'.$post['id'], $this->payload(['slug' => 'new-url']))->assertUnprocessable()->assertJsonValidationErrors('slug');
        $this->postJson('/api/v1/admin/blog', $this->payload(['slug' => 'empty-post', 'is_published' => true, 'content' => 'short', 'excerpt' => 'short']))->assertUnprocessable()->assertJsonValidationErrors(['content', 'excerpt']);
        $this->patchJson('/api/v1/admin/blog/999999', $this->payload())->assertNotFound();
        $this->getJson('/api/v1/blog/missing-post')->assertNotFound();
        $this->assertDatabaseCount('blog_posts', 1);
    }

    public function test_draft_can_be_saved_without_body_and_future_dates_stay_private(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $post = $this->postJson('/api/v1/admin/blog', $this->payload(['content' => '', 'excerpt' => '']))->assertCreated()->json('data');
        $this->patchJson('/api/v1/admin/blog/'.$post['id'], $this->payload(['is_published' => true]))->assertOk();
        DB::table('blog_posts')->where('id', $post['id'])->update(['published_at' => now()->addDay()]);
        $this->getJson('/api/v1/blog')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/blog/'.$post['slug'])->assertNotFound();
    }
}
