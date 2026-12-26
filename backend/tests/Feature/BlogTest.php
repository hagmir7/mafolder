<?php

namespace Tests\Feature;

use App\Models\BlogPost;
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
            'title' => 'How to share project files',
            'excerpt' => str_repeat('A practical guide to sharing your project files privately. ', 2),
            'content' => "## Prepare your files\n\n".str_repeat('Keep your original files and share the recipient link with people you trust. ', 3),
            'content_format' => 'plain', 'is_published' => false,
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

    public function test_slugs_are_generated_by_the_package_and_remain_stable(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $first = $this->postJson('/api/v1/admin/blog', $this->payload(['is_published' => true]))->assertCreated()->json('data');
        $second = $this->postJson('/api/v1/admin/blog', $this->payload())->assertCreated()->json('data');
        $this->assertSame('how-to-share-project-files', $first['slug']);
        $this->assertNotSame($first['slug'], $second['slug']);
        $this->assertMatchesRegularExpression('/^how-to-share-project-files-[0-9]+$/', $second['slug']);
        $this->patchJson('/api/v1/admin/blog/'.$first['id'], $this->payload(['title' => 'A completely new title', 'slug' => '../not-allowed', 'is_published' => true]))
            ->assertOk()->assertJsonPath('data.slug', $first['slug']);
        $this->getJson('/api/v1/blog/'.$first['slug'])->assertOk();
        $this->postJson('/api/v1/admin/blog', $this->payload(['title' => 'Sitemap']))->assertCreated()->assertJsonPath('data.slug', 'sitemap-article');
        $this->postJson('/api/v1/admin/blog', $this->payload(['title' => 'Caf'.mb_chr(233).' project files']))->assertCreated()->assertJsonPath('data.slug', 'cafe-project-files');
        $fallback = $this->postJson('/api/v1/admin/blog', $this->payload(['title' => str_repeat(mb_chr(128193), 3)]))->assertCreated()->json('data.slug');
        $this->assertMatchesRegularExpression('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $fallback);
    }

    public function test_title_and_excerpt_always_supply_seo_fields(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $post = $this->postJson('/api/v1/admin/blog', $this->payload(['is_published' => true, 'meta_title' => 'Ignored custom title', 'meta_description' => 'Ignored description']))->assertCreated()->json('data');
        DB::table('blog_posts')->where('id', $post['id'])->update(['meta_title' => 'Legacy SEO override', 'meta_description' => 'Legacy description']);
        $this->getJson('/api/v1/blog/'.$post['slug'])->assertJsonPath('data.meta_title', $post['title'])->assertJsonPath('data.meta_description', $post['excerpt']);
    }

    private function richContent(array $changes = []): array
    {
        return array_replace($this->payload(), [
            'content_format' => 'tiptap',
            'content' => json_encode(['type' => 'doc', 'content' => [
                ['type' => 'heading', 'attrs' => ['level' => 2], 'content' => [['type' => 'text', 'text' => 'A useful heading']]],
                ['type' => 'paragraph', 'attrs' => ['textAlign' => 'center', 'onclick' => 'alert(1)'], 'content' => [
                    ['type' => 'text', 'text' => str_repeat('Keep your project files organized and share links with care. ', 3), 'marks' => [['type' => 'bold'], ['type' => 'italic']]],
                    ['type' => 'text', 'text' => 'Read the guide', 'marks' => [['type' => 'link', 'attrs' => ['href' => 'https://mafolder.com/how-it-works', 'onclick' => 'alert(1)']]]],
                ]],
            ]], JSON_THROW_ON_ERROR),
        ], $changes);
    }

    public function test_rich_content_keeps_supported_formatting_and_discards_extra_attributes(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $post = $this->postJson('/api/v1/admin/blog', $this->richContent(['is_published' => true]))->assertCreated()->json('data');
        $this->assertSame('tiptap', $post['content_format']);
        $document = json_decode($post['content'], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame('heading', $document['content'][0]['type']);
        $this->assertSame('bold', $document['content'][1]['content'][0]['marks'][0]['type']);
        $this->assertSame('center', $document['content'][1]['attrs']['textAlign']);
        $this->assertStringNotContainsString('onclick', $post['content']);
        $this->getJson('/api/v1/blog/'.$post['slug'])->assertJsonPath('data.content_format', 'tiptap');
    }

    public function test_empty_or_unsafe_rich_documents_cannot_be_published(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        foreach (['javascript:alert(1)', 'data:text/html,evil', '//evil.test/path', '/\evil.test'] as $url) {
            $document = ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => str_repeat('Text ', 30), 'marks' => [['type' => 'link', 'attrs' => ['href' => $url]]]]]]]];
            $this->postJson('/api/v1/admin/blog', $this->richContent(['content' => json_encode($document), 'is_published' => true]))->assertUnprocessable()->assertJsonValidationErrors('content');
        }
        foreach (['{broken', '{"type":"script"}', '{"type":"doc","content":[{"type":"paragraph"}]}'] as $content) {
            $this->postJson('/api/v1/admin/blog', $this->richContent(['content' => $content, 'is_published' => true]))->assertUnprocessable()->assertJsonValidationErrors('content');
        }
        $deep = ['type' => 'paragraph'];
        for ($index = 0; $index < 25; $index++) {
            $deep = ['type' => 'blockquote', 'content' => [$deep]];
        }
        $this->postJson('/api/v1/admin/blog', $this->richContent(['content' => json_encode(['type' => 'doc', 'content' => [$deep]])]))->assertUnprocessable();
        $this->assertDatabaseCount('blog_posts', 0);
    }

    public function test_legacy_plain_articles_remain_readable_and_can_be_upgraded(): void
    {
        $post = BlogPost::factory()->create(['title' => 'Legacy article', 'is_published' => true, 'published_at' => now(), 'content' => $this->payload()['content']]);
        $this->getJson('/api/v1/blog/'.$post->slug)->assertOk()->assertJsonPath('data.content_format', 'plain');
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $this->patchJson('/api/v1/admin/blog/'.$post->id, $this->richContent(['is_published' => true]))->assertOk()->assertJsonPath('data.slug', $post->slug)->assertJsonPath('data.content_format', 'tiptap');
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
