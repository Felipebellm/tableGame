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
            ->get(['id', 'name', 'description', 'is_predefined', 'attribution'])
            // Predefined systems ship with an English description that lang/ translates. Someone's
            // own system keeps the words they wrote. The licence attribution stays as published.
            ->each(function (RuleSystem $system) {
                if ($system->is_predefined && $system->description) {
                    $system->description = __($system->description);
                }
            });

        return response()->json($systems);
    }
}
