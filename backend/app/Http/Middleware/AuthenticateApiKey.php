<?php

namespace App\Http\Middleware;

use App\Models\ApiKey;
use Closure;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateApiKey implements AuthenticatesRequests
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        abort_unless(is_string($token) && preg_match('/^mf_live_[a-f0-9]{64}$/D', $token), 401, 'A valid Bearer API key is required.');
        $key = ApiKey::with('user')->where('token_hash', hash('sha256', $token))->whereNull('revoked_at')->first();
        abort_unless($key && $key->user, 401, 'API key is invalid or revoked.');
        $user = $key->user;
        abort_if($user->suspended, 403, 'Account suspended.');
        abort_unless($user->hasVerifiedEmail(), 403, 'Verify your email before using the API.');
        $request->attributes->set('api_key', $key);
        $request->setUserResolver(fn () => $user);
        Auth::guard('web')->setUser($user);
        if (! $key->last_used_at || $key->last_used_at->lt(now()->subMinute())) {
            $key->update(['last_used_at' => now()]);
        }
        $response = $next($request);
        $key->refresh();
        $response->headers->set('X-API-Quota-Limit', (string) $key->limit_bytes);
        $response->headers->set('X-API-Quota-Used', (string) $key->used_bytes);
        $response->headers->set('X-API-Quota-Remaining', (string) max(0, $key->limit_bytes - $key->used_bytes));

        return $response;
    }
}
