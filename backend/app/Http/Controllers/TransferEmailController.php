<?php

namespace App\Http\Controllers;

use App\Jobs\SendTransferEmail;
use App\Models\Transfer;
use App\Models\TransferEmailDelivery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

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
            }

            return $delivery;
        }, 3);

        if ($delivery->state === 'queued') {
            try {
                SendTransferEmail::dispatchSync($delivery->id);
            } catch (\Throwable $error) {
                $delivery->update(['state' => 'failed']);
                Log::warning('Transfer email send failed.', ['delivery_id' => $delivery->id, 'exception_type' => get_class($error)]);

                return response()->json(['message' => 'The email server could not accept your message. Please retry.', 'id' => $delivery->id, 'to' => $delivery->recipient, 'state' => 'failed'], 503);
            }
        }
        $delivery->refresh();
        abort_if($delivery->state === 'cancelled', 409, 'The transfer or sender account is no longer available for email delivery.');

        return response()->json(['id' => $delivery->id, 'to' => $delivery->recipient, 'state' => $delivery->state], $delivery->state === 'sent' ? 200 : 202);
    }

    public function show(Request $request, Transfer $transfer, TransferEmailDelivery $delivery): JsonResponse
    {
        abort_unless((int) $transfer->user_id === (int) $request->user()->id && $delivery->transfer_id === $transfer->id, 403);

        return response()->json(['id' => $delivery->id, 'to' => $delivery->recipient, 'state' => $delivery->state]);
    }
}
