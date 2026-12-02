<?php

namespace App\Http\Controllers;

/** Public LRA (Local Recruitment Activity) pre-registration: /api/lra/*. */
class LraController extends EventRegistrationController
{
    protected function kind(): string
    {
        return 'lra';
    }
}