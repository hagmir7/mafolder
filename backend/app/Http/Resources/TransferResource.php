<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class TransferResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id, 'token' => $this->token, 'share_url' => rtrim(config('sharing.frontend'), '/').'/t/'.$this->token, 'title' => $this->title, 'message' => $this->message,
            'state' => $this->expires_at->isPast() && ! in_array($this->state, ['deleted', 'revoked']) ? 'expired' : $this->state,
            'expires_at' => $this->expires_at, 'created_at' => $this->created_at,
            'protected' => (bool) $this->password, 'download_limit' => $this->download_limit,
            'download_count' => $this->download_count, 'notify' => $this->notify,
            'malware_scanning_enabled' => config('sharing.malware_scanning_enabled'),
            'files' => $this->whenLoaded('files', fn () => $this->files->map(fn ($f) => [
                'id' => $f->id, 'name' => $f->name, 'relative_path' => $f->relative_path, 'size' => $f->verified_size ?? $f->declared_size, 'state' => $f->state, 'mime' => $f->mime,
                'preview' => (bool) $f->preview_key,
                'malware_scanned' => $f->malware_scanned,
            ])),
        ];
    }
}
