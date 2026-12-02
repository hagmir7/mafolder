<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Registered;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;

class AuthController extends Controller
{
    public function register(Request $r)
    {
        $d = $r->validate(['name' => 'required|string|max:100', 'email' => 'required|email|max:254|unique:users', 'password' => ['required', 'confirmed', PasswordRule::min(12)]]);
        $user = User::create($d);
        event(new Registered($user));
        Auth::guard('web')->login($user);
        $r->session()->regenerate();

        return response()->json(['user' => $user], 201);
    }

    public function login(Request $r)
    {
        $d = $r->validate(['email' => 'required|email', 'password' => 'required|string']);
        abort_unless(Auth::guard('web')->attempt($d + ['suspended' => false]), 422, 'Invalid credentials.');
        $r->session()->regenerate();

        return ['user' => Auth::guard('web')->user()];
    }

    public function logout(Request $r)
    {
        Auth::guard('web')->logout();
        $r->session()->invalidate();
        $r->session()->regenerateToken();

        return response()->noContent();
    }

    public function me(Request $r): JsonResponse
    {
        $user = Auth::guard('sanctum')->user();
        if (! $user) {
            return response()->json(['user' => null]);
        }
        abort_if($user->suspended, 403, 'Account suspended.');

        return response()->json(['user' => $user, 'storage_bytes' => (int) DB::table('storage_reservations')->where('user_id', $user->id)->whereIn('state', ['reserved', 'committed'])->sum('bytes'), 'quota_bytes' => config('sharing.quota_bytes')]);
    }

    public function profile(Request $r)
    {
        $d = $r->validate(['name' => 'sometimes|required|string|max:100', 'notify_downloads' => 'sometimes|boolean', 'current_password' => 'required_with:password|current_password', 'password' => ['sometimes', 'confirmed', PasswordRule::min(12)]]);
        $u = $r->user();
        foreach (['name', 'notify_downloads', 'password'] as $key) {
            if (array_key_exists($key, $d)) {
                $u->$key = $d[$key];
            }
        } $u->save();
        if (isset($d['password'])) {
            $r->session()->regenerate();
        }

        return ['user' => $u];
    }

    public function forgot(Request $r)
    {
        $r->validate(['email' => 'required|email']);
        Password::sendResetLink($r->only('email'));

        return ['message' => 'If this account exists, a reset link has been sent.'];
    }

    public function reset(Request $r)
    {
        $r->validate(['token' => 'required', 'email' => 'required|email', 'password' => ['required', 'confirmed', PasswordRule::min(12)]]);
        $status = Password::reset($r->only('email', 'password', 'password_confirmation', 'token'), function (User $u, string $password) {
            $u->forceFill(['password' => Hash::make($password), 'remember_token' => Str::random(60)])->save();
            DB::table('sessions')->where('user_id', $u->id)->delete();
            event(new PasswordReset($u));
        });
        abort_unless($status === Password::PASSWORD_RESET, 422, __($status));

        return ['message' => 'Password reset.'];
    }

    public function verify(Request $r, string $id, string $hash)
    {
        abort_unless((string) $r->user()->id === $id && hash_equals(sha1($r->user()->email), $hash), 403);
        if ($r->user()->markEmailAsVerified()) {
            event(new Verified($r->user()));
        }

        return redirect(config('sharing.frontend').'/dashboard?verified=1');
    }

    public function resend(Request $r)
    {
        if (! $r->user()->hasVerifiedEmail()) {
            $r->user()->sendEmailVerificationNotification();
        }

        return ['message' => 'Verification email sent.'];
    }
}
