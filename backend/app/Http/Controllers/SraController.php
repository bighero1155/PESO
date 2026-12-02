<?php

namespace App\Http\Controllers;

/** Public SRA (Special Recruitment Activity) pre-registration: /api/sra/*. Ready for when the SRA page is migrated. */
class SraController extends EventRegistrationController
{
    protected function kind(): string
    {
        return 'sra';
    }
}