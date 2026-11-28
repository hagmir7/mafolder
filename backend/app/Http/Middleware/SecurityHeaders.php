<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class SecurityHeaders
{
    public function handle(Request $r, Closure $next)
    {
        if ($r->user()?->suspended) {
            abort(403, 'Account suspended.');
        }
        $response = $next($r);
        foreach (['X-Content-Type-Options' => 'nosniff', 'Referrer-Policy' => 'no-referrer', 'X-Frame-Options' => 'DENY', 'X-Robots-Tag' => 'noindex, nofollow', 'Cache-Control' => 'private, no-store', 'Content-Security-Policy' => "default-src 'none'; frame-ancestors 'none'"] as $k => $v) {
            $response->headers->set($k, $v);
        }

        return $response;
    }
}
