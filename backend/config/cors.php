<?php

return ['paths' => ['api/*', 'sanctum/csrf-cookie'], 'allowed_methods' => ['*'], 'allowed_origins' => [env('FRONTEND_URL', 'http://localhost:3000')], 'allowed_headers' => ['Content-Type', 'Accept', 'X-XSRF-TOKEN', 'X-Requested-With', 'X-Management-Token', 'X-Pairing-Token', 'X-Receiver-Token'], 'exposed_headers' => ['ETag'], 'max_age' => 600, 'supports_credentials' => true];
