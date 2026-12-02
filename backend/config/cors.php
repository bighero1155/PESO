<?php

/*
|--------------------------------------------------------------------------
| CORS: which websites may call this API from a browser
|--------------------------------------------------------------------------
| Set CORS_ALLOWED_ORIGINS in .env to your real frontend address(es),
| comma separated, no trailing slash, e.g.
|   CORS_ALLOWED_ORIGINS=https://peso-capiz.vercel.app,https://www.yourdomain.gov.ph
| The default below is only for local development.
*/

return [

    'paths' => ['api/*'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) env('CORS_ALLOWED_ORIGINS', 'https://pesocapiz.vercel.app'))
    ))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    // Lets the browser read the file name of CSV/Excel exports.
    'exposed_headers' => ['Content-Disposition'],

    'max_age' => 3600,

    // The app uses bearer tokens, not cookies.
    'supports_credentials' => false,

];