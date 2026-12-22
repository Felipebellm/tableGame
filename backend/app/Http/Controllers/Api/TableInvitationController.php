<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GameTable;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** The game master's invitations to one table. */
class TableInvitationController extends Controller
{
    /** Invitations to the table that nobody has used yet. */
    public function index(GameTable $table)
    {
        Gate::authorize('manageMembers', $table);

        $invitations = $table->invitations()
            ->pending()
            ->latest()
            ->get(['id', 'email', 'expires_at', 'created_at']);

        return response()->json($invitations);
    }

    /**
     * Invite someone by email. The one-time link works whether or not they have an account yet:
     * a new person creates their account from it, an existing user signs in and joins.
     */
    public function store(Request $request, GameTable $table)
    {
        Gate::authorize('manageMembers', $table);

        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
        ]);

        $email = Str::lower(trim($data['email']));
        $existing = User::where('email', $email)->first();

        if ($existing && $table->membershipOf($existing)) {
            throw ValidationException::withMessages([
                'email' => __('This person is already at the table.'),
            ]);
        }

        [$invitation, $token] = Invitation::issue($email, $request->user(), $table);

        return response()->json([
            'id' => $invitation->id,
            'email' => $invitation->email,
            'expires_at' => $invitation->expires_at,
            'url' => Invitation::urlFor($token),
            'has_account' => (bool) $existing,
        ], 201);
    }

    /** Cancel an unused invitation, so its link stops working. */
    public function destroy(GameTable $table, Invitation $invitation)
    {
        Gate::authorize('manageMembers', $table);

        abort_if($invitation->accepted_at !== null, 404, __('This invitation was already used.'));

        $invitation->delete();

        return response()->noContent();
    }
}
