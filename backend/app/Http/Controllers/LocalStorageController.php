<?php

namespace App\Http\Controllers;

use App\Models\TransferFile;
use App\Services\LocalUploads;
use App\Services\ObjectStorage;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

class LocalStorageController extends Controller
{
    public function upload(Request $request, TransferFile $file, int $part, LocalUploads $uploads): Response
    {
        abort_unless(config('filesystems.default') === 'local', 404);
        $etag = $uploads->receive($request, $file, $part);

        return response('', 200, ['ETag' => $etag, 'Cache-Control' => 'private, no-store']);
    }

    public function download(Request $request, ObjectStorage $storage): BinaryFileResponse
    {
        abort_unless($storage->local(), 404);
        $data = $request->validate(['key' => 'required|string|max:250', 'name' => 'required|string|max:255', 'inline' => 'required|boolean', 'mime' => 'required|string|max:100']);
        abort_unless(preg_match('#^(sealed/[a-f0-9]{64}|previews/[a-f0-9-]{36}\.png|archives/[a-f0-9-]{36}\.zip)$#D', $data['key']), 404);
        abort_unless($storage->disk()->exists($data['key']), 404);
        $inline = $request->boolean('inline') && str_starts_with($data['key'], 'previews/') && $data['mime'] === 'image/png';
        $response = response()->file($storage->disk()->path($data['key']), ['Content-Type' => $inline ? 'image/png' : 'application/octet-stream', 'Cache-Control' => 'private, no-store']);
        $name = basename(str_replace('\\', '/', $data['name']));
        $name = preg_replace('/[\x00-\x1f\x7f]/u', '_', $name);
        $fallback = preg_replace('/[^a-zA-Z0-9._-]/', '_', $name);
        $response->setContentDisposition($inline ? 'inline' : 'attachment', $name ?: 'file', $fallback ?: 'file');

        return $response;
    }
}
