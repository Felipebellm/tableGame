<?php

namespace Tests\Feature;

use App\Models\Invitation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InvitationTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_create_invitations(): void
    {
        $this->postJson('/api/invitations', ['email' => 'new@example.com'])
            ->assertUnauthorized();
    }

    public function test_user_can_invite_and_gets_a_link(): void
    {
        $inviter = User::factory()->create();
        Sanctum::actingAs($inviter);

        $response = $this->postJson('/api/invitations', ['email' => 'New@Example.com'])
            ->assertCreated()
            ->assertJsonPath('email', 'new@example.com');

        $this->assertStringContainsString('/invite/', $response->json('url'));
        $this->assertDatabaseHas('invitations', [
            'email' => 'new@example.com',
            'invited_by' => $inviter->id,
        ]);
    }

    public function test_cannot_invite_an_existing_user(): void
    {
        $existing = User::factory()->create();
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/invitations', ['email' => $existing->email])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    public function test_reinviting_replaces_the_previous_link(): void
    {
        [, $oldToken] = Invitation::issue('new@example.com');
        [, $newToken] = Invitation::issue('new@example.com');

        $this->getJson("/api/invitations/{$oldToken}")->assertNotFound();
        $this->getJson("/api/invitations/{$newToken}")->assertOk();
    }

    public function test_show_returns_the_email_for_a_valid_token(): void
    {
        [, $token] = Invitation::issue('new@example.com');

        $this->getJson("/api/invitations/{$token}")
            ->assertOk()
            ->assertJsonPath('email', 'new@example.com');
    }

    public function test_unknown_token_is_not_found(): void
    {
        $this->getJson('/api/invitations/not-a-real-token')->assertNotFound();
    }

    public function test_expired_invitation_is_not_found(): void
    {
        [$invitation, $token] = Invitation::issue('new@example.com');
        $invitation->forceFill(['expires_at' => now()->subMinute()])->save();

        $this->getJson("/api/invitations/{$token}")->assertNotFound();
        $this->postJson("/api/invitations/{$token}/accept", [
            'name' => 'New Player',
            'password' => 'secret-pass',
            'password_confirmation' => 'secret-pass',
        ])->assertNotFound();
    }

    public function test_accepting_creates_the_account_and_logs_in(): void
    {
        [, $token] = Invitation::issue('new@example.com');

        $response = $this->postJson("/api/invitations/{$token}/accept", [
            'name' => 'New Player',
            'password' => 'secret-pass',
            'password_confirmation' => 'secret-pass',
        ])->assertCreated()
            ->assertJsonPath('user.email', 'new@example.com')
            ->assertJsonStructure(['user', 'token']);

        $this->assertDatabaseHas('users', ['email' => 'new@example.com', 'name' => 'New Player']);

        // Login first: once a Sanctum request runs, the test app keeps the
        // sanctum guard as default and Auth::attempt() is unavailable.
        $this->postJson('/api/login', ['email' => 'new@example.com', 'password' => 'secret-pass'])
            ->assertOk();

        $this->withToken($response->json('token'))
            ->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('email', 'new@example.com');
    }

    public function test_invitation_can_only_be_used_once(): void
    {
        [, $token] = Invitation::issue('new@example.com');
        $payload = [
            'name' => 'New Player',
            'password' => 'secret-pass',
            'password_confirmation' => 'secret-pass',
        ];

        $this->postJson("/api/invitations/{$token}/accept", $payload)->assertCreated();
        $this->postJson("/api/invitations/{$token}/accept", $payload)->assertNotFound();
    }

    public function test_accept_validates_name_and_password(): void
    {
        [, $token] = Invitation::issue('new@example.com');

        $this->postJson("/api/invitations/{$token}/accept", [
            'name' => '',
            'password' => 'short',
            'password_confirmation' => 'different',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'password']);

        $this->assertDatabaseMissing('users', ['email' => 'new@example.com']);
    }

    public function test_cli_command_prints_an_invite_link(): void
    {
        $this->artisan('invite:create', ['email' => 'admin@example.com'])
            ->expectsOutputToContain('/invite/')
            ->assertSuccessful();

        $this->assertDatabaseHas('invitations', ['email' => 'admin@example.com', 'invited_by' => null]);
    }

    public function test_cli_command_refuses_existing_user(): void
    {
        $user = User::factory()->create();

        $this->artisan('invite:create', ['email' => $user->email])->assertFailed();
    }
}
