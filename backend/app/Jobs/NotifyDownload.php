<?php

namespace App\Jobs;

use App\Models\Transfer;
use App\Notifications\TransferDownloaded;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class NotifyDownload implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public string $transferId) {}

    public function handle(): void
    {
        $t = Transfer::with('user')->find($this->transferId);
        if ($t?->user?->notify_downloads && $t->notify) {
            $t->user->notify(new TransferDownloaded($t->title));
        }
    }
}
