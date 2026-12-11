<?php

namespace App\Services;

class ArchiveNames
{
    private array $used = [];

    public function unique(string $name, ?string $relativePath = null): string
    {
        $name = basename(str_replace('\\', '/', $name));
        $name = preg_replace('/[\x00-\x1f\x7f]/u', '_', $name);
        if (in_array($name, ['', '.', '..'])) {
            $name = 'file';
        }
        $directory = '';
        if ($relativePath && ! preg_match('/[\\\\:\x00-\x1f\x7f]/u', $relativePath) && ! array_intersect(explode('/', $relativePath), ['', '.', '..'])) {
            $parent = dirname($relativePath);
            $directory = $parent === '.' ? '' : $parent.'/';
        }
        $candidate = $directory.$name;
        $i = 2;
        while (isset($this->used[strtolower($candidate)])) {
            $ext = pathinfo($name, PATHINFO_EXTENSION);
            $base = pathinfo($name, PATHINFO_FILENAME);
            $candidate = $directory.$base.' ('.$i++.')'.($ext ? '.'.$ext : '');
        }
        $this->used[strtolower($candidate)] = true;

        return $candidate;
    }
}
