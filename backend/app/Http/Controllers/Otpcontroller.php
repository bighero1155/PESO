<?php

namespace App\Http\Controllers;

use App\Models\Applicant;
use App\Services\JobApplicantService;
use App\Services\OtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class OtpController extends Controller
{
    private const SCOPES = ['jobs', 'job-fair', 'lra', 'cdsp'];

    private const TURNSTILE_SCOPES = ['jobs'];

    public function __construct(
        private OtpService $otp,
        private JobApplicantService $jobs,
    ) {
    }

    public function send(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'scope' => ['required', Rule::in(self::SCOPES)],
            'email' => ['required', 'string', 'max:254'],
            'formLabel' => ['nullable', 'string', 'max:80'],
            'turnstileToken' => ['nullable', 'string', 'max:2048'],
        ]);

        if ($validator->fails()) {
            return $this->invalid($validator->errors()->first());
        }

        $scope = (string) $request->input('scope');

        // NOTE: whether the email already has an application is deliberately NOT
        // revealed here (it would let anyone probe the database). It is only
        // revealed in verify(), after the person proves they own the inbox.
        $result = $this->otp->send(
            (string) $request->input('email'),
            $scope,
            (string) $request->input('formLabel', 'PESO Capiz'),
            $request->input('turnstileToken'),
            $request->ip(),
            in_array($scope, self::TURNSTILE_SCOPES, true)
        );

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    public function verify(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'scope' => ['required', Rule::in(self::SCOPES)],
            'email' => ['required', 'string', 'max:254'],
            'code' => ['required', 'string', 'max:10'],
        ]);

        if ($validator->fails()) {
            return $this->invalid($validator->errors()->first());
        }

        $scope = (string) $request->input('scope');
        $email = strtolower(trim((string) $request->input('email')));

        $result = $this->otp->verify($email, $scope, (string) $request->input('code'));

        if (! $result['success']) {
            return response()->json($result, 422);
        }

        // The code was correct, so this person owns the inbox: only now is it
        // safe to show them their own past application.
        $result['returningApplicant'] = null;

        if ($scope === 'jobs') {
            $applicant = Applicant::where('email', $email)->first();

            if ($applicant) {
                $result['returningApplicant'] = $this->jobs->summary($applicant);
            }
        }

        return response()->json($result);
    }

    private function invalid(string $message): JsonResponse
    {
        return response()->json(['success' => false, 'error' => $message], 422);
    }
}