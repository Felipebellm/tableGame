<?php

namespace Tests\Feature;

use App\Characters\Srd5e\Srd5eRules;
use App\Characters\Srd5e\Srd5eSpeed;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** What traits and features add on their own: Speed, ability scores at level 20, and a Halfling's Luck. */
class BonusesTest extends TestCase
{
    use RefreshDatabase;

    private User $player;

    private User $master;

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

    /** A dwarf soldier of $class at $level, with $input at creation and $build on top: Str 17, Dex 13, Con 15, Wis 12. */
    private function character(string $class, int $level = 1, array $input = [], array $build = []): int
    {
        $skills = [
            'fighter' => ['skill.history', 'skill.perception'], 'monk' => ['skill.acrobatics', 'skill.stealth'],
            'barbarian' => ['skill.nature', 'skill.survival'], 'ranger' => ['skill.nature', 'skill.stealth', 'skill.survival'],
            'rogue' => ['skill.acrobatics', 'skill.deception', 'skill.insight', 'skill.stealth'],
        ][$class] ?? ['skill.arcana', 'skill.deception'];
        Sanctum::actingAs($this->player);
        $id = $this->postJson($this->url(), $input + [
            'name' => 'Morrigan', 'class' => "class.{$class}", 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 15, 'dex' => 13, 'con' => 14, 'int' => 8, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['str' => 2, 'con' => 1], 'skills' => $skills,
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
        $levels = array_map(fn ($n) => ['level' => $n, 'hit_points' => ['method' => 'fixed', 'value' => 5]], $level > 1 ? range(2, $level) : []);
        $character = Character::findOrFail($id);
        $character->update(['level' => $level, 'granted_level' => $level, 'build' => $build + ['levels' => $levels] + $character->build]);

        return $id;
    }

    private function url(int|string $id = '', string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters".($id === '' ? '' : "/{$id}").$path;
    }

    private function sheet(int $id): array
    {
        return $this->getJson($this->url($id))->assertOk()->json('sheet');
    }

    private function play(int $id, string $action, array $input = [])
    {
        return $this->postJson($this->url($id, '/play'), ['action' => $action] + $input)->assertOk();
    }

    /** Get the item and put it on. */
    private function wear(int $id, string $item): array
    {
        $sheet = $this->postJson($this->url($id, '/inventory'), ['action' => 'add', 'key' => "equipment.{$item}"])->assertOk()->json('sheet');
        $one = collect($sheet['inventory']['items'])->firstWhere('key', "equipment.{$item}");

        return $this->postJson($this->url($id, '/inventory'), ['action' => 'equip', 'item' => $one['id'], 'on' => true])->assertOk()->json('sheet');
    }

    /** Take off whatever armor and shield are on. */
    private function undress(int $id): array
    {
        foreach ($this->sheet($id)['inventory']['items'] as $item) {
            if ($item['equipped'] && in_array($item['slot'], ['armor', 'shield'], true)) {
                $this->postJson($this->url($id, '/inventory'), ['action' => 'equip', 'item' => $item['id'], 'on' => false])->assertOk();
            }
        }

        return $this->sheet($id);
    }

    /** The Speed, what raised it, what the armor cancels, and the special speeds. */
    private function speed(array $sheet): array
    {
        return [$sheet['speed'], array_column($sheet['speed_bonuses'], 'feet', 'key'), $sheet['speed_lost'], $sheet['special_speeds']];
    }

    public function test_a_wood_elf_moves_faster_than_other_elves(): void
    {
        $none = ['climb' => null, 'swim' => null];
        $wood = $this->sheet($this->character('fighter', 1, ['species' => 'species.elf', 'subspecies' => 'subspecies.elven-lineage-wood-elf']));
        $this->assertSame([35, ['trait.wood-elf-speed-increase' => 5], [], $none], $this->speed($wood));
        $this->assertArrayHasKey('trait.wood-elf-speed-increase', $wood['names']);

        $high = $this->sheet($this->character('fighter', 1, ['species' => 'species.elf', 'subspecies' => 'subspecies.elven-lineage-high-elf']));
        $this->assertSame([30, [], [], $none], $this->speed($high));
        // A Goliath's own Speed.
        $goliath = $this->sheet($this->character('fighter', 1, ['species' => 'species.goliath', 'subspecies' => 'subspecies.giant-ancestry-stones-endurance']));
        $this->assertSame([35, [], [], $none], $this->speed($goliath));
    }

    public function test_a_barbarian_is_faster_without_heavy_armor(): void
    {
        $none = ['climb' => null, 'swim' => null];
        $this->assertSame(30, $this->sheet($this->character('barbarian', 4))['speed']);

        $id = $this->character('barbarian', 5);
        $fast = ['feature.barbarian-fast-movement' => 10];
        $this->assertSame([40, $fast, [], $none], $this->speed($this->undress($id)));
        $this->assertSame([40, $fast, [], $none], $this->speed($this->wear($id, 'breastplate')));
        $this->assertSame([40, $fast, [], $none], $this->speed($this->wear($id, 'shield')));
        $this->assertSame([30, [], array_keys($fast), $none], $this->speed($this->wear($id, 'chain-mail')));
    }

    public function test_a_monk_is_faster_without_armor_or_shield(): void
    {
        $monk = 'feature.monk-unarmored-movement';
        $this->assertSame([30, [], []], array_slice($this->speed($this->undress($this->character('monk'))), 0, 3));
        foreach ([2 => 10, 6 => 15, 10 => 20, 14 => 25, 18 => 30] as $level => $feet) {
            $id = $this->character('monk', $level);
            $this->assertSame([30 + $feet, [$monk => $feet], []], array_slice($this->speed($this->undress($id)), 0, 3), "level {$level}");
        }
        $this->assertSame([30, [], [$monk]], array_slice($this->speed($this->wear($id, 'shield')), 0, 3));
        $this->undress($id);
        $this->assertSame([30, [], [$monk]], array_slice($this->speed($this->wear($id, 'leather-armor')), 0, 3));

        // On top of a Wood Elf's.
        $elf = $this->character('monk', 2, ['species' => 'species.elf', 'subspecies' => 'subspecies.elven-lineage-wood-elf']);
        $this->assertSame([45, ['trait.wood-elf-speed-increase' => 5, $monk => 10]], array_slice($this->speed($this->undress($elf)), 0, 2));
    }

    public function test_climbing_and_swimming_follow_the_speed(): void
    {
        $id = $this->character('ranger', 6, ['abilities' => ['str' => 8, 'dex' => 15, 'con' => 14, 'int' => 10, 'wis' => 13, 'cha' => 12], 'background_bonus' => ['dex' => 2, 'con' => 1]]);
        $this->assertSame([40, ['feature.ranger-roving' => 10], [], ['climb' => 40, 'swim' => 40]], $this->speed($this->undress($id)));
        // Plate, for Strength 15: no bonus, and 10 feet slower, for every speed.
        $sheet = $this->wear($id, 'plate-armor');
        $this->assertSame([20, [], ['feature.ranger-roving'], ['climb' => 20, 'swim' => 20]], $this->speed($sheet));
        $this->assertSame(10, $sheet['speed_penalty']);

        $levels = [['level' => 2, 'hit_points' => ['method' => 'fixed', 'value' => 5]], ['level' => 3, 'hit_points' => ['method' => 'fixed', 'value' => 5], 'subclass' => 'subclass.thief']];
        $this->assertSame(['climb' => 30, 'swim' => null], $this->sheet($this->character('rogue', 3, [], ['levels' => $levels]))['special_speeds']);
        $warlock = $this->character('warlock', 5, [], ['choices' => ['invocations' => [['key' => 'invocation.gift-of-the-depths']]]]);
        $this->assertSame(['climb' => null, 'swim' => 30], $this->sheet($warlock)['special_speeds']);
    }

    public function test_primal_champion_raises_scores_up_to_25(): void
    {
        $id = $this->character('barbarian', 19);
        $before = $this->sheet($id);
        $this->assertSame([17, 15], [$before['abilities'][0]['score'], $before['abilities'][2]['score']]);

        Character::findOrFail($id)->update(['granted_level' => 20]);
        $options = $this->getJson($this->url($id, '/level-up'))->assertOk()->json();
        $this->assertSame(['str' => [17, 21], 'con' => [15, 19]], $options['changes']['abilities']);
        $this->assertSame(4, $options['hit_points']['con_modifier']);

        $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed'])->assertOk()->assertJsonPath('level', 20);
        $after = $this->sheet($id);
        $this->assertSame([21, 5, 19, 4], [$after['abilities'][0]['score'], $after['abilities'][0]['modifier'], $after['abilities'][2]['score'], $after['abilities'][2]['modifier']]);
        // Constitution from +2 to +4: 2 more for each of the 19 levels before, and 7 + 4 + 1 (a dwarf) for this one.
        $this->assertSame($before['hit_points']['max'] + 38 + 12, $after['hit_points']['max']);
        // Carrying and Strength saves follow.
        $this->assertSame(21 * 15, $after['inventory']['weight']['limit']);
        $this->assertSame($before['abilities'][0]['save'] + 2, $after['abilities'][0]['save']);
        $this->assertSame(['key' => 'feature.barbarian-primal-champion', 'increase' => ['str' => 4, 'con' => 4]], end($after['levels'])['raised']);
        $this->assertNull($after['levels'][0]['raised']);

        // From 23 only 2 more, and nothing from above 25.
        $feature = [['key' => 'feature.barbarian-primal-champion']];
        $this->assertSame(['str' => 2], Srd5eRules::featureIncrease($feature, ['str' => 23, 'con' => 25]));
        $this->assertSame([], Srd5eRules::featureIncrease($feature, ['str' => 26, 'con' => 30]));
    }

    public function test_body_and_mind_raises_a_monks_dexterity_and_wisdom(): void
    {
        $sheet = $this->undress($this->character('monk', 20));
        $scores = array_column($sheet['abilities'], 'score', 'index');
        $this->assertSame([17, 17, 15, 16], [$scores['str'], $scores['dex'], $scores['con'], $scores['wis']]);
        // Unarmored Defense: 10 + 3 + 3.
        $this->assertSame([16, 3], [$sheet['armor_class']['value'], $sheet['initiative']]);
    }

    public function test_a_halflings_luck_rolls_a_one_again(): void
    {
        $rules = new Srd5eRules;
        $dice = function (int ...$rolls) {
            return function () use (&$rolls) {
                $this->assertNotSame([], $rolls, 'one die too many');

                return array_shift($rolls);
            };
        };
        $halfling = $rules->state(Character::findOrFail($this->character('fighter', 1, ['species' => 'species.halfling', 'size' => null])));
        $luck = fn (array $rolls) => ['rolls' => $rolls, 'rerolled' => 'trait.luck'];
        $this->assertSame($luck([14]), $rules->d20($halfling, false, $dice(1, 14)));
        // The new roll counts, whatever it is.
        $this->assertSame($luck([1]), $rules->d20($halfling, false, $dice(1, 1)));
        // With Advantage, one of the two dice only.
        $this->assertSame($luck([9, 1]), $rules->d20($halfling, true, $dice(1, 1, 9)));
        $this->assertSame($luck([12, 3]), $rules->d20($halfling, true, $dice(12, 1, 3)));
        $this->assertSame(['rolls' => [2], 'rerolled' => null], $rules->d20($halfling, false, $dice(2)));

        $dwarf = $rules->state(Character::findOrFail($this->character('fighter')));
        $this->assertSame(['rolls' => [1], 'rerolled' => null], $rules->d20($dwarf, false, $dice(1)));
    }

    public function test_death_saves_rolled_here_count_luck_and_exhaustion(): void
    {
        $id = $this->character('fighter', 1, ['species' => 'species.halfling', 'size' => null]);
        $this->play($id, 'exhaustion', ['change' => 2]);
        for ($try = 0; $try < 8; $try++) {
            $this->play($id, 'heal', ['amount' => 100]);
            $this->play($id, 'damage', ['amount' => $this->sheet($id)['play']['hit_points']['max']]);
            $response = $this->play($id, 'death-save', ['outcome' => 'roll']);
            ['roll' => $roll, 'rerolled' => $rerolled, 'modifier' => $modifier, 'total' => $total] = $response->json('play_result');
            $this->assertSame([-4, $roll - 4], [$modifier, $total]);
            // A 1 stays only when the second roll was one too.
            $this->assertTrue($roll !== 1 || $rerolled === 'trait.luck');
            $saves = $response->json('sheet.play.death_saves');
            $this->assertSame(match (true) {
                // The die itself, before what Exhaustion takes.
                $roll === 20 => [0, 0],
                $roll === 1 => [0, 2],
                $total >= 10 => [1, 0],
                default => [0, 1],
            }, [$saves['successes'], $saves['failures']], "rolled {$roll}");
        }
    }

    public function test_every_entry_the_rules_name_exists(): void
    {
        $keys = array_values(array_unique([
            ...array_keys(Srd5eSpeed::SETS), ...array_keys(Srd5eSpeed::ADDS), ...array_merge(...array_values(Srd5eSpeed::SPECIAL)),
            ...array_keys(Srd5eRules::FEATURE_INCREASES), Srd5eRules::LUCK,
        ]));
        $found = $this->table->system->entries()->whereIn('key', $keys)->pluck('key')->all();
        $this->assertSame([], array_values(array_diff($keys, $found)));
    }
}
