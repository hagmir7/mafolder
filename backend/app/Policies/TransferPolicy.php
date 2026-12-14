<?php

namespace App\Policies;

use App\Models\Transfer;
use App\Models\User;

class TransferPolicy
{
    public function manage(?User $user, Transfer $transfer): bool
    {
        if ($user?->suspended) {
            return false;
        }
        if ($key = request()->attributes->get('api_key')) {
            return $transfer->api_key_id === $key->id && $transfer->user_id === $user?->id;
        }
        if ($transfer->user_id) {
            return $user && ($user->id === $transfer->user_id || $user->is_admin);
        }
        $token = request()->header('X-Management-Token', '');

        return ($user?->is_admin ?? false) || ($token !== '' && hash_equals($transfer->management_hash ?? '', hash('sha256', $token)));
    }
}
