<?php

namespace App\Http\Controllers;

use App\Jobs\SendTransferEmail;
use App\Models\Transfer;
use App\Models\TransferEmailDelivery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TransferEmailController extends Controller
{
    public function store(Request $request, Transfer $transfer): JsonResponse
    {
        abort_unless((int) $transfer->user_id === (int) $request->user()->id, 403);
        $data = $request->validate(['to' => 'required|email:rfc|max:254', 'from' => 'prohibited']);
        $recipient = strtolower($data['to']);
        $delivery = DB::transaction(function () use ($request, $transfer, $recipient) {
            $locked = Transfer::whereKey($transfer->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->available(), 409, 'Wait until this transfer is ready before sending it by email.');
            $delivery = TransferEmailDelivery::firstOrCreate(
                ['transfer_id' => $locked->id, 'recipient' => $recipient],
                ['sender_email' => $request->user()->email, 'state' => 'queued'],
            );
            if ($delivery->wasRecentlyCreated || $delivery->state === 'failed') {
                $delivery->update(['state' => 'queued', 'sender_email' => $request->user()->email]);
                SendTransferEmail::dispatch($delivery->id)->afterCommit();
            }

            return $delivery;
        }, 3);

        return response()->json(['id' => $delivery->id, 'to' => $delivery->recipient, 'state' => $delivery->state], 202);
    }

    public function show(Request $request, Transfer $transfer, TransferEmailDelivery $delivery): JsonResponse
    {
        abort_unless((int) $transfer->user_id === (int) $request->user()->id && $delivery->transfer_id === $transfer->id, 403);

        return response()->json(['id' => $delivery->id, 'to' => $delivery->recipient, 'state' => $delivery->state]);
    }
}
