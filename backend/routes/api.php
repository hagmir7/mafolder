<?php

use App\Http\Controllers\AdminController as Admin;
use App\Http\Controllers\ApiKeyController;
use App\Http\Controllers\AuthController as Auth;
use App\Http\Controllers\BlogAssetController;
use App\Http\Controllers\BlogController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\DeviceSessionController;
use App\Http\Controllers\LocalStorageController;
use App\Http\Controllers\PublicTransferController as PublicTransfer;
use App\Http\Controllers\TransferController as Transfers;
use App\Http\Controllers\TransferEmailController;
use App\Http\Middleware\AuthenticateApiKey;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Support\Facades\Route;

Route::prefix('v1/storage')->middleware([SecurityHeaders::class, 'signed:relative'])->group(function () {
    Route::put('uploads/{file}/{part}', [LocalStorageController::class, 'upload'])->whereUuid('file')->whereNumber('part')->middleware('throttle:sign')->name('local.upload');
    Route::get('download', [LocalStorageController::class, 'download'])->name('local.download');
});

Route::prefix('v1/blog')->middleware(SecurityHeaders::class)->group(function () {
    Route::get('/', [BlogController::class, 'index']);
    Route::get('sitemap', [BlogController::class, 'sitemap']);
    Route::get('assets/{asset}', [BlogAssetController::class, 'show'])->whereUuid('asset')->name('blog.assets.show');
    Route::get('{slug}', [BlogController::class, 'show'])->where('slug', '[a-z0-9]+(?:-[a-z0-9]+)*');
});

Route::prefix('v1')->middleware(['web', SecurityHeaders::class])->group(function () {
    Route::get('capabilities', [Transfers::class, 'capabilities']);
    Route::post('device-sessions', [DeviceSessionController::class, 'store'])->middleware('throttle:pair-create');
    Route::get('device-sessions/{session}/upload', [DeviceSessionController::class, 'inspect'])->whereUuid('session')->middleware('throttle:pair-poll');
    Route::get('device-sessions/{session}', [DeviceSessionController::class, 'receive'])->whereUuid('session')->middleware('throttle:pair-poll');
    Route::post('device-sessions/{session}/deliver', [DeviceSessionController::class, 'deliver'])->whereUuid('session')->middleware('throttle:pair-deliver');
    Route::delete('device-sessions/{session}', [DeviceSessionController::class, 'destroy'])->whereUuid('session')->middleware('throttle:pair-deliver');
    Route::post('contact', [ContactController::class, 'store'])->middleware('throttle:contact');
    Route::post('auth/register', [Auth::class, 'register'])->middleware('throttle:register');
    Route::post('auth/login', [Auth::class, 'login'])->middleware('throttle:login');
    Route::post('auth/forgot-password', [Auth::class, 'forgot'])->middleware('throttle:reset');
    Route::post('auth/reset-password', [Auth::class, 'reset'])->middleware('throttle:reset');
    Route::get('auth/me', [Auth::class, 'me']);
    Route::prefix('api-keys')->middleware(['auth:sanctum', 'verified'])->group(function () {
        Route::get('/', [ApiKeyController::class, 'index']);
        Route::post('/', [ApiKeyController::class, 'store'])->middleware('throttle:api-key-create');
        Route::delete('/{apiKey}', [ApiKeyController::class, 'destroy']);
    });
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('auth/logout', [Auth::class, 'logout']);
        Route::patch('auth/profile', [Auth::class, 'profile']);
        Route::post('auth/verification-notification', [Auth::class, 'resend'])->middleware('throttle:reset');
        Route::get('auth/verify/{id}/{hash}', [Auth::class, 'verify'])->middleware('signed')->name('verification.verify');
        Route::get('transfers', [Transfers::class, 'index']);
        Route::post('transfers/{transfer}/email', [TransferEmailController::class, 'store'])->middleware(['verified', 'throttle:email-transfer']);
        Route::get('transfers/{transfer}/email/{delivery}', [TransferEmailController::class, 'show'])->middleware('verified');
    });
    Route::post('transfers', [Transfers::class, 'store'])->middleware('throttle:create');
    Route::get('transfers/{transfer}', [Transfers::class, 'show']);
    Route::patch('transfers/{transfer}', [Transfers::class, 'update']);
    Route::delete('transfers/{transfer}', [Transfers::class, 'destroy']);
    Route::get('transfers/{transfer}/activity', [Transfers::class, 'activity']);
    Route::post('transfers/{transfer}/finalize', [Transfers::class, 'finalize']);
    Route::post('transfers/{transfer}/files/{file}/{action}', [Transfers::class, 'upload'])->whereIn('action', ['init', 'sign', 'parts', 'complete', 'abort'])->middleware('throttle:sign');
    Route::get('public/{token}', [PublicTransfer::class, 'show'])->middleware('throttle:public');
    Route::post('public/{token}/unlock', [PublicTransfer::class, 'unlock'])->middleware('throttle:password');
    Route::post('public/{token}/downloads/{target}', [PublicTransfer::class, 'download'])->middleware('throttle:download');
    Route::post('public/{token}/previews/{file}', [PublicTransfer::class, 'preview'])->middleware('throttle:download');
    Route::match(['get', 'post'], 'public/{token}/archive', [PublicTransfer::class, 'archive'])->middleware('throttle:download');
    Route::post('public/{token}/reports', [PublicTransfer::class, 'report'])->middleware('throttle:report');
    Route::prefix('admin')->middleware(['auth:sanctum', 'can:admin'])->group(function () {
        Route::post('blog/assets', [BlogAssetController::class, 'store'])->middleware('throttle:60,1');
        Route::get('blog/assets/{asset}', [BlogAssetController::class, 'preview'])->whereUuid('asset')->name('admin.blog.assets.preview');
        Route::get('blog', [BlogController::class, 'adminIndex']);
        Route::post('blog', [BlogController::class, 'store']);
        Route::patch('blog/{post}', [BlogController::class, 'update'])->whereNumber('post');
        Route::delete('blog/{post}', [BlogController::class, 'destroy'])->whereNumber('post');
        Route::get('summary', [Admin::class, 'summary']);
        Route::get('users', [Admin::class, 'users']);
        Route::patch('users/{user}', [Admin::class, 'suspend']);
        Route::get('transfers', [Admin::class, 'transfers']);
        Route::post('transfers/{transfer}/revoke', [Admin::class, 'revoke']);
        Route::get('reports', [Admin::class, 'reports']);
        Route::get('messages', [Admin::class, 'messages']);
        Route::post('messages/{message}/resolve', [Admin::class, 'resolveMessage']);
        Route::delete('messages/{message}', [Admin::class, 'deleteMessage']);
        Route::post('reports/{report}/resolve', [Admin::class, 'resolve']);
        Route::get('audit', [Admin::class, 'auditLog']);
    });
});

Route::prefix('developer/v1')->middleware([AuthenticateApiKey::class, SecurityHeaders::class, 'throttle:developer-api'])->group(function () {
    Route::get('usage', [ApiKeyController::class, 'usage']);
    Route::get('capabilities', [Transfers::class, 'capabilities']);
    Route::get('transfers', [Transfers::class, 'index']);
    Route::post('transfers', [Transfers::class, 'store'])->middleware('throttle:create');
    Route::get('transfers/{transfer}', [Transfers::class, 'show']);
    Route::patch('transfers/{transfer}', [Transfers::class, 'update']);
    Route::delete('transfers/{transfer}', [Transfers::class, 'destroy']);
    Route::get('transfers/{transfer}/activity', [Transfers::class, 'activity']);
    Route::post('transfers/{transfer}/finalize', [Transfers::class, 'finalize']);
    Route::post('transfers/{transfer}/files/{file}/{action}', [Transfers::class, 'upload'])->whereIn('action', ['init', 'sign', 'parts', 'complete', 'abort'])->middleware('throttle:sign');
});
