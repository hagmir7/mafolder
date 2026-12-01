<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TransferEmailDelivery extends Model
{
    use HasUuids;

    protected $guarded = [];

    public function transfer(): BelongsTo
    {
        return $this->belongsTo(Transfer::class);
    }
}
