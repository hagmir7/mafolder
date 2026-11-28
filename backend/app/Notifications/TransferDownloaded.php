<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class TransferDownloaded extends Notification
{
    public function __construct(public string $title) {}

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        return (new MailMessage)->subject('A download was authorized')->line('A recipient requested a download from “'.$this->title.'”.')->line('This confirms download authorization, not delivery of all file bytes.');
    }
}
