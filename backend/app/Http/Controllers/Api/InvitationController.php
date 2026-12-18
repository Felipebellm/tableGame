<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
            'email.unique' => 'This person already has an account.',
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

        abort_if(! $invitation, 404, 'This invitation is invalid or has expired.');

        return response()->json([
            'email' => $invitation->email,
            'expires_at' => $invitation->expires_at,
        ]);
    }

    /**
     * Public: create the account for an invitation and log the user in.
     */
    public function accept(Request $request, string $token)
    {
        $invitation = Invitation::findPendingByToken($token);

        abort_if(! $invitation, 404, 'This invitation is invalid or has expired.');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);

        if (User::where('email', $invitation->email)->exists()) {
            $invitation->forceFill(['accepted_at' => now()])->save();
            abort(409, 'An account with this email already exists. Sign in instead.');
        }

        $user = DB::transaction(function () use ($invitation, $data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $invitation->email,
                'password' => $data['password'],
            ]);

            $user->forceFill(['email_verified_at' => now()])->save();
            $invitation->forceFill(['accepted_at' => now()])->save();

            return $user;
        });

        return response()->json([
            'user' => $user,
            'token' => $user->createToken('api-token')->plainTextToken,
        ], 201);
    }
}
