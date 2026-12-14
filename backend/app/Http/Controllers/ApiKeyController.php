<?php

namespace App\Http\Controllers;

use App\Models\ApiKey;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ApiKeyController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => ApiKey::where('user_id', $request->user()->id)->latest()->get()->map->summary()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => 'required|string|max:80']);
        $token = 'mf_live_'.bin2hex(random_bytes(32));
        $key = DB::transaction(function () use ($request, $data, $token): ApiKey {
            User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            abort_if(ApiKey::where('user_id', $request->user()->id)->whereNull('revoked_at')->count() >= 5, 422, 'You can have up to 5 active API keys. Revoke a key before creating another.');

            return ApiKey::create(['user_id' => $request->user()->id, 'name' => $data['name'], 'token_hash' => hash('sha256', $token), 'prefix' => substr($token, 0, 16), 'limit_bytes' => 10000000000]);
        }, 3);

        return response()->json(['data' => $key->summary(), 'key' => $token], 201);
    }

    public function destroy(Request $request, ApiKey $apiKey): JsonResponse
    {
        abort_unless($apiKey->user_id === $request->user()->id, 404);
        ApiKey::whereKey($apiKey->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);

        return response()->json(['message' => 'API key revoked.']);
    }

    public function usage(Request $request): JsonResponse
    {
        return response()->json(['data' => $request->attributes->get('api_key')->summary()]);
    }
}
