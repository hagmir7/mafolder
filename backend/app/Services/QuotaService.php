<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class QuotaService
{
    // Caller holds this lock through creation of the reservation.
    public function reserve(?User $user, int $bytes): void
    {
        abort_if($bytes > config($user ? 'sharing.user_bytes' : 'sharing.guest_bytes'), 422, 'Transfer size limit exceeded.');
        if (! $user) {
            return;
        }
        User::whereKey($user->id)->lockForUpdate()->firstOrFail();
        // A locking current read is required even after waiting on the user lock:
        // MySQL REPEATABLE READ may already have a snapshot from an earlier query.
        $used = DB::table('storage_reservations')->where('user_id', $user->id)->whereIn('state', ['reserved', 'committed'])->lockForUpdate()->get(['bytes'])->sum('bytes');
        abort_if($used + $bytes > config('sharing.quota_bytes'), 422, 'Storage quota exceeded.');
    }
}
