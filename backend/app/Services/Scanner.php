<?php

namespace App\Services;

interface Scanner
{
    public function scan(string $path): bool;
}
