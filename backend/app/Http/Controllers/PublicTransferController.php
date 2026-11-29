<?php

namespace App\Http\Controllers;

use App\Http\Resources\TransferResource;
use App\Jobs\BuildArchive;
use App\Models\Transfer;
use App\Services\DownloadService;
use App\Services\ObjectStorage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class PublicTransferController extends Controller
{
    private function find(string $token): Transfer
    {
        return Transfer::where('token', $token)->firstOrFail();
    }

    private function access(Request $r, Transfer $t): void
    {
        abort_unless($t->available(), 410, 'Transfer unavailable or still processing.');
        $this->passwordAccess($r, $t);
    }

    private function passwordAccess(Request $r, Transfer $t): void
    {
        if ($t->password) {
            $grant = $r->session()->get('transfer.'.$t->id);
            abort_unless($grant && $grant['until'] > time() && hash_equals($grant['version'], hash('sha256', $t->password)), 423, 'Password required.');
        }
    }

    public function show(Request $r, string $token)
    {
        $t = $this->find($token);
        if (in_array($t->state, ['revoked', 'deleted', 'failed']) || $t->expires_at->isPast()) {
            return response()->json(['state' => $t->expires_at->isPast() ? 'expired' : $t->state], 410);
        }
        if ($t->state !== 'ready') {
            $this->passwordAccess($r, $t);

            return ['state' => $t->state, 'data' => new TransferResource($t->load('files')), 'delayed' => $t->state === 'processing' && $t->updated_at->lt(now()->subSeconds(90))];
        }
        $this->access($r, $t);

        return new TransferResource($t->load('files'));
    }

    public function unlock(Request $r, string $token)
    {
        $d = $r->validate(['password' => 'required|string|max:128']);
        $t = $this->find($token);
        abort_unless(in_array($t->state, ['uploading', 'processing', 'ready']) && $t->expires_at->isFuture(), 410);
        abort_unless($t->password && Hash::check($d['password'], $t->password), 422, 'Incorrect password.');
        $r->session()->put('transfer.'.$t->id, ['until' => time() + 900, 'version' => hash('sha256', $t->password)]);

        return ['unlocked' => true];
    }

    public function download(Request $r, string $token, string $target, DownloadService $service)
    {
        $r->validate(['idempotency_key' => 'required|uuid']);
        $t = $this->find($token);
        $this->access($r, $t);

        return $service->issue($t, $target, $r->idempotency_key, fn ($locked) => $this->access($r, $locked));
    }

    public function preview(Request $r, string $token, string $file, ObjectStorage $storage)
    {
        $t = $this->find($token);
        $this->access($r, $t);
        $f = $t->files()->whereKey($file)->where('state', 'ready')->firstOrFail();
        // Only re-encoded image derivatives can be embedded in the app origin.
        if ($f->preview_key) {
            return ['url' => $storage->download($f->preview_key, 'preview.png', true, 'image/png'), 'mime' => 'image/png'];
        }
        abort_if($storage->local(), 415, 'Only image previews are available with local storage. Download this file to open it.');
        abort_unless(in_array($f->mime, ['application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'video/mp4', 'video/webm']), 415, 'Preview unavailable.');
        // Original media is opened only on an isolated storage origin, never framed by the application.
        $url = $storage->download($f->object_key, $f->name, true, $f->mime);
        abort_unless(parse_url($url, PHP_URL_HOST) === parse_url(config('sharing.preview_origin'), PHP_URL_HOST), 503, 'Isolated preview origin not configured.');

        return ['url' => $url, 'mime' => $f->mime, 'isolated' => true];
    }

    public function archive(Request $r, string $token, ObjectStorage $storage)
    {
        $t = $this->find($token);
        $this->access($r, $t);

        $inline = false;
        DB::transaction(function () use ($t, $r, $storage, &$inline) {
            $locked = Transfer::whereKey($t->id)->lockForUpdate()->firstOrFail();
            $this->access($r, $locked);
            $a = DB::table('archives')->where('transfer_id', $t->id)->first();
            $stale = $a?->state === 'generating' && now()->subSeconds(max(300, config('sharing.job_timeout')) + 100)->gt($a->updated_at);
            if ($r->isMethod('post') && $a?->state !== 'ready') {
                abort_unless(class_exists(\ZipArchive::class), 503, 'ZIP downloads are unavailable. Please contact support to enable the PHP ZIP extension.');
                $size = $t->files()->sum('verified_size');
                abort_if($size > config('sharing.archive_bytes'), 422, 'Transfer exceeds archive size limit.');
                $inline = $storage->local() && config('sharing.archive_sync_bytes') > 0 && $size <= config('sharing.archive_sync_bytes') && ($a?->state !== 'generating' || $stale);
            }
            if ($r->isMethod('post') && (! $a || $a->state === 'failed' || $stale)) {
                if (! $a) {
                    DB::table('archives')->insert(['id' => Str::uuid(), 'transfer_id' => $t->id, 'state' => 'queued', 'created_at' => now(), 'updated_at' => now()]);
                } else {
                    DB::table('archives')->where('id', $a->id)->update(['state' => 'queued', 'updated_at' => now()]);
                }
                if (! $inline) {
                    DB::afterCommit(fn () => BuildArchive::dispatch($t->id));
                }
            } elseif ($r->isMethod('post') && ! $inline && $a?->state === 'queued' && now()->subSeconds(90)->gt($a->updated_at)) {
                DB::table('archives')->where('id', $a->id)->update(['updated_at' => now()]);
                DB::afterCommit(fn () => BuildArchive::dispatch($t->id));
            }
        });
        if ($inline) {
            try {
                BuildArchive::dispatchSync($t->id);
            } catch (\Throwable $e) {
                report($e);
                abort(503, 'ZIP preparation failed. Please retry or download the files individually.');
            }
        }
        $a = DB::table('archives')->where('transfer_id', $t->id)->first();

        return ['state' => $a?->state ?? 'not_requested', 'delayed' => $a && in_array($a->state, ['queued', 'generating']) && now()->subSeconds(90)->gt($a->updated_at)];
    }

    public function report(Request $r, string $token)
    {
        $d = $r->validate(['reason' => 'required|string|min:10|max:3000', 'email' => 'nullable|email|max:254']);
        $t = $this->find($token);
        DB::table('abuse_reports')->insert($d + ['transfer_id' => $t->id, 'state' => 'open', 'created_at' => now(), 'updated_at' => now()]);

        return response()->json(['received' => true], 201);
    }
}
