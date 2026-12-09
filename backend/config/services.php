<?php

return [

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'resend' => [
        'key' => env('RESEND_KEY'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],
    'apps_script' => [
        'cdsp_url' => env('APPS_SCRIPT_CDSP_URL'),
    ],
    'otp' => [
        'secret' => env('OTP_SECRET'),
        // false = skip the Turnstile check (set true once the widget works)
        'require_turnstile' => env('OTP_REQUIRE_TURNSTILE', false),
    ],
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),   // the same Client ID as VITE_GOOGLE_CLIENT_ID on the frontend
    ],
    'turnstile' => [
        'secret' => env('TURNSTILE_SECRET_KEY'),
    ],
    'relay' => [
        'url'       => env('RELAY_URL'),
        'secret'    => env('RELAY_SECRET'),
        'verify'    => env('RELAY_SSL_VERIFY', true),
        'ca_bundle' => env('RELAY_CA_BUNDLE'),
    ],
];