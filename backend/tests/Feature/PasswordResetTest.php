<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_cli_command_prints_a_reset_link(): void
    {
        $user = User::factory()->create(['email' => 'mira@example.com']);

        $this->artisan('password:reset-link', ['email' => 'Mira@Example.com'])
            ->expectsOutputToContain('/reset-password/')
            ->assertSuccessful();

        $this->assertDatabaseHas('password_reset_tokens', ['email' => $user->email]);
    }

    public function test_cli_command_refuses_unknown_email(): void
    {
        $this->artisan('password:reset-link', ['email' => 'nobody@example.com'])->assertFailed();
    }

    public function test_reset_sets_the_password_and_signs_out_everywhere(): void
    {
        $user = User::factory()->create();
        $user->createToken('old-session');
        $token = Password::broker()->createToken($user);

        $this->postJson('/api/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'brand-new-secret',
            'password_confirmation' => 'brand-new-secret',
        ])->assertNoContent();

        $user->refresh();
        $this->assertTrue(Hash::check('brand-new-secret', $user->password));
        $this->assertSame(0, $user->tokens()->count());

        // One use only.
        $this->postJson('/api/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'another-secret',
            'password_confirmation' => 'another-secret',
        ])->assertUnprocessable()->assertJsonValidationErrors(['token']);
    }

    public function test_reset_rejects_a_bad_token_and_validates_the_password(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/reset-password', [
            'token' => 'not-a-real-token',
            'email' => $user->email,
            'password' => 'brand-new-secret',
            'password_confirmation' => 'brand-new-secret',
        ])->assertUnprocessable()->assertJsonValidationErrors(['token']);

        $this->postJson('/api/reset-password', [
            'token' => Password::broker()->createToken($user),
            'email' => $user->email,
            'password' => 'short',
            'password_confirmation' => 'nope',
        ])->assertUnprocessable()->assertJsonValidationErrors(['password']);
    }
}
