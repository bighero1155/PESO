<?php

namespace App\Http\Controllers;

/** Public Job Fair pre-registration: /api/jobfairs/*. All the logic is in EventRegistrationController. */
class JobFairController extends EventRegistrationController
{
    protected function kind(): string
    {
        return 'fair';
    }
}