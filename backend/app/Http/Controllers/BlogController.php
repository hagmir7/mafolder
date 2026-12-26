<?php

namespace App\Http\Controllers;

use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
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
            'excerpt' => $post->excerpt, 'meta_title' => $post->meta_title,
            'meta_description' => $post->meta_description,
            'published_at' => $post->published_at ? Carbon::parse($post->published_at)->toIso8601String() : null,
            'updated_at' => Carbon::parse($post->updated_at)->toIso8601String(),
        ];
        if ($includeContent) {
            $data['content'] = $post->content;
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
            'slug' => ['required', 'string', 'max:120', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', 'not_in:sitemap', Rule::unique('blog_posts', 'slug')->ignore($post?->id)],
            'excerpt' => 'nullable|string|max:320',
            'content' => 'nullable|string|max:100000',
            'meta_title' => 'nullable|string|max:70',
            'meta_description' => 'nullable|string|max:180',
            'is_published' => 'required|boolean',
        ]);
        if ($post?->published_at && $post->slug !== $data['slug']) {
            throw ValidationException::withMessages(['slug' => 'The URL cannot change after an article has been published.']);
        }
        if ($data['is_published']) {
            $request->validate(['excerpt' => 'required|string|min:80|max:320', 'content' => 'required|string|min:100|max:100000']);
        }
        $data['excerpt'] = $data['excerpt'] ?? '';
        $data['content'] = $data['content'] ?? '';
        $data['meta_title'] = $data['meta_title'] ?? null;
        $data['meta_description'] = $data['meta_description'] ?? null;
        $data['published_at'] = $post?->published_at ?? ($data['is_published'] ? now() : null);
        $data['updated_at'] = now();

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
            $id = DB::table('blog_posts')->insertGetId($data + ['author_id' => $request->user()->id, 'created_at' => now()]);
            $this->audit($request, $data['is_published'] ? 'blog.published' : 'blog.draft_created', $id);

            return DB::table('blog_posts')->where('id', $id)->first();
        });

        return response()->json(['data' => $this->present($post, true, true)], 201)->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, int $post): JsonResponse
    {
        $updated = DB::transaction(function () use ($request, $post) {
            $current = DB::table('blog_posts')->where('id', $post)->lockForUpdate()->first();
            abort_unless($current, 404);
            $data = $this->validated($request, $current);
            DB::table('blog_posts')->where('id', $post)->update($data);
            $action = ! $data['is_published'] && $current->is_published ? 'blog.unpublished' : ($data['is_published'] && ! $current->is_published ? 'blog.published' : 'blog.updated');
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
