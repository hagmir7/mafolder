<?php

namespace App\Http\Controllers;

use App\Models\BlogPost;
use App\Services\BlogAssets;
use App\Services\BlogDocument;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BlogController extends Controller
{
    private function published(): Builder
    {
        return DB::table('blog_posts')->where('is_published', true)
            ->whereNotNull('published_at')->where('published_at', '<=', now());
    }

    private function present(object $post, bool $includeContent = false, bool $admin = false): array
    {
        $data = [
            'id' => $post->id, 'title' => $post->title, 'slug' => $post->slug,
            'excerpt' => $post->excerpt, 'meta_title' => $post->title,
            'meta_description' => $post->excerpt,
            'published_at' => $post->published_at ? Carbon::parse($post->published_at)->toIso8601String() : null,
            'updated_at' => Carbon::parse($post->updated_at)->toIso8601String(),
        ];
        if ($includeContent) {
            $data['content'] = $post->content;
            $data['content_format'] = $post->content_format;
        }
        if ($admin) {
            $data['is_published'] = (bool) $post->is_published;
        }

        return $data;
    }

    public function index(Request $request): JsonResponse
    {
        $request->validate(['page' => 'sometimes|integer|min:1|max:100000']);
        $posts = $this->published()->orderByDesc('published_at')->orderByDesc('id')->paginate(12)
            ->through(fn ($post) => $this->present($post));

        return response()->json($posts)->header('Cache-Control', 'no-store');
    }

    public function show(string $slug): JsonResponse
    {
        $post = $this->published()->where('slug', $slug)->first();
        abort_unless($post, 404);

        return response()->json(['data' => $this->present($post, true)])->header('Cache-Control', 'no-store');
    }

    public function sitemap(): JsonResponse
    {
        $posts = $this->published()->select('slug', 'updated_at')->orderBy('id')->limit(50000)->get();

        return response()->json(['data' => $posts])->header('Cache-Control', 'no-store');
    }

    public function adminIndex(Request $request): JsonResponse
    {
        $request->validate(['page' => 'sometimes|integer|min:1|max:100000']);
        $posts = DB::table('blog_posts')->orderByDesc('id')->paginate(20)
            ->through(fn ($post) => $this->present($post, true, true));

        return response()->json($posts)->header('Cache-Control', 'private, no-store');
    }

    private function validated(Request $request, ?object $post = null): array
    {
        $data = $request->validate([
            'title' => 'required|string|min:3|max:160',
            'excerpt' => 'nullable|string|max:320',
            'content' => 'nullable|string|max:100000',
            'content_format' => 'sometimes|required|in:plain,tiptap',
            'is_published' => 'required|boolean',
        ]);
        if ($data['is_published']) {
            $request->validate(['excerpt' => 'required|string|min:80|max:320']);
        }
        $data['excerpt'] = $data['excerpt'] ?? '';
        $data['content'] = $data['content'] ?? '';
        $data['content_format'] = $data['content_format'] ?? $post?->content_format ?? 'plain';
        $document = app(BlogDocument::class)->normalize($data['content'], $data['content_format'], $post?->id, $request->user()->id);
        if ($data['is_published'] && mb_strlen(trim(preg_replace('/\s+/u', ' ', $document['text']))) < 100) {
            throw ValidationException::withMessages(['content' => 'Write at least 100 characters of article text before publishing.']);
        }
        $data['content'] = $document['content'];
        $data['published_at'] = $post?->published_at ?? ($data['is_published'] ? now() : null);

        return $data;
    }

    private function audit(Request $request, string $action, int $id): void
    {
        DB::table('admin_audit_logs')->insert([
            'user_id' => $request->user()->id, 'action' => $action, 'subject' => (string) $id,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $post = DB::transaction(function () use ($request, $data) {
            $created = BlogPost::create($data + ['author_id' => $request->user()->id]);
            $id = $created->id;
            app(BlogAssets::class)->attach($id, $data['content'], $data['content_format'], $request->user()->id);
            $this->audit($request, $data['is_published'] ? 'blog.published' : 'blog.draft_created', $id);

            return DB::table('blog_posts')->where('id', $id)->first();
        });

        return response()->json(['data' => $this->present($post, true, true)], 201)->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, int $post): JsonResponse
    {
        $updated = DB::transaction(function () use ($request, $post) {
            $current = BlogPost::query()->whereKey($post)->lockForUpdate()->first();
            abort_unless($current, 404);
            $data = $this->validated($request, $current);
            $wasPublished = $current->is_published;
            $current->fill($data)->save();
            app(BlogAssets::class)->attach($post, $data['content'], $data['content_format'], $request->user()->id);
            $action = ! $data['is_published'] && $wasPublished ? 'blog.unpublished' : ($data['is_published'] && ! $wasPublished ? 'blog.published' : 'blog.updated');
            $this->audit($request, $action, $post);

            return DB::table('blog_posts')->where('id', $post)->first();
        });

        return response()->json(['data' => $this->present($updated, true, true)])->header('Cache-Control', 'private, no-store');
    }

    public function destroy(Request $request, int $post): JsonResponse
    {
        DB::transaction(function () use ($request, $post) {
            abort_unless(DB::table('blog_posts')->where('id', $post)->delete(), 404);
            $this->audit($request, 'blog.deleted', $post);
        });

        return response()->json(null, 204);
    }
}
