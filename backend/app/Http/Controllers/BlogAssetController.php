<?php

namespace App\Http\Controllers;

use App\Services\BlogAssets;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class BlogAssetController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $request->validate(['kind' => 'required|in:image,file']);
        $kind = $request->string('kind')->toString();
        $rules = $kind === 'image' ? ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:10240', 'dimensions:max_width=8000,max_height=8000'] : ['required', 'file', 'max:25600'];
        $request->validate(['file' => $rules]);
        $file = $request->file('file');
        if ($file->getSize() === 0) {
            throw ValidationException::withMessages(['file' => 'Choose a non-empty file.']);
        }
        $id = (string) Str::uuid();
        $name = Str::limit(basename(str_replace('\\', '/', $file->getClientOriginalName())), 240, '');
        $name = preg_replace('/[\x00-\x1f\x7f]/u', '', $name) ?: 'attachment';
        $dimensions = $kind === 'image' ? getimagesize($file->getRealPath()) : null;
        $path = Storage::disk('local')->putFileAs('blog-assets', $file, $id);
        try {
            DB::table('blog_assets')->insert([
                'id' => $id, 'post_id' => null, 'uploaded_by' => $request->user()->id,
                'kind' => $kind, 'path' => $path, 'name' => $name, 'mime' => $file->getMimeType() ?: 'application/octet-stream',
                'size' => $file->getSize(), 'width' => $dimensions ? $dimensions[0] : null,
                'height' => $dimensions ? $dimensions[1] : null, 'created_at' => now(), 'updated_at' => now(),
            ]);
        } catch (\Throwable $error) {
            Storage::disk('local')->delete($path);
            throw $error;
        }

        return response()->json(['data' => ['id' => $id, 'kind' => $kind, 'name' => $name, 'size' => $file->getSize(), 'width' => $dimensions ? $dimensions[0] : null, 'height' => $dimensions ? $dimensions[1] : null]], 201)->header('Cache-Control', 'private, no-store');
    }

    public function show(string $asset): BinaryFileResponse
    {
        $row = DB::table('blog_assets')->where('id', $asset)->first();
        abort_unless($row && app(BlogAssets::class)->published($row), 404);

        return $this->serve($row);
    }

    public function preview(string $asset): BinaryFileResponse
    {
        $row = DB::table('blog_assets')->where('id', $asset)->first();
        abort_unless($row, 404);

        return $this->serve($row);
    }

    private function serve(object $asset): BinaryFileResponse
    {
        abort_unless(Storage::disk('local')->exists($asset->path), 404);
        $image = $asset->kind === 'image';
        $response = response()->file(Storage::disk('local')->path($asset->path), [
            'Content-Type' => $image ? $asset->mime : 'application/octet-stream',
            'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
        $response->setContentDisposition($image ? 'inline' : 'attachment', $asset->name, $image ? 'image' : 'attachment');

        return $response;
    }
}
