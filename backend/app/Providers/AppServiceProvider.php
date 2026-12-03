<?php

namespace App\Providers;

use App\Mail\RelayTransport;
use App\Services\RelayMailer;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // MAIL_MAILER=relay sends Laravel's emails through the Apps Script relay (HTTPS),
        // for hosts that block SMTP such as Render's free plan.
        Mail::extend('relay', fn () => new RelayTransport($this->app->make(RelayMailer::class)));
    }
}
