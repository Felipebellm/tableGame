<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Invitation;
use App\Models\TableMember;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class InvitationController extends Controller
{
    /**
     * Invite someone by email. Returns a one-time link to share with them.
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
        ], [
            'email.unique' => __('This person already has an account.'),
        ]);

        [$invitation, $token] = Invitation::issue($data['email'], $request->user());

        return response()->json([
            'email' => $invitation->email,
            'expires_at' => $invitation->expires_at,
            'url' => Invitation::urlFor($token),
        ], 201);
    }

    /**
     * Public: look up an invitation so the accept page can show its email.
     */
    public function show(string $token)
    {
        $invitation = Invitation::findPendingByToken($token);

        abort_if(! $invitation, 404, __('This invitation is invalid or has expired.'));

        $table = $invitation->table?->load(['system:id,name', 'members' => fn ($query) => $query
            ->where('role', TableMember::MASTER)
            ->with('user:id,name')]);

        return response()->json([
            'email' => $invitation->email,
            'expires_at' => $invitation->expires_at,
            // Only the holder of the link sees this, and it tells the page which form to show.
            'has_account' => User::where('email', $invitation->email)->exists(),
            'table' => $table ? [
                'id' => $table->id,
                'name' => $table->name,
                'system' => $table->system->name,
                'master' => $table->members->first()?->user->name,
            ] : null,
        ]);
    }

    /**
     * Public: create the account for an invitation and log the user in. A table invitation
     * also seats the new account at the table as a player.
     */
    public function accept(Request $request, string $token)
    {
        $invitation = Invitation::findPendingByToken($token);

        abort_if(! $invitation, 404, __('This invitation is invalid or has expired.'));

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);

        if (User::where('email', $invitation->email)->exists()) {
            // A table invitation stays usable: the person signs in and joins with it.
            if ($invitation->game_table_id) {
                abort(409, __('You already have an account. Sign in to join the table.'));
            }

            $invitation->markAccepted();
            abort(409, __('An account with this email already exists. Sign in instead.'));
        }

        $user = DB::transaction(function () use ($invitation, $data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $invitation->email,
                'password' => $data['password'],
            ]);

            $user->forceFill(['email_verified_at' => now()])->save();
            $invitation->table?->addPlayer($user);
            $invitation->markAccepted();

            return $user;
        });

        return response()->json([
            'user' => $user,
            'token' => $user->createToken('api-token')->plainTextToken,
            'table_id' => $invitation->game_table_id,
        ], 201);
    }

    /**
     * Signed in: take a seat at the table an invitation is for. The invitation is tied to an
     * email, so only the account with that email can use it.
     */
    public function join(Request $request, string $token)
    {
        $invitation = Invitation::findPendingByToken($token);

        abort_if(! $invitation?->table, 404, __('This invitation is invalid or has expired.'));

        if (Str::lower($request->user()->email) !== $invitation->email) {
            abort(403, __('This invitation is for :email. Sign in with that account to join.', ['email' => $invitation->email]));
        }

        DB::transaction(function () use ($invitation, $request) {
            $invitation->table->addPlayer($request->user());
            $invitation->markAccepted();
        });

        return response()->json(['table_id' => $invitation->game_table_id]);
    }
}
