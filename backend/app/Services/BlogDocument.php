<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;
use JsonException;

class BlogDocument
{
    private int $nodes = 0;

    private ?int $postId = null;

    private ?int $userId = null;

    private array $assets = [];

    /** @return array{content: string, text: string} */
    public function normalize(string $content, string $format, ?int $postId = null, ?int $userId = null): array
    {
        if ($format === 'plain') {
            return ['content' => $content, 'text' => trim($content)];
        }
        try {
            $document = json_decode($content, true, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            $this->invalid('The rich-text document is invalid. Please review the article.');
        }
        if (! is_array($document) || ($document['type'] ?? null) !== 'doc') {
            $this->invalid('The rich-text document must contain an article.');
        }
        $this->nodes = 0;
        $this->postId = $postId;
        $this->userId = $userId;
        $this->assets = [];
        $document = $this->node($document, 0);

        return ['content' => json_encode($document, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), 'text' => trim($this->text($document))];
    }

    private function invalid(string $message): never
    {
        throw ValidationException::withMessages(['content' => $message]);
    }

    private function node(array $input, int $depth): array
    {
        if (++$this->nodes > 5000 || $depth > 20) {
            $this->invalid('The article has too much nested formatting. Please simplify it.');
        }
        $blocks = ['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock', 'horizontalRule', 'image', 'attachment'];
        $children = [
            'doc' => [...$blocks, 'table'], 'paragraph' => ['text', 'hardBreak'], 'heading' => ['text', 'hardBreak'],
            'bulletList' => ['listItem'], 'orderedList' => ['listItem'], 'listItem' => $blocks,
            'blockquote' => $blocks, 'codeBlock' => ['text'], 'text' => [], 'hardBreak' => [], 'horizontalRule' => [],
            'image' => [], 'attachment' => [], 'table' => ['tableRow'],
            'tableRow' => ['tableCell', 'tableHeader'], 'tableCell' => $blocks, 'tableHeader' => $blocks,
        ];
        $type = $input['type'] ?? '';
        if (! is_string($type) || ! array_key_exists($type, $children)) {
            $this->invalid('The article contains unsupported formatting.');
        }
        $node = ['type' => $type];
        if ($type === 'text') {
            if (! is_string($input['text'] ?? null) || $input['text'] === '') {
                $this->invalid('The article contains invalid text.');
            }
            $node['text'] = $input['text'];
            if (isset($input['marks'])) {
                if (! is_array($input['marks']) || ! array_is_list($input['marks']) || count($input['marks']) > 7) {
                    $this->invalid('The article contains invalid text formatting.');
                }
                $node['marks'] = array_map(fn ($mark) => $this->mark($mark), $input['marks']);
            }
        }
        if (in_array($type, ['paragraph', 'heading'], true)) {
            $align = $input['attrs']['textAlign'] ?? null;
            if (in_array($align, ['left', 'center', 'right', 'justify'], true)) {
                $node['attrs']['textAlign'] = $align;
            }
        }
        if ($type === 'heading') {
            $node['attrs']['level'] = ($input['attrs']['level'] ?? 2) === 3 ? 3 : 2;
        }
        if ($type === 'orderedList') {
            $node['attrs']['start'] = max(1, min(100000, (int) ($input['attrs']['start'] ?? 1)));
        }
        if (in_array($type, ['image', 'attachment'], true)) {
            $id = $input['attrs']['assetId'] ?? null;
            if (! is_string($id)) {
                $this->invalid('Upload images and files using the editor attachment controls.');
            }
            $kind = $type === 'image' ? 'image' : 'file';
            $asset = $this->assets[$id] ??= app(BlogAssets::class)->resolve($id, $kind, $this->postId, $this->userId);
            if ($asset->kind !== $kind) {
                $this->invalid('The attachment type does not match this content block.');
            }
            $node['attrs'] = ['assetId' => $asset->id, 'name' => $asset->name, 'size' => (int) $asset->size];
            if ($type === 'image') {
                $alt = $input['attrs']['alt'] ?? '';
                $node['attrs'] += ['alt' => is_string($alt) ? mb_substr($alt, 0, 500) : '', 'width' => $asset->width, 'height' => $asset->height];
            }
        }
        if (in_array($type, ['tableCell', 'tableHeader'], true)) {
            foreach (['colspan' => 20, 'rowspan' => 50] as $attribute => $maximum) {
                $span = $input['attrs'][$attribute] ?? 1;
                if (! is_int($span) || $span < 1 || $span > $maximum) {
                    $this->invalid('Use tables with at most 20 columns and 50 rows.');
                }
                $node['attrs'][$attribute] = $span;
            }
        }
        if (isset($input['content'])) {
            if (! is_array($input['content']) || ! array_is_list($input['content'])) {
                $this->invalid('The article contains an invalid text block.');
            }
            $node['content'] = [];
            foreach ($input['content'] as $child) {
                if (! is_array($child) || ! in_array($child['type'] ?? null, $children[$type], true)) {
                    $this->invalid('The article contains an invalid block structure.');
                }
                $node['content'][] = $this->node($child, $depth + 1);
            }
        }

        if ($type === 'table') {
            $this->table($node);
        }

        return $node;
    }

    private function table(array $node): void
    {
        $rows = $node['content'] ?? [];
        if (count($rows) < 1 || count($rows) > 50) {
            $this->invalid('Use tables with 1 to 50 rows.');
        }
        $grid = [];
        foreach ($rows as $rowIndex => $row) {
            $column = 0;
            foreach ($row['content'] ?? [] as $cell) {
                while (isset($grid[$rowIndex][$column])) {
                    $column++;
                }
                $width = $cell['attrs']['colspan'];
                $height = $cell['attrs']['rowspan'];
                if ($column + $width > 20 || $rowIndex + $height > count($rows)) {
                    $this->invalid('The table has invalid merged cells or exceeds its size limit.');
                }
                for ($y = $rowIndex; $y < $rowIndex + $height; $y++) {
                    for ($x = $column; $x < $column + $width; $x++) {
                        if (isset($grid[$y][$x])) {
                            $this->invalid('The table contains overlapping merged cells.');
                        }
                        $grid[$y][$x] = true;
                    }
                }
                $column += $width;
            }
        }
        $columns = count($grid[0] ?? []);
        foreach (array_keys($rows) as $index) {
            if ($columns === 0 || count($grid[$index] ?? []) !== $columns) {
                $this->invalid('Every table row must have the same number of columns.');
            }
        }
    }

    private function mark(mixed $mark): array
    {
        if (! is_array($mark) || ! in_array($mark['type'] ?? null, ['bold', 'italic', 'underline', 'strike', 'code', 'link'], true)) {
            $this->invalid('The article contains unsupported text formatting.');
        }
        $clean = ['type' => $mark['type']];
        if ($mark['type'] === 'link') {
            $href = $mark['attrs']['href'] ?? '';
            if (! is_string($href) || strlen($href) > 2048 || preg_match('/[\x00-\x20\x7f\\\\]/', $href)) {
                $this->invalid('Use a valid web or email address for article links.');
            }
            $scheme = strtolower(parse_url($href, PHP_URL_SCHEME) ?: '');
            $web = in_array($scheme, ['http', 'https'], true) && filter_var($href, FILTER_VALIDATE_URL) && ! parse_url($href, PHP_URL_USER) && ! parse_url($href, PHP_URL_PASS);
            $email = $scheme === 'mailto' && filter_var(substr($href, 7), FILTER_VALIDATE_EMAIL);
            $relative = str_starts_with($href, '/') && ! str_starts_with($href, '//');
            if (! $web && ! $email && ! $relative) {
                $this->invalid('Only HTTP, HTTPS, email, or site-relative links are supported.');
            }
            $clean['attrs'] = ['href' => $href];
        }

        return $clean;
    }

    private function text(array $node): string
    {
        if ($node['type'] === 'text') {
            return $node['text'];
        }
        if ($node['type'] === 'hardBreak') {
            return "\n";
        }
        $separator = in_array($node['type'], ['paragraph', 'heading', 'codeBlock'], true) ? '' : "\n";

        return implode($separator, array_map(fn ($child) => $this->text($child), $node['content'] ?? []));
    }
}
