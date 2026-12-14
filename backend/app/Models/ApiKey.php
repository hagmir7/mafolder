<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ApiKey extends Model
{
    protected $guarded = [];

    protected $attributes = ['used_bytes' => 0, 'limit_bytes' => 10000000000];

    protected $hidden = ['token_hash'];

    protected function casts(): array
    {
        return ['limit_bytes' => 'integer', 'used_bytes' => 'integer', 'last_used_at' => 'datetime', 'revoked_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function summary(): array
    {
        return ['id' => $this->id, 'name' => $this->name, 'prefix' => $this->prefix,
            'limit_bytes' => $this->limit_bytes, 'used_bytes' => $this->used_bytes,
            'remaining_bytes' => max(0, $this->limit_bytes - $this->used_bytes),
            'created_at' => $this->created_at, 'last_used_at' => $this->last_used_at, 'revoked_at' => $this->revoked_at];
    }
}
