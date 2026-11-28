<?php

namespace App\Logging;

use Monolog\LogRecord;

class RedactSecrets
{
    public function __invoke($logger): void
    {
        $logger->pushProcessor(function (LogRecord $record) {
            // Do not serialize exception/request objects: SDK errors may contain presigned URLs.
            $safe = [];
            foreach ($record->context as $k => $v) {
                if (in_array($k, ['job', 'attempt', 'transfer_id', 'file_id']) && is_scalar($v)) {
                    $safe[$k] = $v;
                }
            }
            $message = preg_replace('~https?://[^\s]+~', '[redacted-url]', $record->message);
            $message = preg_replace('/[a-f0-9]{48,}/i', '[redacted-token]', $message);

            return $record->with(message: $message, context: $safe, extra: []);
        });
    }
}
