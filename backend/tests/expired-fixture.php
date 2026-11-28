<?php

use App\Models\Transfer;
use Illuminate\Contracts\Console\Kernel;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! app()->environment('testing')) {
    throw new RuntimeException('Expired fixture only allowed in testing.');
}
$t = Transfer::create(['token' => bin2hex(random_bytes(24)), 'title' => 'Expired test transfer', 'state' => 'ready', 'expires_at' => now()->subDay(), 'upload_deadline' => now()->subDays(2)]);
echo $t->token;
