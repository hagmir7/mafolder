<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use JsonException;

class BlogAssets
{
    public function resolve(string $id, ?string $kind, ?int $postId, ?int $userId, bool $lock = false): object
    {
        $query = DB::table('blog_assets')->where('id', $id);
        if ($lock) {
            $query->lockForUpdate();
        }
        $asset = Str::isUuid($id) ? $query->first() : null;
        $permitted = $asset && (($postId && (int) $asset->post_id === $postId) || ($asset->post_id === null && (int) $asset->uploaded_by === $userId && $userId));
        if (! $permitted || ($kind && $asset->kind !== $kind)) {
            throw ValidationException::withMessages(['content' => 'An attachment is unavailable or belongs to a different article. Upload it again.']);
        }

        return $asset;
    }

    /** @return list<string> */
    public function ids(string $content, string $format): array
    {
        if ($format !== 'tiptap') {
            return [];
        }
        try {
            $document = json_decode($content, true, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return [];
        }
        $ids = [];
        $walk = function ($node, int $depth = 0) use (&$walk, &$ids): void {
            if (! is_array($node) || $depth > 20) {
                return;
            }
            if (in_array($node['type'] ?? '', ['image', 'attachment'], true)) {
                $id = $node['attrs']['assetId'] ?? '';
                if (is_string($id) && Str::isUuid($id)) {
                    $ids[$id] = true;
                }
            }
            foreach ($node['content'] ?? [] as $child) {
                $walk($child, $depth + 1);
            }
        };
        $walk($document);

        return array_keys($ids);
    }

    public function attach(int $postId, string $content, string $format, int $userId): void
    {
        $ids = $this->ids($content, $format);
        if (count($ids) > 50) {
            throw ValidationException::withMessages(['content' => 'Use at most 50 images or files in one article.']);
        }
        foreach ($ids as $id) {
            $this->resolve($id, null, $postId, $userId, true);
            DB::table('blog_assets')->where('id', $id)->update(['post_id' => $postId, 'updated_at' => now()]);
        }
    }

    public function published(object $asset): bool
    {
        if (! $asset->post_id) {
            return false;
        }
        $post = DB::table('blog_posts')->where('id', $asset->post_id)->where('is_published', true)->whereNotNull('published_at')->where('published_at', '<=', now())->first();

        return $post && in_array($asset->id, $this->ids($post->content, $post->content_format), true);
    }

    public function cleanup(): int
    {
        $removed = 0;
        DB::table('blog_assets')->where('created_at', '<', now()->subDay())->orderBy('id')->chunkById(100, function ($assets) use (&$removed) {
            foreach ($assets as $asset) {
                DB::transaction(function () use ($asset, &$removed) {
                    $current = DB::table('blog_assets')->where('id', $asset->id)->lockForUpdate()->first();
                    if (! $current) {
                        return;
                    }
                    $post = $current->post_id ? DB::table('blog_posts')->find($current->post_id) : null;
                    if ($post && in_array($current->id, $this->ids($post->content, $post->content_format), true)) {
                        return;
                    }
                    if (! Storage::disk('local')->delete($current->path)) {
                        throw new \RuntimeException('Unable to remove unused blog attachment.');
                    }
                    DB::table('blog_assets')->where('id', $current->id)->delete();
                    $removed++;
                });
            }
        }, 'id');

        return $removed;
    }
}
