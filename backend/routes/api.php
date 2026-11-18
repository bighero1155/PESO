<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Auth;
use App\Http\Controllers\UserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\JobApplicationController;
use App\Http\Controllers\JobPostingController;
use App\Http\Controllers\CdspScheduleController;
use App\Http\Controllers\OtpController;
use App\Http\Controllers\JobApplicantController;
use App\Http\Controllers\JobAdminController;
use App\Http\Controllers\ApplicantAdminController;
use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\EnsureRole;

// ── Auth ──────────────────────────────────────────────────────────────────────
// Employers: password -> token. (Administrators are refused here.)
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

// Admin: password (+ Turnstile) -> emailed code -> token
Route::post('/admin/login', [AuthController::class, 'adminLogin'])->middleware('throttle:5,1');
Route::post('/login/verify-otp', [AuthController::class, 'verifyLoginOtp'])->middleware('throttle:10,1');
Route::post('/login/resend-otp', [AuthController::class, 'resendLoginOtp'])->middleware('throttle:6,1');

// Employer registration + verification for old unverified accounts.
// Both need an OTP token with scope "employer-register" (from /api/otp/verify).
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/email/verify-otp', [AuthController::class, 'verifyEmailOtp'])->middleware('throttle:6,1');

// ── Public ────────────────────────────────────────────────────────────────────
Route::get('/public/users/{user_id}', [UserController::class, 'publicProfile']);

Route::get('/config', function () {
    return response()->json(['apiBaseUrl' => config('app.url') . '/api']);
});

// Open positions for applicants (no employer emails)
Route::get('/jobs', [JobAdminController::class, 'publicIndex']);

// CDSP Schedules — public read + public submit
Route::get('/cdsp-schedules', [CdspScheduleController::class, 'index']);
Route::get('/cdsp-schedules/{id}', [CdspScheduleController::class, 'show']);
Route::post('/cdsp-schedules', [CdspScheduleController::class, 'store']);

// ── Shared email OTP (Turnstile + code, sent through the Apps Script relay) ───
Route::post('/otp/send', [OtpController::class, 'send'])->middleware('throttle:10,1');
Route::post('/otp/verify', [OtpController::class, 'verify'])->middleware('throttle:20,1');

// Applicants: no account. Every endpoint needs the OTP token (scope "jobs").
Route::prefix('jobs')->middleware('throttle:10,1')->group(function () {
    Route::post('/apply',          [JobApplicantController::class, 'apply']);
    Route::post('/add-positions',  [JobApplicantController::class, 'addPositions']);
    Route::post('/update-details', [JobApplicantController::class, 'updateDetails']);
});

// ── Logged in (employer or admin) ─────────────────────────────────────────────
Route::middleware(['auth:sanctum', EnsureRole::class . ':employer,admin'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    Route::get('/user-role', function () {
        return response()->json(['role' => Auth::user()->role]);
    });

    Route::get('/users/{user_id}', [UserController::class, 'show']);
    Route::put('/users/{user_id}', [UserController::class, 'update']);

    // ── Employer job postings (old feature) ───────────────────────────────────
    Route::get('/job-postings', [JobPostingController::class, 'index']);
    Route::post('/job-postings', [JobPostingController::class, 'store']);
    Route::get('/job-postings/{job_id}', [JobPostingController::class, 'show']);
    Route::put('/job-postings/{job_id}', [JobPostingController::class, 'update']);
    Route::delete('/job-postings/{job_id}', [JobPostingController::class, 'destroy']);
    Route::get('/job-postings/{job_id}/applications', [JobApplicationController::class, 'index']);
    Route::patch('/applications/{application_id}/status', [JobApplicationController::class, 'updateStatus']);

    // ── Admin only ────────────────────────────────────────────────────────────
    Route::middleware(EnsureAdmin::class)->group(function () {
        // Users
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::delete('/users/{user_id}', [UserController::class, 'destroy']);

        // Jobs (the applicant-facing job list)
        Route::prefix('admin/jobs')->group(function () {
            Route::get('/',               [JobAdminController::class, 'index']);
            Route::get('/companies',      [JobAdminController::class, 'companies']);
            Route::post('/',              [JobAdminController::class, 'store']);
            Route::post('/add-positions', [JobAdminController::class, 'addPositions']);
            Route::put('/{id}',           [JobAdminController::class, 'update']);
            Route::patch('/{id}/active',  [JobAdminController::class, 'setActive']);
        });

        // Applicants + referrals (Referral&Placement replacement)
        Route::prefix('admin/applicants')->group(function () {
            Route::get('/stats',  [ApplicantAdminController::class, 'stats']);
            Route::get('/export', [ApplicantAdminController::class, 'export'])->middleware('throttle:10,1');
            Route::get('/',       [ApplicantAdminController::class, 'index']);
            Route::get('/{id}',   [ApplicantAdminController::class, 'show'])->whereNumber('id');
        });
        Route::post('/admin/applications/{id}/retry-referral', [ApplicantAdminController::class, 'retryReferral'])
            ->whereNumber('id')->middleware('throttle:20,1');

        // CDSP schedules — admin actions
        Route::get('/cdsp-schedules-pending', [CdspScheduleController::class, 'pending']);
        Route::post('/cdsp-schedules/{id}/approve', [CdspScheduleController::class, 'approve']);
        Route::post('/cdsp-schedules/{id}/reject', [CdspScheduleController::class, 'reject']);
        Route::put('/cdsp-schedules/{id}', [CdspScheduleController::class, 'update']);
        Route::delete('/cdsp-schedules/{id}', [CdspScheduleController::class, 'destroy']);
    });
});