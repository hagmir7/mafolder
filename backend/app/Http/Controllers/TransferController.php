<?php

namespace App\Http\Controllers;

use App\Http\Requests\CreateTransferRequest;
use App\Http\Resources\TransferResource;
use App\Jobs\DeleteTransfer;
use App\Jobs\ProcessTransfer;
use App\Models\ApiKey;
use App\Models\Transfer;
use App\Models\TransferFile;
use App\Models\User;
use App\Services\QuotaService;
use App\Services\UploadService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class TransferController extends Controller
{
    public function capabilities(Request $r)
    {
        return ['max_bytes' => config($r->user() ? 'sharing.user_bytes' : 'sharing.guest_bytes'),
            'max_files' => config($r->user() ? 'sharing.user_files' : 'sharing.guest_files'), 'max_file_bytes' => config('sharing.file_bytes'),
            'quota_bytes' => config('sharing.quota_bytes'), 'default_days' => $r->user() ? 7 : 1, 'max_days' => 30,
            'chunk_bytes' => config('sharing.chunk_bytes'), 'multipart_threshold' => config('sharing.multipart_threshold'),
            'malware_scanning_enabled' => config('sharing.malware_scanning_enabled'),
            'unit' => 'GiB = 1,073,741,824 bytes', 'archive_max_bytes' => config('sharing.archive_bytes')];
    }

    public function store(CreateTransferRequest $r, QuotaService $quota)
    {
        $d = $r->validated();
        $d['title'] = Transfer::resolveTitle($d['title'] ?? null, array_values($d['files'])[0]['name']);
        $key = $r->attributes->get('api_key');
        $idempotency = $key ? $r->header('Idempotency-Key') : null;
        abort_if($idempotency !== null && ! preg_match('/^[a-zA-Z0-9_.-]{1,100}$/D', $idempotency), 422, 'Idempotency-Key must contain 1-100 letters, numbers, dots, hyphens, or underscores.');
        $normalize = function (array $value) use (&$normalize): array {
            if (! array_is_list($value)) {
                ksort($value);
            }

            return array_map(fn ($item) => is_array($item) ? $normalize($item) : $item, $value);
        };
        $requestHash = hash_hmac('sha256', json_encode($normalize($d), JSON_THROW_ON_ERROR), (string) config('app.key'));
        $replayed = false;
        $management = bin2hex(random_bytes(32));
        $t = DB::transaction(function () use ($r, $d, $quota, $management, $key, $idempotency, $requestHash, &$replayed) {
            $size = array_sum(array_column($d['files'], 'size'));
            if ($key) {
                User::whereKey($r->user()->id)->lockForUpdate()->firstOrFail();
                $key = ApiKey::whereKey($key->id)->lockForUpdate()->firstOrFail();
                abort_if($key->revoked_at, 401, 'API key has been revoked.');
                if ($idempotency !== null && ($existing = Transfer::where('api_key_id', $key->id)->where('api_idempotency_key', $idempotency)->first())) {
                    abort_unless(hash_equals($existing->api_request_hash, $requestHash), 409, 'Idempotency-Key was already used with a different transfer.');
                    $replayed = true;

                    return $existing;
                }
                abort_if($size > $key->limit_bytes - $key->used_bytes, 403, 'This API key has exhausted its 10 GB lifetime upload allowance.');
                $key->increment('used_bytes', $size);
            }
            $quota->reserve($r->user(), $size);
            $t = Transfer::create(['user_id' => $r->user()?->id, 'api_key_id' => $key?->id, 'api_idempotency_key' => $idempotency, 'api_request_hash' => $key ? $requestHash : null, 'token' => rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '='),
                'management_hash' => $r->user() ? null : hash('sha256', $management), 'title' => $d['title'],
                'message' => $d['message'] ?? null, 'password' => empty($d['password']) ? null : Hash::make($d['password']),
                'expires_at' => now()->addDays($d['days'] ?? ($r->user() ? 7 : 1)),
                'upload_deadline' => now()->addHours(config('sharing.upload_hours')),
                'download_limit' => $d['download_limit'] ?? null, 'notify' => $d['notify'] ?? true]);
            foreach ($d['files'] as $item) {
                $name = basename(str_replace('\\', '/', $item['name']));
                $name = preg_replace('/[\x00-\x1f\x7f]/u', '_', $name);
                $f = $t->files()->create(['name' => $name ?: 'file', 'relative_path' => $item['relative_path'] ?? null, 'object_key' => 'staging/'.Str::uuid(), 'declared_size' => $item['size']]);
                $f->upload()->create(['expires_at' => $t->upload_deadline]);
            }
            DB::table('storage_reservations')->insert(['transfer_id' => $t->id, 'user_id' => $r->user()?->id, 'bytes' => $size, 'state' => 'reserved', 'created_at' => now(), 'updated_at' => now()]);

            return $t;
        }, 3);

        return response()->json(['data' => new TransferResource($t->load('files')), 'management_token' => $r->user() ? null : $management], $replayed ? 200 : 201);
    }

    public function index(Request $r)
    {
        $r->validate(['q' => 'nullable|string|max:150', 'state' => 'nullable|in:uploading,processing,ready,expired,revoked,failed,deleted']);
        $q = Transfer::where('user_id', $r->user()->id)->with('files')->latest();
        if ($key = $r->attributes->get('api_key')) {
            $q->where('api_key_id', $key->id);
        }
        if ($r->filled('q')) {
            $q->where('title', 'like', '%'.$r->q.'%');
        }
        if ($r->state === 'expired') {
            $q->where('expires_at', '<=', now());
        } elseif ($r->filled('state')) {
            $q->where('state', $r->state);
        }

        return TransferResource::collection($q->paginate(15));
    }

    public function show(Transfer $transfer)
    {
        Gate::authorize('manage', $transfer);

        return new TransferResource($transfer->load('files'));
    }

    public function update(Request $r, Transfer $transfer)
    {
        Gate::authorize('manage', $transfer);
        $d = $r->validate(['title' => 'sometimes|nullable|string|max:100', 'message' => 'nullable|string|max:3000', 'password' => 'nullable|string|min:8|max:128', 'days' => 'sometimes|integer|min:1|max:30', 'download_limit' => 'nullable|integer|min:1|max:100000', 'notify' => 'boolean', 'state' => 'sometimes|in:revoked']);
        DB::transaction(function () use ($transfer, $d) {
            $t = Transfer::whereKey($transfer->id)->lockForUpdate()->firstOrFail();
            abort_if(in_array($t->state, ['deleted', 'expired', 'revoked']) || $t->expires_at->isPast(), 409, 'Transfer is closed.');
            if (array_key_exists('title', $d)) {
                $filename = $t->files()->oldest()->orderBy('id')->firstOrFail()->name;
                $d['title'] = Transfer::resolveTitle($d['title'], $filename);
            }
            if (array_key_exists('password', $d)) {
                $d['password'] = $d['password'] ? Hash::make($d['password']) : null;
            }
            if (isset($d['days'])) {
                $d['expires_at'] = now()->addDays($d['days']);
                unset($d['days']);
            }
            $t->update($d);
            if (request()->user()?->is_admin) {
                DB::table('admin_audit_logs')->insert(['user_id' => request()->user()->id, 'action' => 'transfer.updated', 'subject' => $t->id, 'created_at' => now(), 'updated_at' => now()]);
            }
            if (($d['state'] ?? null) === 'revoked') {
                DB::afterCommit(fn () => DeleteTransfer::dispatch($t->id));
            }
        }, 3);

        return new TransferResource($transfer->fresh()->load('files'));
    }

    public function destroy(Transfer $transfer)
    {
        Gate::authorize('manage', $transfer);
        DB::transaction(function () use ($transfer) {
            $t = Transfer::whereKey($transfer->id)->lockForUpdate()->first();
            $t->update(['state' => 'deleted']);
            if (request()->user()?->is_admin) {
                DB::table('admin_audit_logs')->insert(['user_id' => request()->user()->id, 'action' => 'transfer.deleted', 'subject' => $t->id, 'created_at' => now(), 'updated_at' => now()]);
            }
            DB::afterCommit(fn () => DeleteTransfer::dispatch($t->id));
        });

        return response()->noContent();
    }

    public function upload(Request $r, Transfer $transfer, TransferFile $file, string $action, UploadService $service)
    {
        Gate::authorize('manage', $transfer);
        abort_unless($file->transfer_id === $transfer->id, 404);
        $d = $r->validate(['partNumber' => 'sometimes|integer|min:1|max:10000']);

        return $service->operate($file, $action, $d);
    }

    public function finalize(Transfer $transfer)
    {
        Gate::authorize('manage', $transfer);
        DB::transaction(function () use ($transfer) {
            $t = Transfer::whereKey($transfer->id)->lockForUpdate()->first();
            if (in_array($t->state, ['processing', 'ready'])) {
                if ($t->state === 'processing' && ! config('sharing.malware_scanning_enabled')) {
                    DB::afterCommit(fn () => ProcessTransfer::dispatchSync($t->id));
                }

                return;
            }
            abort_unless($t->state === 'uploading' && $t->expires_at->isFuture() && $t->upload_deadline->isFuture(), 409);
            abort_if($t->files()->where('state', '!=', 'uploaded')->exists(), 422, 'All files must finish uploading.');
            $t->update(['state' => 'processing']);
            DB::afterCommit(fn () => config('sharing.malware_scanning_enabled') ? ProcessTransfer::dispatch($t->id) : ProcessTransfer::dispatchSync($t->id));
        }, 3);

        return new TransferResource($transfer->fresh()->load('files'));
    }

    public function activity(Transfer $transfer)
    {
        Gate::authorize('manage', $transfer);

        return DB::table('download_authorizations')->where('transfer_id', $transfer->id)->select('id', 'target', 'created_at')->latest()->paginate(30);
    }
}
