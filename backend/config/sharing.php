<?php

return [
    'malware_scanning_enabled' => (bool) env('MALWARE_SCANNING_ENABLED', false),
    'test_scanner_mode' => env('TEST_SCANNER_MODE'),
    'frontend' => env('FRONTEND_URL', 'http://localhost:3000'),
    'guest_bytes' => (int) env('GUEST_TRANSFER_BYTES', 2 * 1024 ** 3),
    'user_bytes' => (int) env('USER_TRANSFER_BYTES', 10 * 1024 ** 3),
    'quota_bytes' => (int) env('USER_QUOTA_BYTES', 20 * 1024 ** 3),
    'file_bytes' => (int) env('SCANNER_MAX_FILE_BYTES', 1900 * 1024 ** 2),
    'guest_files' => 20, 'user_files' => 100, 'max_days' => 30,
    'chunk_bytes' => (int) env('UPLOAD_CHUNK_BYTES', env('FILESYSTEM_DISK', 'local') === 'local' ? 8 * 1024 ** 2 : 16 * 1024 ** 2),
    'multipart_threshold' => (int) env('UPLOAD_MULTIPART_THRESHOLD', env('FILESYSTEM_DISK', 'local') === 'local' ? 8 * 1024 ** 2 : 32 * 1024 ** 2),
    'url_seconds' => 120, 'upload_hours' => 6,
    'archive_bytes' => (int) env('ARCHIVE_MAX_BYTES', 10 * 1024 ** 3),
    'archive_sync_bytes' => (int) env('ARCHIVE_SYNC_MAX_BYTES', 32 * 1024 ** 2),
    'temp_bytes' => (int) env('TEMP_MAX_BYTES', 24 * 1024 ** 3),
    'event_days' => 30,
    'job_timeout' => (int) env('SHARING_JOB_TIMEOUT', env('FILESYSTEM_DISK', 'local') === 'local' ? 240 : 7200),
    'scanner_host' => env('CLAMAV_HOST', 'clamav'), 'scanner_port' => 3310,
    'preview_origin' => env('PREVIEW_ORIGIN', 'http://localhost:9000'),
    'blocked_extensions' => ['exe', 'com', 'bat', 'cmd', 'scr', 'msi', 'ps1'],
];
