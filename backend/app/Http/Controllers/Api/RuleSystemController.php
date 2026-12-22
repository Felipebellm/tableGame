<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RuleSystem;
use Illuminate\Http\Request;

class RuleSystemController extends Controller
{
    /** The systems the signed-in person can pick for a new table. */
    public function index(Request $request)
    {
        $systems = RuleSystem::query()
            ->usableBy($request->user())
            ->orderByDesc('is_predefined')
            ->orderBy('name')
            ->get(['id', 'name', 'description', 'is_predefined', 'attribution']);

        return response()->json($systems);
    }
}
