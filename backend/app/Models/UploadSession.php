<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class UploadSession extends Model
{
    use HasUuids;

    protected $guarded = [];

    protected $hidden = ['multipart_id'];

    protected function casts(): array
    {
        return ['expires_at' => 'datetime'];
    }

    public function file()
    {
        return $this->belongsTo(TransferFile::class, 'transfer_file_id');
    }
}
