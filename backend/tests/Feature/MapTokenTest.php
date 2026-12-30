<?php

namespace Tests\Feature;

use App\Models\Character;
use App\Models\GameTable;
use App\Models\MapToken;
use App\Models\RuleSystem;
use App\Models\TableMap;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Tokens: who puts them on a map, who moves them, where they fit, and what players get to see. */
class MapTokenTest extends TestCase
{
    use RefreshDatabase;

    private User $master;

    private User $player;

    private GameTable $table;

    private TableMap $map;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('system:import', ['slug' => 'fantasia-5e']);
        Storage::fake(TableMap::DISK);
        Http::preventStrayRequests();

        $this->master = User::factory()->create();
        $this->player = User::factory()->create();
        $this->table = $this->tableOf($this->master);
        $this->table->addPlayer($this->player);
        // 30 by 20 squares.
        $this->map = $this->addMap($this->table, ['shown' => true]);
    }

    private function tableOf(User $master): GameTable
    {
        return GameTable::createWithMaster($master, RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(), ['name' => 'The Sunken Keep']);
    }

    private function addMap(GameTable $table, array $with = []): TableMap
    {
        return $table->maps()->create(['name' => 'Cave', 'image' => 'maps/cave.jpg', 'width' => 1500, 'height' => 1000, 'squares_across' => 30, ...$with]);
    }

    private function character(User $player, string $name = 'Morrigan'): Character
    {
        Sanctum::actingAs($player);
        $id = $this->postJson("/api/tables/{$this->table->id}/characters", [
            'name' => $name, 'class' => 'class.warlock', 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 12, 'wis' => 10, 'cha' => 15],
            'background_bonus' => ['con' => 2, 'dex' => 1], 'skills' => ['skill.arcana', 'skill.deception'],
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');

        return Character::findOrFail($id);
    }

    private function url(string $rest = '', ?TableMap $map = null): string
    {
        $map ??= $this->map;

        return "/api/tables/{$map->game_table_id}/maps/{$map->id}/tokens{$rest}";
    }

    private function page(User $as)
    {
        Sanctum::actingAs($as);

        return $this->getJson("/api/tables/{$this->table->id}/maps")->assertOk();
    }

    private function goblin(array $with = [], ?TableMap $map = null): MapToken
    {
        return ($map ?? $this->map)->tokens()->create(['name' => 'Goblin', 'color' => 'green', 'x' => 3, 'y' => 4, ...$with]);
    }

    public function test_the_game_master_puts_the_party_on_the_map(): void
    {
        [$morrigan, $alaric] = [$this->character($this->player), $this->character($this->master, 'Alaric')];
        $this->page($this->master)->assertJsonPath('characters', [['id' => $morrigan->id, 'name' => 'Morrigan'], ['id' => $alaric->id, 'name' => 'Alaric']]);

        $this->postJson($this->url(), ['characters' => [$morrigan->id, $alaric->id], 'x' => 10, 'y' => 5])
            ->assertCreated()
            ->assertJsonCount(2, 'maps.0.tokens')
            ->assertJsonPath('maps.0.tokens.0.name', 'Morrigan')
            ->assertJsonPath('maps.0.tokens.0.x', 10)
            ->assertJsonPath('maps.0.tokens.0.y', 5)
            ->assertJsonPath('maps.0.tokens.0.hit_points', ['current' => 11, 'max' => 11, 'temporary' => 0])
            ->assertJsonPath('maps.0.tokens.0.state', 'up');
        // Beside each other, never on the same square.
        $this->assertSame(2, $this->map->tokens->map(fn (MapToken $token) => "{$token->x} {$token->y}")->unique()->count());

        // Again puts nobody there twice.
        $this->postJson($this->url(), ['characters' => [$morrigan->id], 'x' => 1, 'y' => 1])->assertCreated()->assertJsonCount(2, 'maps.0.tokens');

        $this->page($this->player)
            ->assertJsonMissingPath('characters')
            ->assertJsonPath('maps.0.tokens.0.mine', true)
            ->assertJsonPath('maps.0.tokens.0.can_move', true)
            ->assertJsonPath('maps.0.tokens.1.mine', false)
            ->assertJsonPath('maps.0.tokens.1.can_move', false)
            ->assertJsonPath('maps.0.tokens.1.hit_points.max', 11);
    }

    public function test_the_game_master_makes_tokens_of_their_own(): void
    {
        Sanctum::actingAs($this->master);
        $goblin = ['name' => ' Goblin ', 'color' => 'green', 'size' => 'medium', 'x' => 3, 'y' => 4];

        $this->postJson($this->url(), $goblin)->assertCreated()
            ->assertJsonPath('maps.0.tokens.0.name', 'Goblin')->assertJsonPath('maps.0.tokens.0.hidden', false)->assertJsonPath('maps.0.tokens.0.hit_points', null);
        $this->postJson($this->url(), $goblin)->assertCreated()->assertJsonPath('maps.0.tokens.1.name', 'Goblin 2');
        $this->postJson($this->url(), ['name' => 'goblin'] + $goblin)->assertCreated()->assertJsonPath('maps.0.tokens.2.name', 'goblin 3');
        $this->postJson($this->url(), ['name' => 'Dragon', 'color' => 'red', 'size' => 'gargantuan', 'hidden' => true, 'x' => 29, 'y' => 19])->assertCreated()
            ->assertJsonPath('maps.0.tokens.3.squares', 4)->assertJsonPath('maps.0.tokens.3.x', 26)->assertJsonPath('maps.0.tokens.3.y', 16)->assertJsonPath('maps.0.tokens.3.hidden', true);

        foreach ([['name' => ' '], ['name' => str_repeat('a', 41)], ['color' => '#ff0000'], ['size' => 'enormous'], ['x' => 'left'], ['hidden' => 'perhaps']] as $wrong) {
            $this->postJson($this->url(), $wrong + $goblin)->assertUnprocessable()->assertJsonValidationErrors(array_keys($wrong));
        }
        $this->postJson($this->url(), ['name' => ''] + $goblin, ['Accept-Language' => 'pt-BR'])->assertJsonPath('message', 'Dê um nome ao token.');
        $this->assertSame(4, MapToken::count());
    }

    public function test_only_characters_of_this_table_can_be_added(): void
    {
        $stranger = $this->character($this->player);
        $stranger->update(['game_table_id' => $this->tableOf($this->master)->id]);

        Sanctum::actingAs($this->master);
        $this->postJson($this->url(), ['characters' => [$stranger->id], 'x' => 1, 'y' => 1])->assertUnprocessable()->assertJsonValidationErrors('characters.0');
    }

    public function test_players_move_their_own_character_and_nothing_else(): void
    {
        $mine = $this->map->tokens()->create(['character_id' => $this->character($this->player)->id, 'x' => 1, 'y' => 1]);
        $other = $this->map->tokens()->create(['character_id' => $this->character($this->master, 'Alaric')->id, 'x' => 2, 'y' => 2]);
        $goblin = $this->goblin();
        $ambush = $this->goblin(['name' => 'Ambush', 'hidden' => true]);

        Sanctum::actingAs($this->player);
        $this->patchJson($this->url("/{$mine->id}"), ['x' => 7, 'y' => 8])->assertOk()->assertJsonPath('maps.0.tokens.0.x', 7)->assertJsonPath('maps.0.tokens.0.y', 8)->assertJsonCount(3, 'maps.0.tokens');
        $this->patchJson($this->url("/{$other->id}"), ['x' => 7, 'y' => 8])->assertForbidden()->assertJsonPath('message', 'You can only move your own character.');
        $this->patchJson($this->url("/{$goblin->id}"), ['x' => 7, 'y' => 8])->assertForbidden();
        $this->patchJson($this->url("/{$ambush->id}"), ['x' => 7, 'y' => 8])->assertNotFound();
        // Moving is all: not growing, not adding, not removing.
        $this->patchJson($this->url("/{$mine->id}"), ['size' => 'huge'])->assertForbidden();
        $this->postJson($this->url(), ['name' => 'Dog', 'color' => 'red', 'size' => 'medium', 'x' => 1, 'y' => 1])->assertForbidden();
        $this->deleteJson($this->url("/{$mine->id}"))->assertForbidden();
        $this->patchJson($this->url("/{$mine->id}"), ['x' => 7])->assertUnprocessable();

        // Not on a map players don't see.
        $this->map->update(['shown' => false]);
        $this->patchJson($this->url("/{$mine->id}"), ['x' => 1, 'y' => 1])->assertNotFound();
        $this->assertSame(7, $mine->refresh()->x);

        Sanctum::actingAs($this->master);
        foreach ([$mine, $other, $goblin, $ambush] as $token) {
            $this->patchJson($this->url("/{$token->id}"), ['x' => 12, 'y' => 6])->assertOk();
            $this->assertSame([12, 6], [$token->refresh()->x, $token->y]);
        }

        // Who left the table moves nothing, not even their own.
        $this->map->update(['shown' => true]);
        $this->table->members()->where('user_id', $this->player->id)->delete();
        Sanctum::actingAs($this->player);
        $this->patchJson($this->url("/{$mine->id}"), ['x' => 1, 'y' => 1])->assertNotFound();
    }

    public function test_players_never_hear_of_hidden_tokens(): void
    {
        $goblin = $this->goblin(['hidden' => true]);
        $before = $this->page($this->player)->assertJsonCount(0, 'maps.0.tokens')->json('revision');

        Sanctum::actingAs($this->master);
        $this->patchJson($this->url("/{$goblin->id}"), ['x' => 9, 'y' => 9])->assertOk();
        Sanctum::actingAs($this->player);
        $this->getJson("/api/tables/{$this->table->id}/maps?since={$before}")->assertNoContent();

        Sanctum::actingAs($this->master);
        $this->patchJson($this->url("/{$goblin->id}"), ['hidden' => false, 'name' => ' Grik ', 'color' => 'red', 'size' => 'large'])->assertOk();
        $this->page($this->player)->assertJsonPath('maps.0.tokens.0.name', 'Grik')->assertJsonPath('maps.0.tokens.0.squares', 2)->assertJsonPath('maps.0.tokens.0.x', 9);
    }

    public function test_a_character_keeps_its_own_name_and_stays_in_sight(): void
    {
        $token = $this->map->tokens()->create(['character_id' => $this->character($this->player)->id, 'x' => 1, 'y' => 1]);

        Sanctum::actingAs($this->master);
        $this->patchJson($this->url("/{$token->id}"), ['name' => 'Bob', 'color' => 'red', 'hidden' => true, 'size' => 'large'])->assertOk()
            ->assertJsonPath('maps.0.tokens.0.name', 'Morrigan')->assertJsonPath('maps.0.tokens.0.color', null)
            ->assertJsonPath('maps.0.tokens.0.hidden', false)->assertJsonPath('maps.0.tokens.0.size', 'large');
    }

    public function test_tokens_stay_on_the_map(): void
    {
        $goblin = $this->goblin();
        Sanctum::actingAs($this->master);
        $at = fn (array $change) => collect($this->patchJson($this->url("/{$goblin->id}"), $change)->assertOk()->json('maps.0.tokens.0'))->only('x', 'y')->values()->all();

        $this->assertSame([29, 19], $at(['x' => 500, 'y' => 500]));
        $this->assertSame([0, 0], $at(['x' => -1, 'y' => -1]));
        $this->assertSame([27, 17], $at(['x' => 29, 'y' => 19, 'size' => 'huge']));
        $this->assertSame([29, 19], $at(['x' => 29, 'y' => 19, 'size' => 'tiny']));

        // The grid moved right and down: the square cut off on the left is now mostly on the map.
        $this->map->update(['offset_x' => 0.75, 'offset_y' => 0.25]);
        $this->assertSame([-1, 0], $at(['x' => -1, 'y' => -1]));
        $this->assertSame([28, 19], $at(['x' => 500, 'y' => 500]));

        // Fewer squares: shown at the edge without being moved, so undoing it puts everyone back.
        $this->map->update(['squares_across' => 15, 'offset_x' => 0, 'offset_y' => 0]);
        $this->page($this->master)->assertJsonPath('maps.0.tokens.0.x', 14)->assertJsonPath('maps.0.tokens.0.y', 9);
        $this->map->update(['squares_across' => 30]);
        $this->page($this->master)->assertJsonPath('maps.0.tokens.0.x', 28)->assertJsonPath('maps.0.tokens.0.y', 19);
    }

    public function test_tokens_go_with_their_map_and_their_character(): void
    {
        $character = $this->character($this->player);
        $this->map->tokens()->create(['character_id' => $character->id, 'x' => 1, 'y' => 1]);
        $goblin = $this->goblin();
        $elsewhere = $this->addMap($this->tableOf($this->master));

        Sanctum::actingAs($this->master);
        $this->patchJson($this->url("/{$goblin->id}", $elsewhere), ['x' => 1, 'y' => 1])->assertNotFound();
        $this->deleteJson($this->url("/{$goblin->id}", $elsewhere))->assertNotFound();
        $this->deleteJson($this->url("/{$goblin->id}"))->assertOk()->assertJsonCount(1, 'maps.0.tokens');

        Sanctum::actingAs($this->player);
        $this->deleteJson("/api/tables/{$this->table->id}/characters/{$character->id}")->assertNoContent();
        $this->assertSame(0, MapToken::count());

        $this->goblin();
        Sanctum::actingAs($this->master);
        $this->deleteJson("/api/tables/{$this->table->id}/maps/{$this->map->id}")->assertOk();
        $this->assertSame(0, MapToken::count());
    }

    public function test_a_map_holds_at_most_a_hundred_tokens(): void
    {
        $this->map->tokens()->insert(array_map(
            fn (int $n) => ['table_map_id' => $this->map->id, 'name' => "Rat {$n}", 'color' => 'gray', 'size' => 'tiny', 'x' => 5, 'y' => 5],
            range(1, MapToken::MOST_PER_MAP),
        ));

        Sanctum::actingAs($this->master);
        $this->postJson($this->url(), ['name' => 'Rat', 'color' => 'gray', 'size' => 'tiny', 'x' => 1, 'y' => 1])
            ->assertUnprocessable()->assertJsonPath('errors.name.0', 'A map can have 100 tokens. Remove some first.');
    }

    public function test_open_pages_are_told_of_a_move_and_see_wounds(): void
    {
        $character = $this->character($this->player);
        $token = $this->map->tokens()->create(['character_id' => $character->id, 'x' => 1, 'y' => 1]);
        $before = $this->page($this->master)->json('revision');

        config(['services.live' => ['url' => 'http://live.test', 'secret' => 'shared-test-secret']]);
        Http::fake(['live.test/*' => Http::response(status: 204)]);
        Sanctum::actingAs($this->player);
        $this->patchJson($this->url("/{$token->id}"), ['x' => 2, 'y' => 1])->assertOk();
        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request) => json_decode($request->body(), true) === ['table' => $this->table->id, 'topic' => 'map']);

        $moved = $this->page($this->master)->json('revision');
        $this->assertNotSame($before, $moved);

        $this->postJson("/api/tables/{$this->table->id}/characters/{$character->id}/play", ['action' => 'damage', 'amount' => 4])->assertOk();
        $this->getJson("/api/tables/{$this->table->id}/maps?since={$moved}")->assertOk()->assertJsonPath('maps.0.tokens.0.hit_points.current', 7);
    }
}
