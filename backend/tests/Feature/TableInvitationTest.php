<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\Invitation;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TableInvitationTest extends TestCase
{
    use RefreshDatabase;

    private User $master;

    private GameTable $table;

    protected function setUp(): void
    {
        parent::setUp();

        $this->master = User::factory()->create(['name' => 'Mira']);
        $this->table = GameTable::createWithMaster(
            $this->master,
            RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(),
            ['name' => 'The Sunken Keep'],
        );
    }

    /** @return string The plain token from the invite link. */
    private function invite(string $email): string
    {
        Sanctum::actingAs($this->master);

        $url = $this->postJson("/api/tables/{$this->table->id}/invitations", ['email' => $email])
            ->assertCreated()
            ->json('url');

        return basename($url);
    }

    public function test_only_the_game_master_can_invite(): void
    {
        $player = User::factory()->create();
        $this->table->addPlayer($player);
        Sanctum::actingAs($player);

        $this->postJson("/api/tables/{$this->table->id}/invitations", ['email' => 'x@example.com'])
            ->assertForbidden();
        $this->getJson("/api/tables/{$this->table->id}/invitations")->assertForbidden();

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/tables/{$this->table->id}/invitations", ['email' => 'x@example.com'])
            ->assertNotFound();
    }

    public function test_cannot_invite_someone_already_at_the_table(): void
    {
        $player = User::factory()->create();
        $this->table->addPlayer($player);
        Sanctum::actingAs($this->master);

        $this->postJson("/api/tables/{$this->table->id}/invitations", ['email' => $player->email])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    }

    public function test_show_describes_the_table(): void
    {
        $token = $this->invite('new@example.com');

        $this->getJson("/api/invitations/{$token}")
            ->assertOk()
            ->assertJsonPath('email', 'new@example.com')
            ->assertJsonPath('has_account', false)
            ->assertJsonPath('table.name', 'The Sunken Keep')
            ->assertJsonPath('table.system', 'Fantasia 5E (SRD 5.2.1)')
            ->assertJsonPath('table.master', 'Mira');
    }

    public function test_a_new_person_creates_an_account_and_joins(): void
    {
        $token = $this->invite('new@example.com');

        $this->postJson("/api/invitations/{$token}/accept", [
            'name' => 'Tamsin',
            'password' => 'secret-password',
            'password_confirmation' => 'secret-password',
        ])
            ->assertCreated()
            ->assertJsonPath('table_id', $this->table->id);

        $user = User::where('email', 'new@example.com')->firstOrFail();
        $this->assertSame('player', $this->table->roleOf($user));
    }

    public function test_an_existing_user_signs_in_and_joins(): void
    {
        $existing = User::factory()->create(['email' => 'old@example.com']);
        $token = $this->invite('old@example.com');

        $this->getJson("/api/invitations/{$token}")->assertJsonPath('has_account', true);

        // The account form refuses, but leaves the invitation usable.
        $this->postJson("/api/invitations/{$token}/accept", [
            'name' => 'Imposter',
            'password' => 'secret-password',
            'password_confirmation' => 'secret-password',
        ])->assertStatus(409);

        Sanctum::actingAs($existing);
        $this->postJson("/api/invitations/{$token}/join")
            ->assertOk()
            ->assertJsonPath('table_id', $this->table->id);

        $this->assertSame('player', $this->table->roleOf($existing));
        $this->postJson("/api/invitations/{$token}/join")->assertNotFound();
    }

    public function test_only_the_invited_account_can_join(): void
    {
        User::factory()->create(['email' => 'old@example.com']);
        $token = $this->invite('old@example.com');

        Sanctum::actingAs(User::factory()->create(['email' => 'someone@example.com']));

        $this->postJson("/api/invitations/{$token}/join")->assertForbidden();
    }

    public function test_an_account_invitation_cannot_be_used_to_join(): void
    {
        [, $token] = Invitation::issue('plain@example.com', $this->master);
        Sanctum::actingAs(User::factory()->create(['email' => 'plain@example.com']));

        $this->postJson("/api/invitations/{$token}/join")->assertNotFound();
    }

    public function test_reinviting_replaces_only_that_tables_link(): void
    {
        $first = $this->invite('new@example.com');
        [, $accountToken] = Invitation::issue('new@example.com', $this->master);
        $second = $this->invite('new@example.com');

        $this->getJson("/api/invitations/{$first}")->assertNotFound();
        $this->getJson("/api/invitations/{$second}")->assertOk();
        $this->getJson("/api/invitations/{$accountToken}")->assertOk();
    }

    public function test_game_master_lists_and_revokes_pending_invitations(): void
    {
        $token = $this->invite('new@example.com');
        Sanctum::actingAs($this->master);

        $invitationId = $this->getJson("/api/tables/{$this->table->id}/invitations")
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.email', 'new@example.com')
            ->json('0.id');

        $this->deleteJson("/api/tables/{$this->table->id}/invitations/{$invitationId}")->assertNoContent();

        $this->getJson("/api/invitations/{$token}")->assertNotFound();
    }

    public function test_invitations_of_another_table_cannot_be_revoked(): void
    {
        $otherTable = GameTable::createWithMaster(
            User::factory()->create(),
            RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(),
            ['name' => 'Elsewhere'],
        );
        [$foreign] = Invitation::issue('x@example.com', null, $otherTable);
        Sanctum::actingAs($this->master);

        $this->deleteJson("/api/tables/{$this->table->id}/invitations/{$foreign->id}")->assertNotFound();
    }
}
