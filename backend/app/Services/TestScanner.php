<?php

namespace App\Services;

// A controllable automated-test fixture. The provider never binds this in production/local.
class TestScanner implements Scanner
{
    public function scan(string $path): bool
    {
        if (! app()->environment('testing')) {
            throw new \LogicException('Test scanner forbidden outside testing.');
        }

        return match (config('sharing.test_scanner_mode')) {
            'clean' => true,'reject' => false,default => throw new \RuntimeException('Test scanner unavailable.'),
        };
    }
}
