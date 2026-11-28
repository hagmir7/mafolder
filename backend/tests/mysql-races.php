<?php

use App\Models\Transfer;
use App\Models\User;
use App\Services\DownloadService;
use App\Services\ObjectStorage;
use App\Services\QuotaService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\Process\Process;

// Destructive only to a deliberately named disposable *_test or *_race database.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (config('database.default') !== 'mysql' || ! preg_match('/_(test|race)$/', config('database.connections.mysql.database'))) {
    throw new RuntimeException('Use MySQL and an isolated database ending _test or _race.');
}
config(['sharing.quota_bytes' => 100, 'sharing.user_bytes' => 100]);
if (($argv[1] ?? '') === 'worker') {
    [$script,$mode,$action,$userId,$transferId,$idempotency,$start] = $argv;
    while (microtime(true) < (float) $start) {
        usleep(10000);
    }
    try {
        if ($action === 'quota') {
            DB::transaction(function () use ($userId) {
                $user = User::findOrFail($userId);
                app(QuotaService::class)->reserve($user, 10);
                $t = Transfer::create(['user_id' => $userId, 'token' => bin2hex(random_bytes(24)), 'title' => 'Race reservation', 'state' => 'uploading', 'expires_at' => now()->addDay(), 'upload_deadline' => now()->addHour()]);
                DB::table('storage_reservations')->insert(['transfer_id' => $t->id, 'user_id' => $userId, 'bytes' => 10, 'state' => 'reserved', 'created_at' => now(), 'updated_at' => now()]);
            }, 5);
        } else {
            $storage = new class extends ObjectStorage
            {
                public function download(string $key, string $name, bool $inline = false, ?string $mime = null): string
                {
                    return 'https://storage.invalid/test-only';
                }
            };
            $t = Transfer::findOrFail($transferId);
            (new DownloadService($storage))->issue($t, $t->files()->first()->id, $idempotency);
        }
        echo 'accepted';
    } catch (HttpException $e) {
        if (! in_array($e->getStatusCode(), [410, 422])) {
            throw $e;
        }echo 'denied';
    }
    exit;
}
Artisan::call('migrate:fresh', ['--force' => true]);
$user = User::factory()->create();
function race(string $action, User $user, ?Transfer $transfer = null, bool $sameKey = false): array
{
    $workers = [];
    $start = microtime(true) + 3;
    $key = (string) Str::uuid();
    for ($i = 0; $i < 16; $i++) {
        $p = new Process([PHP_BINARY, __FILE__, 'worker', $action, (string) $user->id, $transfer?->id ?? '-', $sameKey ? $key : (string) Str::uuid(), (string) $start], base_path());
        $p->setTimeout(30);
        $p->start();
        $workers[] = $p;
    }
    $results = [];
    foreach ($workers as $p) {
        $p->wait();
        if (! $p->isSuccessful()) {
            throw new RuntimeException($p->getErrorOutput().$p->getOutput());
        }$results[] = $p->getOutput();
    }

    return array_count_values($results);
}
$quota = race('quota', $user);
if (($quota['accepted'] ?? 0) !== 10 || (int) DB::table('storage_reservations')->sum('bytes') !== 100) {
    throw new RuntimeException('Quota race exceeded or underused capacity: '.json_encode($quota));
}
function downloadTransfer(int $limit): Transfer
{
    $t = Transfer::create(['token' => bin2hex(random_bytes(24)), 'title' => 'Download race', 'state' => 'ready', 'download_limit' => $limit, 'expires_at' => now()->addDay(), 'upload_deadline' => now()->addHour()]);
    $t->files()->create(['name' => 'test.txt', 'object_key' => 'sealed/'.Str::uuid(), 'state' => 'ready', 'declared_size' => 1, 'verified_size' => 1]);

    return $t;
}
$t = downloadTransfer(5);
$downloads = race('download', $user, $t);
if (($downloads['accepted'] ?? 0) !== 5 || $t->fresh()->download_count !== 5) {
    throw new RuntimeException('Download limit race failed: '.json_encode($downloads));
}
$retry = downloadTransfer(1);
$idempotency = race('download', $user, $retry, true);
if (($idempotency['accepted'] ?? 0) !== 16 || $retry->fresh()->download_count !== 1) {
    throw new RuntimeException('Idempotency race failed: '.json_encode($idempotency));
}
echo json_encode(['quota_16_workers' => $quota, 'download_16_workers' => $downloads, 'same_key_16_workers' => $idempotency, 'result' => 'passed'], JSON_PRETTY_PRINT).PHP_EOL;
