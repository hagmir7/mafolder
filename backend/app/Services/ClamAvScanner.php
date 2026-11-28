<?php

namespace App\Services;

class ClamAvScanner implements Scanner
{
    public function scan(string $path): bool
    {
        $socket = @stream_socket_client('tcp://'.config('sharing.scanner_host').':'.config('sharing.scanner_port'), $errno, $error, 10);
        if (! $socket) {
            throw new \RuntimeException('Scanner unavailable.');
        }
        stream_set_timeout($socket, 300);
        $file = fopen($path, 'rb');
        try {
            $this->write($socket, "zINSTREAM\0");
            while (! feof($file)) {
                $chunk = fread($file, 65536);
                $this->write($socket, pack('N', strlen($chunk)).$chunk);
            }
            $this->write($socket, pack('N', 0));
            $reply = stream_get_contents($socket);
            if (str_contains($reply, 'FOUND')) {
                return false;
            }
            if (! str_contains($reply, 'OK')) {
                throw new \RuntimeException('Scanner did not confirm a clean result.');
            }

            return true;
        } finally {
            fclose($file);
            fclose($socket);
        }
    }

    private function write($socket, string $bytes): void
    {
        while ($bytes !== '') {
            $n = fwrite($socket, $bytes);
            if (! $n) {
                throw new \RuntimeException('Scanner connection lost.');
            } $bytes = substr($bytes,$n);
        }
    }
}
