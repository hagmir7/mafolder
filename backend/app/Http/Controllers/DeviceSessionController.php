<?php

namespace App\Http\Controllers;

use App\Models\Transfer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class DeviceSessionController extends Controller
{
    public function store(): JsonResponse
    {
        $id = (string) Str::uuid();
        $uploadToken = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
        $receiverToken = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
        $expiresAt = now()->addMinutes(10);
        DB::table('device_sessions')->insert(['id' => $id, 'upload_hash' => hash('sha256', $uploadToken), 'receiver_hash' => hash('sha256', $receiverToken), 'expires_at' => $expiresAt, 'created_at' => now(), 'updated_at' => now()]);

        return response()->json(['id' => $id, 'upload_token' => $uploadToken, 'receiver_token' => $receiverToken, 'expires_at' => $expiresAt->toISOString()], 201);
    }

    private function authorizeSession(Request $request, string $id, string $role, bool $lock = false): object
    {
        $query = DB::table('device_sessions')->where('id', $id);
        $session = ($lock ? $query->lockForUpdate() : $query)->first();
        $token = $request->header($role === 'receiver' ? 'X-Receiver-Token' : 'X-Pairing-Token', '');
        abort_unless($session && $token !== '' && hash_equals($session->{$role.'_hash'}, hash('sha256', $token)), 404, 'Connection not found.');
        abort_unless(Carbon::parse($session->expires_at)->isFuture(), 410, 'This phone-to-PC connection has expired.');

        return $session;
    }

    public function inspect(Request $request, string $session): array
    {
        $connection = $this->authorizeSession($request, $session, 'upload');

        return ['state' => $connection->transfer_id ? 'delivered' : 'waiting', 'expires_at' => Carbon::parse($connection->expires_at)->toISOString()];
    }

    public function receive(Request $request, string $session): array
    {
        $connection = $this->authorizeSession($request, $session, 'receiver');
        if (! $connection->transfer_id) {
            return ['state' => 'waiting', 'expires_at' => Carbon::parse($connection->expires_at)->toISOString()];
        }
        $transfer = Transfer::find($connection->transfer_id);
        abort_unless($transfer && in_array($transfer->state, ['processing', 'ready']) && $transfer->expires_at->isFuture(), 410, 'Transfer unavailable.');

        return ['state' => 'received', 'transfer_token' => $transfer->token];
    }

    public function deliver(Request $request, string $session): array
    {
        $data = $request->validate(['transfer_id' => 'required|uuid']);

        return DB::transaction(function () use ($request, $session, $data) {
            $connection = $this->authorizeSession($request, $session, 'upload', true);
            $transfer = Transfer::whereKey($data['transfer_id'])->lockForUpdate()->firstOrFail();
            Gate::authorize('manage', $transfer);
            abort_unless(in_array($transfer->state, ['processing', 'ready']) && $transfer->expires_at->isFuture(), 409, 'Finish uploading before sending to your PC.');
            abort_if($connection->transfer_id && $connection->transfer_id !== $transfer->id, 409, 'This connection has already received a transfer.');
            DB::table('device_sessions')->where('id', $session)->update(['transfer_id' => $transfer->id, 'updated_at' => now()]);

            return ['state' => 'delivered'];
        }, 3);
    }

    public function destroy(Request $request, string $session): Response
    {
        DB::transaction(function () use ($request, $session) {
            $this->authorizeSession($request, $session, 'receiver', true);
            DB::table('device_sessions')->where('id', $session)->delete();
        });

        return response()->noContent();
    }
}
