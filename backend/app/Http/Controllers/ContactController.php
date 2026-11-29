<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ContactController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:100',
            'email' => 'required|email|max:254',
            'topic' => 'required|in:support,privacy,copyright,abuse,feedback',
            'message' => 'required|string|min:20|max:5000',
        ]);
        DB::table('contact_messages')->insert($data + ['state' => 'open', 'created_at' => now(), 'updated_at' => now()]);

        return response()->json(['message' => 'Your message has been received by the MaFolder support inbox.'], 201);
    }
}
