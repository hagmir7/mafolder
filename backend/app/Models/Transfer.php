<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Transfer extends Model
{
    use HasUuids;

    protected $guarded = [];

    protected $hidden = ['management_hash', 'password', 'api_request_hash', 'api_idempotency_key'];

    public static function resolveTitle(?string $title, string $filename): string
    {
        $title = trim($title ?? '');
        if ($title === '') {
            $title = basename(str_replace('\\', '/', $filename));
            $title = trim(preg_replace('/[\x00-\x1f\x7f]/u', '_', $title));
        }

        return mb_substr($title !== '' ? $title : 'file', 0, 100);
    }

    protected function casts(): array
    {
        return ['expires_at' => 'datetime', 'upload_deadline' => 'datetime', 'notify' => 'boolean'];
    }

    public function files()
    {
        return $this->hasMany(TransferFile::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function available(): bool
    {
        return $this->state === 'ready' && $this->expires_at->isFuture();
    }
}
