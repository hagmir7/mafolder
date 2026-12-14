<?php

namespace App\Providers;

use App\Models\Transfer;
use App\Policies\TransferPolicy;
use App\Services\ClamAvScanner;
use App\Services\DisabledScanner;
use App\Services\Scanner;
use App\Services\TestScanner;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(Scanner::class, function ($app): Scanner {
            if (! config('sharing.malware_scanning_enabled')) {
                return new DisabledScanner;
            }

            return $app->environment('testing') && config('sharing.test_scanner_mode') ? new TestScanner : new ClamAvScanner;
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Transfer::class, TransferPolicy::class);
        Gate::define('admin', fn ($user) => $user->is_admin && ! $user->suspended);
        foreach (['login' => 5, 'register' => 3, 'reset' => 3, 'create' => 10, 'sign' => 300, 'public' => 120, 'password' => 5, 'download' => 60, 'report' => 3, 'contact' => 3, 'pair-create' => 5, 'pair-poll' => 300, 'pair-deliver' => 10] as $name => $max) {
            RateLimiter::for($name, fn ($request) => Limit::perMinute($max)->by(($request->user()?->id ?? $request->ip()).':'.$name));
        }
        RateLimiter::for('email-transfer', fn ($request) => [
            Limit::perMinute(5)->by('email-transfer:minute:'.$request->user()->id),
            Limit::perHour(30)->by('email-transfer:hour:'.$request->user()->id),
        ]);
        RateLimiter::for('api-key-create', fn ($request) => Limit::perHour(10)->by('api-key-create:'.$request->user()->id));
        RateLimiter::for('developer-api', fn ($request) => Limit::perMinute(120)->by('developer-api:'.$request->attributes->get('api_key')->id));
        ResetPassword::createUrlUsing(fn ($user, $token) => config('sharing.frontend').'/reset-password?token='.$token.'&email='.rawurlencode($user->email));
    }
}
