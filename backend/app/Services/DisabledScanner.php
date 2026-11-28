<?php

namespace App\Services;

class DisabledScanner implements Scanner
{
    public function scan(string $path): bool
    {
        throw new \LogicException('Malware scanning is disabled. Do not report an unscanned file as clean.');
    }
}
