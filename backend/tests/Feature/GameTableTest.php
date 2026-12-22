<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\TableMember;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class GameTableTest extends TestCase
{
    use RefreshDatabase;

    private function fantasia(): RuleSystem
    {
        return RuleSystem::where('slug', 'fantasia-5e')->firstOrFail();
    }

    private function tableFor(User $master, string $name = 'The Sunken Keep'): GameTable
    {
        return GameTable::createWithMaster($master, $this->fantasia(), ['name' => $name]);
    }

    public function test_fantasia_5e_ships_with_the_app(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/systems')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.name', 'Fantasia 5E (SRD 5.2.1)')
            ->assertJsonPath('0.is_predefined', true);
    }

    public function test_guests_cannot_see_tables(): void
    {
        $this->getJson('/api/tables')->assertUnauthorized();
    }

    public function test_creating_a_table_makes_you_its_game_master(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/tables', [
            'name' => '  The Sunken Keep ',
            'description' => '   ',
            'rule_system_id' => $this->fantasia()->id,
        ])->assertCreated();

        $response
            ->assertJsonPath('name', 'The Sunken Keep')
            ->assertJsonPath('description', null)
            ->assertJsonPath('system.name', 'Fantasia 5E (SRD 5.2.1)')
            ->assertJsonPath('my_role', 'master')
            ->assertJsonPath('members.0.id', $user->id)
            ->assertJsonPath('members.0.role', 'master');

        $this->assertDatabaseHas('table_members', [
            'game_table_id' => $response->json('id'),
            'user_id' => $user->id,
            'role' => 'master',
        ]);
    }

    public function test_create_validates_name_and_system(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/tables', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'rule_system_id']);

        $someoneElses = RuleSystem::create(['name' => 'Private Homebrew', 'owner_id' => User::factory()->create()->id]);

        $this->postJson('/api/tables', ['name' => 'Heist', 'rule_system_id' => $someoneElses->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['rule_system_id']);
    }

    public function test_list_shows_only_my_tables_with_my_role(): void
    {
        $me = User::factory()->create();
        $other = User::factory()->create();

        $mine = $this->tableFor($me, 'Mine');
        $theirs = $this->tableFor($other, 'Theirs, I play');
        $theirs->addPlayer($me);
        $this->tableFor($other, 'Not mine');

        Sanctum::actingAs($me);

        $response = $this->getJson('/api/tables')->assertOk()->assertJsonCount(2);

        $roles = collect($response->json())->pluck('my_role', 'id');
        $this->assertSame('master', $roles[$mine->id]);
        $this->assertSame('player', $roles[$theirs->id]);
    }

    public function test_outsiders_get_not_found(): void
    {
        $table = $this->tableFor(User::factory()->create());
        Sanctum::actingAs(User::factory()->create());

        $this->getJson("/api/tables/{$table->id}")->assertNotFound();
        $this->patchJson("/api/tables/{$table->id}", ['name' => 'Mine now'])->assertNotFound();
        $this->deleteJson("/api/tables/{$table->id}")->assertNotFound();
    }

    public function test_players_can_view_but_not_change_the_table(): void
    {
        $table = $this->tableFor(User::factory()->create());
        $player = User::factory()->create();
        $table->addPlayer($player);
        Sanctum::actingAs($player);

        $this->getJson("/api/tables/{$table->id}")
            ->assertOk()
            ->assertJsonPath('my_role', 'player')
            ->assertJsonCount(2, 'members')
            ->assertJsonPath('members.0.role', 'master');

        $this->patchJson("/api/tables/{$table->id}", ['name' => 'Renamed'])->assertForbidden();
        $this->deleteJson("/api/tables/{$table->id}")->assertForbidden();
    }

    public function test_game_master_can_rename_and_delete(): void
    {
        $master = User::factory()->create();
        $table = $this->tableFor($master);
        $table->addPlayer(User::factory()->create());
        Sanctum::actingAs($master);

        $this->patchJson("/api/tables/{$table->id}", ['name' => 'The Risen Keep', 'description' => 'Act II'])
            ->assertOk()
            ->assertJsonPath('name', 'The Risen Keep')
            ->assertJsonPath('description', 'Act II');

        $this->patchJson("/api/tables/{$table->id}", ['name' => ''])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->deleteJson("/api/tables/{$table->id}")->assertNoContent();

        $this->assertDatabaseMissing('game_tables', ['id' => $table->id]);
        $this->assertDatabaseMissing('table_members', ['game_table_id' => $table->id]);
    }

    public function test_a_player_can_leave(): void
    {
        $table = $this->tableFor(User::factory()->create());
        $player = User::factory()->create();
        $table->addPlayer($player);
        Sanctum::actingAs($player);

        $this->deleteJson("/api/tables/{$table->id}/members/{$player->id}")->assertNoContent();

        $this->assertNull($table->fresh()->membershipOf($player));
    }

    public function test_game_master_removes_players_but_cannot_leave(): void
    {
        $master = User::factory()->create();
        $table = $this->tableFor($master);
        $player = User::factory()->create();
        $table->addPlayer($player);
        Sanctum::actingAs($master);

        $this->deleteJson("/api/tables/{$table->id}/members/{$master->id}")->assertUnprocessable();
        $this->deleteJson("/api/tables/{$table->id}/members/{$player->id}")->assertNoContent();
        $this->assertNull($table->fresh()->membershipOf($player));
    }

    public function test_players_cannot_remove_each_other(): void
    {
        $table = $this->tableFor(User::factory()->create());
        $player = User::factory()->create();
        $other = User::factory()->create();
        $table->addPlayer($player);
        $table->addPlayer($other);
        Sanctum::actingAs($player);

        $this->deleteJson("/api/tables/{$table->id}/members/{$other->id}")->assertForbidden();
    }

    public function test_a_table_has_only_one_game_master(): void
    {
        $table = $this->tableFor(User::factory()->create());

        $this->expectException(QueryException::class);

        DB::table('table_members')->insert([
            'game_table_id' => $table->id,
            'user_id' => User::factory()->create()->id,
            'role' => TableMember::MASTER,
        ]);
    }
}
