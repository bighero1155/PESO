<?php

use App\Http\Controllers\AdminEmployerController;
use App\Http\Controllers\AdminEventController;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\UserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CdspScheduleController;
use App\Http\Controllers\OtpController;
use App\Http\Controllers\JobApplicantController;
use App\Http\Controllers\JobFairController;
use App\Http\Controllers\JobAdminController;
use App\Http\Controllers\ApplicantAdminController;
use App\Http\Controllers\ApplicantEditController;
use App\Http\Controllers\EmployerAuthController;
use App\Http\Controllers\EmployerDocumentController;
use App\Http\Controllers\EmployerController;
use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\EnsureRole;

// ── Admin sign-in: password (+ Turnstile) -> emailed code -> token ────────────
Route::post('/admin/login', [AuthController::class, 'adminLogin'])->middleware('throttle:5,1');
Route::post('/login/verify-otp', [AuthController::class, 'verifyLoginOtp'])->middleware('throttle:10,1');
Route::post('/login/resend-otp', [AuthController::class, 'resendLoginOtp'])->middleware('throttle:6,1');

// ── Employers ─────────────────────────────────────────────────────────────────
Route::prefix('employer')->group(function () {
    // No token needed
    Route::post('/register/send-code', [EmployerAuthController::class, 'sendRegisterCode'])->middleware('throttle:6,1');
    Route::post('/register',           [EmployerAuthController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/login',              [EmployerAuthController::class, 'login'])->middleware('throttle:10,1');
    Route::post('/login/verify',       [EmployerAuthController::class, 'verifyLogin'])->middleware('throttle:10,1');
    Route::post('/login/resend',       [EmployerAuthController::class, 'resendLogin'])->middleware('throttle:6,1');
    Route::post('/password/forgot',    [EmployerAuthController::class, 'forgot'])->middleware('throttle:6,1');
    Route::post('/password/reset',     [EmployerAuthController::class, 'reset'])->middleware('throttle:10,1');

    // Pending / rejected / approved (limited or full token): documents + status only
    Route::middleware(['auth:sanctum', 'employer:account'])->group(function () {
        Route::get('/account',    [EmployerDocumentController::class, 'account']);
        Route::post('/documents', [EmployerDocumentController::class, 'store'])->middleware('throttle:20,1');
        Route::post('/logout',    [EmployerAuthController::class, 'logout']);
    });

    // Approved employers only (full token), checked against the database on every request
    Route::middleware(['auth:sanctum', 'employer:approved'])->group(function () {
        Route::get('/dashboard', [EmployerController::class, 'dashboard']);

        Route::post('/password/change/send-code', [EmployerAuthController::class, 'sendChangeCode'])->middleware('throttle:6,1');
        Route::post('/password/change',           [EmployerAuthController::class, 'changePassword'])->middleware('throttle:10,1');

        Route::post('/companies',            [EmployerController::class, 'createCompany'])->middleware('throttle:20,1');
        Route::post('/jobs/add-positions',   [EmployerController::class, 'addPositions'])->middleware('throttle:30,1');
        Route::put('/jobs/{id}',             [EmployerController::class, 'updateJob'])->middleware('throttle:60,1');
        Route::patch('/jobs/{id}/active',    [EmployerController::class, 'setJobActive'])->middleware('throttle:60,1');

        // Events (Job Fair now; LRA/SRA later): join, manage own positions, view registrants (read-only)
        Route::get('/events/registrants',         [EmployerController::class, 'eventRegistrants'])->middleware('throttle:30,1');
        Route::post('/events/join',               [EmployerController::class, 'eventJoin'])->middleware('throttle:20,1');
        Route::post('/events/positions',          [EmployerController::class, 'eventAddPosition'])->middleware('throttle:60,1');
        Route::put('/events/positions',           [EmployerController::class, 'eventUpdatePosition'])->middleware('throttle:60,1');
        Route::post('/events/positions/remove',   [EmployerController::class, 'eventRemovePosition'])->middleware('throttle:60,1');

        Route::patch('/applications/{id}/status', [EmployerController::class, 'setApplicationStatus'])
            ->whereNumber('id')->middleware('throttle:120,1');
    });
});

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

// ── Shared email OTP for the public forms ─────────────────────────────────────
Route::post('/otp/send', [OtpController::class, 'send'])->middleware('throttle:10,1');
Route::post('/otp/verify', [OtpController::class, 'verify'])->middleware('throttle:20,1');

// Applicants: no account. Every endpoint needs the OTP token (scope "jobs").
Route::prefix('jobs')->middleware('throttle:10,1')->group(function () {
    Route::post('/apply',          [JobApplicantController::class, 'apply']);
    Route::post('/add-positions',  [JobApplicantController::class, 'addPositions']);
    Route::post('/update-details', [JobApplicantController::class, 'updateDetails']);
});

// ── Job Fair pre-registration (public). Own email codes, scope "jobfair". ─────
Route::prefix('jobfairs')->group(function () {
    Route::get('/', [JobFairController::class, 'index'])->middleware('throttle:60,1');
    Route::post('/otp/send',   [JobFairController::class, 'otpSend'])->middleware('throttle:10,1');
    Route::post('/otp/verify', [JobFairController::class, 'otpVerify'])->middleware('throttle:20,1');

    Route::middleware('throttle:10,1')->group(function () {
        Route::post('/register',           [JobFairController::class, 'register']);
        Route::post('/register-returning', [JobFairController::class, 'registerReturning']);
        Route::post('/update-details',     [JobFairController::class, 'updateDetails']);
    });
});

// ── Admin ─────────────────────────────────────────────────────────────────────
Route::middleware(['auth:sanctum', EnsureRole::class . ':admin'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    Route::get('/user-role', function () {
        return response()->json(['role' => Auth::user()->role]);
    });

    Route::middleware(EnsureAdmin::class)->group(function () {
        // Users
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::get('/users/{user_id}', [UserController::class, 'show']);
        Route::put('/users/{user_id}', [UserController::class, 'update']);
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

        // Employer accounts: review documents, approve / reject / disable / enable
        Route::prefix('admin/employers')->group(function () {
            Route::get('/',              [AdminEmployerController::class, 'index']);
            Route::post('/{id}/approve', [AdminEmployerController::class, 'approve'])->whereNumber('id')->middleware('throttle:30,1');
            Route::post('/{id}/reject',  [AdminEmployerController::class, 'reject'])->whereNumber('id')->middleware('throttle:30,1');
            Route::post('/{id}/disable', [AdminEmployerController::class, 'disable'])->whereNumber('id')->middleware('throttle:30,1');
            Route::post('/{id}/enable',  [AdminEmployerController::class, 'enable'])->whereNumber('id')->middleware('throttle:30,1');
            Route::delete('/{id}', [AdminEmployerController::class, 'destroy'])->whereNumber('id')->middleware('throttle:30,1');
        });

        // Events: Job Fair now ({kind} = fair); LRA (lra) and SRA (sra) use the same routes later
        Route::prefix('admin/events/{kind}')->whereIn('kind', ['fair', 'lra', 'sra'])->group(function () {
            Route::get('/',              [AdminEventController::class, 'index']);
            Route::post('/',             [AdminEventController::class, 'store'])->middleware('throttle:30,1');
            Route::put('/{id}',          [AdminEventController::class, 'update'])->middleware('throttle:30,1');
            Route::patch('/{id}/active', [AdminEventController::class, 'setActive'])->middleware('throttle:30,1');
            Route::delete('/{id}',       [AdminEventController::class, 'destroy'])->middleware('throttle:30,1');

            Route::post('/{id}/positions',         [AdminEventController::class, 'addPosition'])->middleware('throttle:60,1');
            Route::put('/{id}/positions/{pid}',    [AdminEventController::class, 'updatePosition'])->whereNumber('pid')->middleware('throttle:60,1');
            Route::delete('/{id}/positions/{pid}', [AdminEventController::class, 'removePosition'])->whereNumber('pid')->middleware('throttle:60,1');

            Route::get('/{id}/registrants', [AdminEventController::class, 'registrants'])->middleware('throttle:30,1');
        });

        // Applicants + referrals
        Route::prefix('admin/applicants')->group(function () {
            Route::get('/stats',  [ApplicantAdminController::class, 'stats']);
            Route::get('/export', [ApplicantAdminController::class, 'export'])->middleware('throttle:10,1');
            Route::get('/',       [ApplicantAdminController::class, 'index']);
            Route::get('/{id}',   [ApplicantAdminController::class, 'show'])->whereNumber('id');
            Route::put('/{id}',   [ApplicantEditController::class, 'update'])->whereNumber('id')->middleware('throttle:30,1');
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