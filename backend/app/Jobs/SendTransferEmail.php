<?php

namespace App\Jobs;

use App\Mail\TransferLinkMail;
use App\Models\TransferEmailDelivery;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\Mail;

class SendTransferEmail implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 60;

    public function __construct(public string $deliveryId) {}

    public function backoff(): array
    {
        return [30, 120];
    }

    public function middleware(): array
    {
        return [(new WithoutOverlapping('transfer-email:'.$this->deliveryId))->releaseAfter(15)->expireAfter(90)];
    }

    /**
     * Execute the job.
     */
    public function handle(): void
    {
        $delivery = TransferEmailDelivery::with('transfer.user')->find($this->deliveryId);
        if (! $delivery || $delivery->state !== 'queued') {
            return;
        }
        $transfer = $delivery->transfer;
        $sender = $transfer?->user;
        if (! $transfer?->available() || ! $sender?->hasVerifiedEmail() || $sender->suspended || $sender->email !== $delivery->sender_email) {
            $delivery->update(['state' => 'cancelled']);

            return;
        }
        Mail::to($delivery->recipient)->send(new TransferLinkMail(
            $transfer->title,
            $sender->name,
            $sender->email,
            rtrim(config('sharing.frontend'), '/').'/t/'.$transfer->token,
            $transfer->expires_at->toIso8601String(),
            (bool) $transfer->password,
        ));
        $delivery->update(['state' => 'sent']);
    }

    public function failed(?\Throwable $exception): void
    {
        TransferEmailDelivery::whereKey($this->deliveryId)->where('state', 'queued')->update(['state' => 'failed']);
    }
}
