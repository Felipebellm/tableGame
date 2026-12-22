<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GameTable;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class TableMemberController extends Controller
{
    /**
     * Take a seat away. A player may leave on their own; the game master may remove any player.
     * The game master can't leave: they delete the table instead.
     */
    public function destroy(Request $request, GameTable $table, User $user)
    {
        Gate::authorize('view', $table);

        $member = $table->membershipOf($user);
        abort_if(! $member, 404, __('This person is not at the table.'));

        if ($member->isMaster()) {
            abort(422, __('The game master can’t leave the table. Delete the table instead.'));
        }

        if (! $request->user()->is($user)) {
            Gate::authorize('manageMembers', $table);
        }

        $member->delete();

        return response()->noContent();
    }
}
