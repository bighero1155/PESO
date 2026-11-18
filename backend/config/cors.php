<?php

return [
    'paths' => ['api/*'],

    'allowed_methods' => ['*'],

    // Comma-separated list in .env (see section 4).
    'allowed_origins' => array_values(array_filter(array_map(
        'trim',
        explode(',', env('CORS_ALLOWED_ORIGINS', 'https://pesocapiz.vercel.app'))
    ))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    // Lets the browser read the CSV filename on export downloads.
    'exposed_headers' => ['Content-Disposition'],

    'max_age' => 0,

    // You use Bearer tokens, not cookies.
    'supports_credentials' => false,
];