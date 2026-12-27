<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class BlogAssetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function upload(string $kind = 'image'): array
    {
        $file = $kind === 'image' ? UploadedFile::fake()->image('project.png', 40, 30) : UploadedFile::fake()->create('project-notes.html', 1, 'text/html');

        return $this->postJson('/api/v1/admin/blog/assets', ['kind' => $kind, 'file' => $file])->assertCreated()->json('data');
    }

    private function document(array $nodes = []): string
    {
        return json_encode(['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => str_repeat('Review project files carefully before sharing them. ', 4)]]], ...$nodes,
        ]], JSON_THROW_ON_ERROR);
    }

    private function payload(string $content, bool $published = false): array
    {
        return ['title' => 'Sharing with attachments', 'excerpt' => str_repeat('A guide to sharing useful project attachments with care. ', 2), 'content' => $content, 'content_format' => 'tiptap', 'is_published' => $published];
    }

    public function test_only_active_admins_can_upload_or_preview_assets(): void
    {
        $id = (string) Str::uuid();
        $this->postJson('/api/v1/admin/blog/assets', ['kind' => 'file'])->assertUnauthorized();
        $this->get('/api/v1/admin/blog/assets/'.$id, ['Accept' => 'application/json'])->assertUnauthorized();
        foreach ([['is_admin' => false], ['is_admin' => true, 'suspended' => true]] as $state) {
            $this->actingAs(User::factory()->create($state));
            $this->postJson('/api/v1/admin/blog/assets', ['kind' => 'file'])->assertForbidden();
            $this->getJson('/api/v1/admin/blog/assets/'.$id)->assertForbidden();
        }
        $this->assertDatabaseCount('blog_assets', 0);
    }

    public function test_assets_stay_private_until_published_and_are_hidden_when_unpublished_or_removed(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $image = $this->upload();
        $file = $this->upload('file');
        $this->get('/api/v1/admin/blog/assets/'.$image['id'])->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->getJson('/api/v1/blog/assets/'.$image['id'])->assertNotFound();
        $content = $this->document([
            ['type' => 'image', 'attrs' => ['assetId' => $image['id'], 'src' => 'javascript:alert(1)', 'alt' => 'Project overview']],
            ['type' => 'attachment', 'attrs' => ['assetId' => $file['id'], 'name' => 'forged-name.txt']],
        ]);
        $post = $this->postJson('/api/v1/admin/blog', $this->payload($content))->assertCreated()->json('data');
        $this->assertStringNotContainsString('javascript:', $post['content']);
        $this->assertStringNotContainsString('forged-name', $post['content']);
        $this->getJson('/api/v1/blog/assets/'.$image['id'])->assertNotFound();
        $this->patchJson('/api/v1/admin/blog/'.$post['id'], $this->payload($content, true))->assertOk();
        $this->get('/api/v1/blog/assets/'.$image['id'])->assertOk()->assertHeader('Content-Type', 'image/png')->assertHeader('Cache-Control', 'no-store, private');
        $download = $this->get('/api/v1/blog/assets/'.$file['id'])->assertOk()->assertHeader('Content-Type', 'application/octet-stream');
        $this->assertStringContainsString('attachment;', $download->headers->get('Content-Disposition'));
        $this->patchJson('/api/v1/admin/blog/'.$post['id'], $this->payload($content))->assertOk();
        $this->getJson('/api/v1/blog/assets/'.$image['id'])->assertNotFound();
        $this->getJson('/api/v1/blog/assets/'.$file['id'])->assertNotFound();
        $this->patchJson('/api/v1/admin/blog/'.$post['id'], $this->payload($this->document(), true))->assertOk();
        $this->getJson('/api/v1/blog/assets/'.$image['id'])->assertNotFound();
    }

    public function test_assets_cannot_be_taken_from_another_admin_or_article_or_used_as_the_wrong_type(): void
    {
        $first = User::factory()->create(['is_admin' => true]);
        $this->actingAs($first);
        $image = $this->upload();
        $content = $this->document([['type' => 'image', 'attrs' => ['assetId' => $image['id'], 'alt' => 'Project']]]);
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $this->postJson('/api/v1/admin/blog', $this->payload($content))->assertUnprocessable()->assertJsonValidationErrors('content');
        $this->actingAs($first);
        $post = $this->postJson('/api/v1/admin/blog', $this->payload($content))->assertCreated()->json('data');
        $this->postJson('/api/v1/admin/blog', $this->payload($content))->assertUnprocessable();
        $wrongType = $this->document([['type' => 'attachment', 'attrs' => ['assetId' => $image['id']]]]);
        $this->patchJson('/api/v1/admin/blog/'.$post['id'], $this->payload($wrongType))->assertUnprocessable();
        $this->assertDatabaseCount('blog_posts', 1);
    }

    public function test_upload_validation_rejects_svg_and_oversized_files_and_images(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $this->postJson('/api/v1/admin/blog/assets', ['kind' => 'image', 'file' => UploadedFile::fake()->createWithContent('unsafe.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')])->assertUnprocessable();
        $this->postJson('/api/v1/admin/blog/assets', ['kind' => 'image', 'file' => UploadedFile::fake()->image('large.png')->size(10241)])->assertUnprocessable();
        $this->postJson('/api/v1/admin/blog/assets', ['kind' => 'file', 'file' => UploadedFile::fake()->create('large.bin', 25601)])->assertUnprocessable();
        $this->postJson('/api/v1/admin/blog/assets', ['kind' => 'file', 'file' => UploadedFile::fake()->create('empty.txt', 0)])->assertUnprocessable();
        $this->assertDatabaseCount('blog_assets', 0);
    }

    public function test_tables_support_headers_and_spans_but_reject_invalid_structure(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $cell = ['type' => 'tableCell', 'content' => [['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'Value']]]]];
        $header = ['type' => 'tableHeader', 'attrs' => ['colspan' => 2], 'content' => [['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'Project details']]]]];
        $table = ['type' => 'table', 'content' => [['type' => 'tableRow', 'content' => [$header]], ['type' => 'tableRow', 'content' => [$cell, $cell]]]];
        $post = $this->postJson('/api/v1/admin/blog', $this->payload($this->document([$table]), true))->assertCreated()->json('data');
        $this->assertStringContainsString('"colspan":2', $post['content']);
        $table['content'][0]['content'][0]['attrs']['colspan'] = 99;
        $this->postJson('/api/v1/admin/blog', $this->payload($this->document([$table]), true))->assertUnprocessable();
        $table['content'][0]['content'][0]['attrs']['colspan'] = 1;
        $this->postJson('/api/v1/admin/blog', $this->payload($this->document([$table]), true))->assertUnprocessable();
    }

    public function test_cleanup_removes_unused_assets_but_keeps_referenced_draft_and_published_media(): void
    {
        $this->freezeTime();
        $this->actingAs(User::factory()->create(['is_admin' => true]));
        $unused = $this->upload();
        $kept = $this->upload();
        $deleted = $this->upload('file');
        $this->postJson('/api/v1/admin/blog', $this->payload($this->document([['type' => 'image', 'attrs' => ['assetId' => $kept['id']]]])))->assertCreated();
        $post = $this->postJson('/api/v1/admin/blog', $this->payload($this->document([['type' => 'attachment', 'attrs' => ['assetId' => $deleted['id']]]]), true))->assertCreated()->json('data');
        $this->deleteJson('/api/v1/admin/blog/'.$post['id'])->assertNoContent();
        $this->getJson('/api/v1/blog/assets/'.$deleted['id'])->assertNotFound();
        $this->travel(25)->hours();
        $this->artisan('blog:cleanup-assets')->assertSuccessful();
        $this->assertDatabaseMissing('blog_assets', ['id' => $unused['id']]);
        $this->assertDatabaseMissing('blog_assets', ['id' => $deleted['id']]);
        $this->assertDatabaseHas('blog_assets', ['id' => $kept['id']]);
        Storage::disk('local')->assertMissing('blog-assets/'.$unused['id']);
        Storage::disk('local')->assertExists('blog-assets/'.$kept['id']);
    }
}
