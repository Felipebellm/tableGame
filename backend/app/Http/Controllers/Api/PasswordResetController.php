<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

/**
 * Public: set a new password from a reset link. There is no email service yet, so links come
 * from `php artisan password:reset-link {email}` and are passed on by hand.
 */
class PasswordResetController extends Controller
{
    public function reset(Request $request)
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', PasswordRule::min(8)],
        ]);

        $status = Password::reset($data, function (User $user, string $password) {
            $user->forceFill(['password' => $password])->save();
            // Sign the account out everywhere: whoever had the old password loses access.
            $user->tokens()->delete();
        });

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'token' => __('This reset link is invalid, already used, or expired. Ask for a new one.'),
            ]);
        }

        return response()->noContent();
    }
}
