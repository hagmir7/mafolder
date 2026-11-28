<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class TransferFile extends Model
{
    use HasUuids;

    protected $guarded = [];

    protected $hidden = ['object_key', 'preview_key'];

    protected function casts(): array
    {
        return ['malware_scanned' => 'boolean'];
    }

    public function transfer()
    {
        return $this->belongsTo(Transfer::class);
    }

    public function upload()
    {
        return $this->hasOne(UploadSession::class);
    }
}
