<?php

namespace Tests\Feature;

use App\Characters\Srd5e\Srd5ePlay;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Play tracking: hit points, death saves, Hit Dice, slots, limited uses, conditions, rests, and who sees what. */
class PlayTest extends TestCase
{
    use RefreshDatabase;

    private User $master;

    private User $player;

    private GameTable $table;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('system:import', ['slug' => 'fantasia-5e']);

        $this->master = User::factory()->create();
        $this->player = User::factory()->create();
        $this->table = GameTable::createWithMaster(
            $this->master,
            RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(),
            ['name' => 'The Sunken Keep'],
        );
        $this->table->addPlayer($this->player);
    }

    /**
     * A soldier of $class at $level, every level by fixed hit points: Con 15 (+2), Dex 15, Cha 15.
     * Built straight in the database: these tests are about play, not about levelling up.
     */
    private function character(string $class, int $level = 1, array $input = [], array $steps = [], array $build = []): int
    {
        Sanctum::actingAs($this->player);
        $id = $this->postJson($this->url(), $input + [
            'name' => 'Morrigan', 'class' => "class.{$class}", 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 12, 'wis' => 10, 'cha' => 15],
            'background_bonus' => ['con' => 2, 'dex' => 1], 'skills' => $this->skills($class),
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
        if ($level > 1 || $build !== []) {
            $character = Character::findOrFail($id);
            $fixed = ['wizard' => 4, 'sorcerer' => 4, 'fighter' => 6, 'paladin' => 6, 'ranger' => 6, 'barbarian' => 7][$class] ?? 5;
            $levels = array_map(fn ($n) => ['level' => $n, 'hit_points' => ['method' => 'fixed', 'value' => $fixed]] + ($steps[$n] ?? []), $level > 1 ? range(2, $level) : []);
            $character->update(['level' => $level, 'granted_level' => $level, 'build' => $build + ['levels' => $levels] + $character->build]);
        }

        return $id;
    }

    private function skills(string $class): array
    {
        $pick = [
            'bard' => ['skill.arcana', 'skill.deception', 'skill.history'], 'fighter' => ['skill.history', 'skill.perception'],
            'paladin' => ['skill.insight', 'skill.religion'], 'wizard' => ['skill.arcana', 'skill.history'], 'ranger' => ['skill.nature', 'skill.stealth', 'skill.survival'],
        ];

        return $pick[$class] ?? ['skill.arcana', 'skill.deception'];
    }

    private function url(int|string $id = '', string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters".($id === '' ? '' : "/{$id}").$path;
    }

    private function act(int $id, string $action, array $input = [])
    {
        return $this->postJson($this->url($id, '/play'), ['action' => $action] + $input);
    }

    /** Do it and return the play part of the sheet. */
    private function done(int $id, string $action, array $input = []): array
    {
        return $this->act($id, $action, $input)->assertOk()->json('sheet.play');
    }

    private function refused(int $id, string $action, array $input = [], string $field = 'action'): void
    {
        $this->act($id, $action, $input)->assertUnprocessable()->assertJsonValidationErrors($field);
    }

    private function play(int $id): array
    {
        return $this->getJson($this->url($id))->assertOk()->json('sheet.play');
    }

    private function left(array $play, string $id): ?int
    {
        return collect($play['uses'])->firstWhere('id', $id)['left'] ?? null;
    }

    public function test_damage_takes_temporary_hit_points_first_and_healing_stops_at_the_maximum(): void
    {
        // d8, Con +2, and a dwarf's one more.
        $id = $this->character('warlock');
        $this->assertSame(['current' => 11, 'max' => 11, 'temporary' => 0], $this->play($id)['hit_points']);

        $this->assertSame(['current' => 11, 'max' => 11, 'temporary' => 5], $this->done($id, 'temporary', ['amount' => 5])['hit_points']);
        $this->assertSame(['current' => 9, 'max' => 11, 'temporary' => 0], $this->done($id, 'damage', ['amount' => 7])['hit_points']);
        $this->assertSame(10, $this->done($id, 'heal', ['amount' => 1])['hit_points']['current']);
        $this->assertSame(11, $this->done($id, 'heal', ['amount' => 50])['hit_points']['current']);
        $this->act($id, 'damage', ['amount' => -3])->assertUnprocessable();
        $this->refused($id, 'dance');
    }

    public function test_dropping_to_zero_death_saves_and_stabilizing(): void
    {
        $id = $this->character('warlock');
        $this->refused($id, 'death-save', ['outcome' => 'success']);
        $this->assertSame('down', $this->done($id, 'damage', ['amount' => 12])['state']);

        $this->done($id, 'death-save', ['outcome' => 'success']);
        $play = $this->done($id, 'death-save', ['outcome' => 'failure']);
        $this->assertSame(['successes' => 1, 'failures' => 1], $play['death_saves']);
        $this->refused($id, 'death-save', ['outcome' => 'maybe'], 'outcome');
        // A 0 Hit Points character can't rest or spend Hit Dice.
        $this->refused($id, 'long-rest');
        $this->refused($id, 'short-rest');
        $this->refused($id, 'roll-hit-die');

        $this->done($id, 'death-save', ['outcome' => 'success']);
        $play = $this->done($id, 'death-save', ['outcome' => 'success']);
        $this->assertSame(['stable', ['successes' => 0, 'failures' => 0]], [$play['state'], $play['death_saves']]);
        $this->refused($id, 'death-save', ['outcome' => 'success']);

        // Damage ends being stable and fails a save; a critical hit fails two.
        $play = $this->done($id, 'damage', ['amount' => 1]);
        $this->assertSame(['down', 1], [$play['state'], $play['death_saves']['failures']]);
        $this->assertSame('stable', $this->done($id, 'stabilize')['state']);
        $play = $this->done($id, 'damage', ['amount' => 1, 'critical' => true]);
        $this->assertSame(['down', 2], [$play['state'], $play['death_saves']['failures']]);

        // Healing brings the character up and the saves start over.
        $play = $this->done($id, 'heal', ['amount' => 3]);
        $this->assertSame(['up', 3, 0], [$play['state'], $play['hit_points']['current'], $play['death_saves']['failures']]);
    }

    public function test_dying_and_coming_back(): void
    {
        $id = $this->character('warlock');
        $this->refused($id, 'revive');
        // Three failures.
        $this->done($id, 'damage', ['amount' => 11]);
        $this->done($id, 'damage', ['amount' => 1, 'critical' => true]);
        $this->assertSame('dead', $this->done($id, 'death-save', ['outcome' => 'failure'])['state']);
        $this->refused($id, 'heal', ['amount' => 5]);
        $this->refused($id, 'damage', ['amount' => 5]);
        $this->refused($id, 'long-rest');
        $play = $this->done($id, 'revive');
        $this->assertSame(['up', 1], [$play['state'], $play['hit_points']['current']]);

        // What is left over after 0 reaches the maximum: 1 + 11.
        $this->assertSame('down', $this->done($id, 'damage', ['amount' => 11])['state']);
        $this->done($id, 'heal', ['amount' => 1]);
        $this->assertSame('dead', $this->done($id, 'damage', ['amount' => 12])['state']);
        $this->done($id, 'revive');

        // The sixth level of Exhaustion.
        $this->assertSame(5, $this->done($id, 'exhaustion', ['change' => 5])['exhaustion']);
        $this->assertSame('dead', $this->done($id, 'exhaustion', ['change' => 1])['state']);
        $play = $this->done($id, 'revive');
        $this->assertSame(['up', 5], [$play['state'], $play['exhaustion']]);
    }

    public function test_dice_rolled_by_the_server(): void
    {
        $id = $this->character('warlock', 5);
        $this->refused($id, 'roll-hit-die');
        $before = $this->done($id, 'damage', ['amount' => 30]);
        $this->assertSame(['die' => 8, 'max' => 5, 'left' => 5], $before['hit_dice']);

        $response = $this->act($id, 'roll-hit-die')->assertOk();
        $result = $response->json('play_result');
        $this->assertSame(['hit-die', 8, 2], [$result['kind'], $result['die'], $result['modifier']]);
        $this->assertSame($result['roll'] + 2, $result['gain']);
        $this->assertSame($before['hit_points']['current'] + $result['gain'], $response->json('sheet.play.hit_points.current'));
        $this->assertSame(4, $response->json('sheet.play.hit_dice.left'));
        // Rolled at the table instead: spend the die here and heal by hand.
        $this->assertSame(0, $this->done($id, 'hit-dice', ['change' => -9])['hit_dice']['left']);
        $this->refused($id, 'roll-hit-die');
        $this->assertSame(1, $this->done($id, 'hit-dice', ['change' => 1])['hit_dice']['left']);

        $this->done($id, 'heal', ['amount' => 100]);
        for ($try = 0; $try < 6; $try++) {
            // Down again each time, with no saves made yet.
            $max = $this->done($id, 'heal', ['amount' => 100])['hit_points']['max'];
            $this->done($id, 'damage', ['amount' => $max]);
            $response = $this->act($id, 'death-save', ['outcome' => 'roll'])->assertOk();
            $roll = $response->json('play_result.roll');
            $play = $response->json('sheet.play');
            $this->assertSame(match (true) {
                $roll === 20 => ['up', 1, 0, 0],
                $roll >= 10 => ['down', 0, 1, 0],
                $roll === 1 => ['down', 0, 0, 2],
                default => ['down', 0, 0, 1],
            }, [$play['state'], $play['hit_points']['current'], $play['death_saves']['successes'], $play['death_saves']['failures']]);
        }
    }

    public function test_spell_slots_and_what_a_long_rest_gives_back(): void
    {
        $id = $this->character('wizard', 3);
        $this->assertSame([
            ['level' => 1, 'max' => 4, 'left' => 4, 'short' => false], ['level' => 2, 'max' => 2, 'left' => 2, 'short' => false],
        ], $this->play($id)['slots']);
        $this->done($id, 'slot', ['level' => 2, 'change' => -1]);
        $this->done($id, 'slot', ['level' => 2, 'change' => -1]);
        // There are no more to spend, and no more to get back than there are.
        $this->assertSame(0, $this->done($id, 'slot', ['level' => 2, 'change' => -1])['slots'][1]['left']);
        $this->assertSame(1, $this->done($id, 'slot', ['level' => 2, 'change' => 1])['slots'][1]['left']);
        $this->assertSame(4, $this->done($id, 'slot', ['level' => 1, 'change' => 9])['slots'][0]['left']);
        $this->refused($id, 'slot', ['level' => 3, 'change' => -1], 'level');

        $this->done($id, 'use', ['use' => 'feature.wizard-arcane-recovery', 'change' => -1]);
        $this->done($id, 'damage', ['amount' => 9]);
        $this->done($id, 'temporary', ['amount' => 4]);
        $this->done($id, 'hit-dice', ['change' => -2]);
        $this->done($id, 'exhaustion', ['change' => 2]);
        $this->done($id, 'condition', ['condition' => 'condition.poisoned', 'on' => true]);

        // A Short Rest leaves a Wizard's slots spent.
        $play = $this->done($id, 'short-rest');
        $this->assertSame([1, 0, 4], [$play['slots'][1]['left'], $this->left($play, 'feature.wizard-arcane-recovery'), $play['hit_points']['temporary']]);

        $play = $this->done($id, 'long-rest');
        $this->assertSame($play['hit_points']['max'], $play['hit_points']['current']);
        $this->assertSame([0, 3, 2, 1, 1], [
            $play['hit_points']['temporary'], $play['hit_dice']['left'], $play['slots'][1]['left'], $this->left($play, 'feature.wizard-arcane-recovery'), $play['exhaustion'],
        ]);
        // What caused a condition decides when it ends, not the rest.
        $this->assertSame(['condition.poisoned'], $play['conditions']);
    }

    public function test_a_short_rest_gives_back_what_its_features_say(): void
    {
        // A Warlock's Pact Magic slots.
        $id = $this->character('warlock', 3);
        $this->assertSame([['level' => 2, 'max' => 2, 'left' => 2, 'short' => true]], $this->play($id)['slots']);
        $this->done($id, 'slot', ['level' => 2, 'change' => -2]);
        $this->assertSame(2, $this->done($id, 'short-rest')['slots'][0]['left']);

        // One Second Wind, every Action Surge.
        $id = $this->character('fighter', 2);
        $this->done($id, 'use', ['use' => 'feature.fighter-second-wind', 'change' => -2]);
        $play = $this->done($id, 'use', ['use' => 'feature.fighter-action-surge', 'change' => -1]);
        $this->assertSame([0, 0], [$this->left($play, 'feature.fighter-second-wind'), $this->left($play, 'feature.fighter-action-surge')]);
        $play = $this->done($id, 'short-rest');
        $this->assertSame([1, 1], [$this->left($play, 'feature.fighter-second-wind'), $this->left($play, 'feature.fighter-action-surge')]);

        // Bardic Inspiration only comes back on a Short Rest from level 5; a Ranger rests off Exhaustion at 10.
        foreach ([4 => 0, 5 => 2] as $level => $left) {
            $id = $this->character('bard', $level);
            $this->done($id, 'use', ['use' => 'feature.bard-bardic-inspiration', 'change' => -2]);
            $this->assertSame($left, $this->left($this->done($id, 'short-rest'), 'feature.bard-bardic-inspiration'));
        }
        $id = $this->character('ranger', 10);
        $this->done($id, 'exhaustion', ['change' => 2]);
        $this->assertSame(1, $this->done($id, 'short-rest')['exhaustion']);
    }

    public function test_limited_uses_follow_the_class_level_and_species(): void
    {
        $max = fn (int $id) => collect($this->play($id)['uses'])->pluck('max', 'id')->all();

        $this->assertEquals(['feature.paladin-lay-on-hands' => 25, 'feature.paladin-paladins-smite' => 1, 'feature.paladin-channel-divinity' => 2,
            'feature.paladin-faithful-steed' => 1, 'trait.stonecunning' => 3], $max($this->character('paladin', 5)));
        // An orc bard: Charisma +2, Adrenaline Rush by proficiency.
        $this->assertEquals(['feature.bard-bardic-inspiration' => 2, 'trait.adrenaline-rush' => 2, 'trait.relentless-endurance' => 1],
            $max($this->character('bard', 1, ['species' => 'species.orc'])));
        $id = $this->character('sorcerer', 5, ['species' => 'species.dragonborn', 'subspecies' => 'subspecies.draconic-ancestor-red']);
        $this->assertEquals(['feature.sorcerer-innate-sorcery' => 2, 'feature.sorcerer-font-of-magic' => 5, 'feature.sorcerer-sorcerous-restoration' => 1,
            'trait.draconic-breath-weapon-fire' => 3, 'trait.draconic-flight' => 1], $max($id));
        $use = collect($this->play($id)['uses'])->firstWhere('id', 'feature.sorcerer-font-of-magic');
        $this->assertSame('sorcery_points', $use['resource']);

        // Spells cast without a slot: a Drow's, and an invocation's once a day.
        $id = $this->character('warlock', 5, ['species' => 'species.elf', 'subspecies' => 'subspecies.elven-lineage-drow'], [], ['choices' => [
            'invocations' => [['key' => 'invocation.gift-of-the-depths', 'target' => null], ['key' => 'invocation.misty-visions', 'target' => null]],
        ]]);
        $this->assertEquals(['feature.warlock-magical-cunning' => 1, 'species:spell.faerie-fire' => 1, 'species:spell.darkness' => 1, 'invocation:spell.water-breathing' => 1], $max($id));
        $this->assertSame(0, $this->left($this->done($id, 'use', ['use' => 'species:spell.darkness', 'change' => -1]), 'species:spell.darkness'));
        $this->refused($id, 'use', ['use' => 'feature.barbarian-rage', 'change' => -1], 'use');
    }

    public function test_every_feature_with_uses_exists(): void
    {
        $keys = array_keys((new \ReflectionClassConstant(Srd5ePlay::class, 'USES'))->getValue());
        $found = $this->table->system->entries()->whereIn('key', $keys)->pluck('key')->all();
        $this->assertSame([], array_values(array_diff($keys, $found)));
    }

    public function test_conditions_and_heroic_inspiration(): void
    {
        $id = $this->character('fighter', 1, ['species' => 'species.human', 'size' => 'Medium']);
        $options = $this->play($id)['condition_options'];
        $this->assertCount(14, $options);
        $this->assertNotContains('condition.exhaustion', $options);
        $this->assertSame('Exhaustion', $this->getJson($this->url($id))->json('sheet.names')['condition.exhaustion']['name']);
        $this->refused($id, 'condition', ['condition' => 'condition.exhaustion', 'on' => true], 'condition');

        $this->done($id, 'condition', ['condition' => 'condition.prone', 'on' => true]);
        $this->done($id, 'condition', ['condition' => 'condition.prone', 'on' => true]);
        $response = $this->act($id, 'condition', ['condition' => 'condition.grappled', 'on' => true])->assertOk();
        $this->assertSame(['condition.grappled', 'condition.prone'], $response->json('sheet.play.conditions'));
        $this->assertSame('Prone', $response->json('sheet.names')['condition.prone']['name']);
        $this->assertSame(['condition.grappled'], $this->done($id, 'condition', ['condition' => 'condition.prone', 'on' => false])['conditions']);

        $this->assertTrue($this->done($id, 'inspiration', ['on' => true])['inspiration']);
        $this->assertFalse($this->done($id, 'inspiration', ['on' => false])['inspiration']);
        // A Human wakes up with it.
        $this->assertTrue($this->done($id, 'long-rest')['inspiration']);
    }

    public function test_the_hit_point_maximum_counts_toughness_and_a_level_adds_to_what_is_left(): void
    {
        // Sorcerer 5, dwarf: 6+2+1, then 4+2+1 each, and Draconic Resilience's 3 at level 3 and 1 after.
        $id = $this->character('sorcerer', 5, [], [3 => ['subclass' => 'subclass.draconic-sorcery']]);
        $sheet = $this->getJson($this->url($id))->json('sheet');
        $this->assertSame(9 + 4 * 7 + 3 + 1 + 1, $sheet['hit_points']['max']);
        $this->assertSame([7, 10, 8, 8], array_column(array_column($sheet['levels'], 'hit_points'), 'gain'));

        $id = $this->character('warlock');
        $this->done($id, 'damage', ['amount' => 6]);
        Sanctum::actingAs($this->master);
        $this->postJson($this->url($id, '/grant'))->assertOk();
        Sanctum::actingAs($this->player);
        $this->getJson($this->url($id, '/level-up'))->assertOk()->assertJsonPath('hit_points.bonus', 1);
        // 5 fixed, +2 Constitution, +1 Dwarven Toughness.
        $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed'])->assertOk()
            ->assertJsonPath('level_up.hit_points.gain', 8)
            ->assertJsonPath('sheet.play.hit_points', ['current' => 13, 'max' => 19, 'temporary' => 0]);
    }

    public function test_the_player_and_the_game_master_act_and_the_table_sees_hit_points_and_conditions(): void
    {
        $id = $this->character('warlock');
        Sanctum::actingAs($this->master);
        $this->assertSame(7, $this->done($id, 'damage', ['amount' => 4])['hit_points']['current']);
        $this->done($id, 'condition', ['condition' => 'condition.poisoned', 'on' => true]);

        $other = User::factory()->create();
        $this->table->addPlayer($other);
        Sanctum::actingAs($other);
        $this->act($id, 'heal', ['amount' => 4])->assertForbidden();
        $party = $this->getJson($this->url())->assertOk()->assertJsonMissingPath('data.0.sheet');
        $this->assertSame([
            'hit_points' => ['current' => 7, 'max' => 11, 'temporary' => 0], 'state' => 'up', 'conditions' => ['condition.poisoned'], 'exhaustion' => 0,
        ], $party->json('data.0.vitals'));
        $this->assertSame('Poisoned', $party->json('names')['condition.poisoned']);

        Sanctum::actingAs(User::factory()->create());
        $this->act($id, 'heal', ['amount' => 4])->assertNotFound();
    }

    public function test_an_open_page_learns_whether_anything_changed(): void
    {
        $id = $this->character('warlock');
        $sheet = $this->getJson($this->url($id))->json('revision');
        $party = $this->getJson($this->url())->json('revision');
        $this->getJson($this->url($id, "?since={$sheet}"))->assertNoContent();
        $this->getJson($this->url('', "?since={$party}"))->assertNoContent();

        Sanctum::actingAs($this->master);
        $changed = $this->act($id, 'damage', ['amount' => 1])->assertOk()->json('revision');
        $this->assertNotSame($sheet, $changed);

        Sanctum::actingAs($this->player);
        // The answer to an action and a fresh look carry the same stamp.
        $this->getJson($this->url($id, "?since={$sheet}"))->assertOk()->assertJsonPath('revision', $changed)->assertJsonPath('sheet.play.hit_points.current', 10);
        $this->getJson($this->url($id, "?since={$changed}"))->assertNoContent();
        $this->getJson($this->url('', "?since={$party}"))->assertOk()->assertJsonPath('data.0.vitals.hit_points.current', 10);
        // Knowing a stamp doesn't open a sheet.
        Sanctum::actingAs(User::factory()->create());
        $this->getJson($this->url($id, "?since={$changed}"))->assertNotFound();
    }
}
