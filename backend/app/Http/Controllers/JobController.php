<?php

namespace App\Http\Controllers;

use App\Models\Job;
use Illuminate\Http\JsonResponse;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Cache;

class JobController extends Controller
{
    public function index(): JsonResponse
    {
        $jobs = Cache::get(Job::PUBLIC_CACHE_KEY);

        if ($jobs === null) {
            $jobs = [];

            $rows = Job::open()
                ->orderBy('company')
                ->orderBy('position')
                ->get();

            foreach ($rows as $row) {
                $jobs[] = $row->toPublicArray();
            }

            Cache::put(Job::PUBLIC_CACHE_KEY, $jobs, 60);
        }

        return response()->json([
            'success' => true,
            'jobs' => $jobs,
        ]);
    }
}