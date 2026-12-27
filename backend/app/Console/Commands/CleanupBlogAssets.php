<?php

namespace App\Console\Commands;

use App\Services\BlogAssets;
use Illuminate\Console\Command;

class CleanupBlogAssets extends Command
{
    protected $signature = 'blog:cleanup-assets';

    protected $description = 'Remove unreferenced blog attachments older than 24 hours';

    public function handle(BlogAssets $assets): int
    {
        $this->info('Unused blog attachments removed: '.$assets->cleanup());

        return self::SUCCESS;
    }
}
