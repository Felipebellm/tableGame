<?php

namespace Tests\Feature;

use App\Characters\Srd5e\Srd5eConcentration;
use App\Characters\Srd5e\Srd5eRules;
use App\Characters\Srd5e\Srd5eSpells;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Concentration: the spell held, the saves damage asks for, what ends it, and what helps keep it. */
class ConcentrationTest extends TestCase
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

    /** A dwarf soldier of $class at $level with $build on top: Con 15 (+2), Dex 15 (+2), Cha 15 (+2), Wis 10. */
    private function character(string $class, int $level = 1, array $build = []): int
    {
        $skills = [
            'bard' => ['skill.arcana', 'skill.deception', 'skill.history'], 'cleric' => ['skill.history', 'skill.religion'],
            'fighter' => ['skill.history', 'skill.perception'], 'monk' => ['skill.history', 'skill.religion'],
            'paladin' => ['skill.insight', 'skill.religion'], 'ranger' => ['skill.nature', 'skill.stealth', 'skill.survival'],
            'barbarian' => ['skill.nature', 'skill.survival'], 'wizard' => ['skill.arcana', 'skill.history'], 'rogue' => ['skill.acrobatics', 'skill.deception', 'skill.insight', 'skill.stealth'],
        ][$class] ?? ['skill.arcana', 'skill.deception'];
        Sanctum::actingAs($this->player);
        $id = $this->postJson($this->url(), [
            'name' => 'Morrigan', 'class' => "class.{$class}", 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 12, 'wis' => 10, 'cha' => 15],
            'background_bonus' => ['con' => 2, 'dex' => 1], 'skills' => $skills,
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
        $character = Character::findOrFail($id);
        $levels = array_map(fn ($n) => ['level' => $n, 'hit_points' => ['method' => 'fixed', 'value' => 5]], $level > 1 ? range(2, $level) : []);
        $character->update(['level' => $level, 'granted_level' => $level, 'build' => $build + ['levels' => $levels] + $character->build]);

        return $id;
    }

    private function url(int|string $id = '', string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters".($id === '' ? '' : "/{$id}").$path;
    }

    private function act(int $id, string $action, array $input = [])
    {
        return $this->postJson($this->url($id, '/play'), ['action' => $action] + $input);
    }

    /** Do it and return the sheet's Concentration. */
    private function done(int $id, string $action, array $input = []): ?array
    {
        return $this->act($id, $action, $input)->assertOk()->json('sheet.play.concentration');
    }

    private function hold(int $id, string $spell, array $input = []): array
    {
        $concentration = $this->done($id, 'concentrate', ['spell' => $spell] + $input);
        $this->assertSame($spell, $concentration['spell']['key']);

        return $concentration;
    }

    private function refused(int $id, string $action, array $input = [], string $field = 'action'): void
    {
        $this->act($id, $action, $input)->assertUnprocessable()->assertJsonValidationErrors($field);
    }

    private function sheet(int $id): array
    {
        return $this->getJson($this->url($id))->assertOk()->json('sheet');
    }

    public function test_one_spell_is_held_at_a_time_until_the_character_lets_go(): void
    {
        $id = $this->character('cleric', 1, ['spells' => ['cantrips' => ['spell.guidance', 'spell.light'], 'prepared' => ['spell.bless', 'spell.cure-wounds']]]);
        $this->assertSame(
            ['spell' => null, 'save' => ['modifier' => 2, 'advantage' => null], 'options' => ['spell.bless', 'spell.guidance'], 'can_extend' => false, 'blocked' => null],
            $this->sheet($id)['play']['concentration'],
        );

        $this->assertSame(
            ['key' => 'spell.bless', 'level' => null, 'duration' => ['count' => 1, 'unit' => 'minute'], 'extended' => false, 'saves' => [], 'ends_on_short_rest' => true],
            $this->hold($id, 'spell.bless')['spell'],
        );
        // Another one ends it, and the saves it was waiting for.
        $this->assertSame([10], $this->done($id, 'damage', ['amount' => 1])['spell']['saves']);
        $this->assertSame([], $this->hold($id, 'spell.guidance')['spell']['saves']);
        $this->assertNull($this->done($id, 'end-concentration')['spell']);
        $this->refused($id, 'end-concentration');
        $this->assertSame('incapacitated', $this->done($id, 'condition', ['condition' => 'condition.stunned', 'on' => true])['blocked']);
        $this->assertNull($this->done($id, 'condition', ['condition' => 'condition.stunned', 'on' => false])['blocked']);

        $this->refused($id, 'concentrate', ['spell' => 'spell.cure-wounds'], 'spell');
        $this->refused($id, 'concentrate', ['spell' => 'condition.prone'], 'spell');
        $this->refused($id, 'concentrate', [], 'spell');
    }

    public function test_any_spell_can_be_held_as_from_a_scroll(): void
    {
        $id = $this->character('fighter');
        $this->assertNull($this->sheet($id)['play']['concentration']);

        $response = $this->act($id, 'concentrate', ['spell' => 'spell.web'])->assertOk();
        $this->assertSame(['count' => 1, 'unit' => 'hour'], $response->json('sheet.play.concentration.spell.duration'));
        $this->assertSame('Web', $response->json('sheet.names')['spell.web']['name']);
        $this->assertNull($this->done($id, 'end-concentration'));
    }

    public function test_a_wizard_holds_rituals_from_the_spellbook_and_a_ranger_hunters_mark(): void
    {
        // Prepared, or a ritual in the book; Expeditious Retreat is only in the book.
        $id = $this->character('wizard', 1, ['spells' => ['prepared' => ['spell.fog-cloud'], 'spellbook' => ['spell.detect-magic', 'spell.expeditious-retreat', 'spell.fog-cloud']]]);
        $this->assertSame(['spell.detect-magic', 'spell.fog-cloud'], $this->sheet($id)['play']['concentration']['options']);

        $sheet = $this->sheet($this->character('ranger'));
        $this->assertSame([['key' => 'spell.hunters-mark', 'from' => 'feature.ranger-favored-enemy']], $sheet['spells']['always']);
        $this->assertSame(['spell.hunters-mark'], $sheet['play']['concentration']['options']);
    }

    public function test_damage_asks_for_a_save_of_ten_or_half_of_it(): void
    {
        $id = $this->character('fighter', 20);
        $this->hold($id, 'spell.web');
        $this->assertSame([], $this->done($id, 'damage', ['amount' => 0])['spell']['saves']);
        // Each time apart; half of 25 rounds down, and no save goes above 30.
        foreach ([[21, [10]], [25, [10, 12]], [70, [10, 12, 30]]] as [$amount, $saves]) {
            $this->assertSame($saves, $this->done($id, 'damage', ['amount' => $amount])['spell']['saves']);
        }
        $this->assertSame([12, 30], $this->done($id, 'concentration-save', ['outcome' => 'success'])['spell']['saves']);
        // A failure ends the spell, and what else was waiting.
        $this->assertNull($this->done($id, 'concentration-save', ['outcome' => 'failure']));
        $this->refused($id, 'concentration-save', ['outcome' => 'success']);

        // Temporary Hit Points soak up the damage, but it was taken all the same.
        $this->hold($id, 'spell.web');
        $this->refused($id, 'concentration-save', ['outcome' => 'roll']);
        $this->done($id, 'temporary', ['amount' => 40]);
        $this->assertSame([15], $this->done($id, 'damage', ['amount' => 30])['spell']['saves']);
        $this->refused($id, 'concentration-save', ['outcome' => 'maybe'], 'outcome');
    }

    public function test_the_server_rolls_the_save(): void
    {
        $id = $this->character('fighter', 5);
        // Constitution +2, a Fighter's proficiency +3, and one level of Exhaustion.
        $this->done($id, 'exhaustion', ['change' => 1]);
        foreach ([false, true, false, true] as $advantage) {
            $this->done($id, 'heal', ['amount' => 100]);
            $this->hold($id, 'spell.web');
            $this->done($id, 'damage', ['amount' => 26]);
            $response = $this->act($id, 'concentration-save', ['outcome' => 'roll', 'advantage' => $advantage])->assertOk();
            $result = $response->json('play_result');
            $this->assertCount($advantage ? 2 : 1, $result['rolls']);
            $total = max($result['rolls']) + 3;
            $this->assertSame(
                ['concentration-save', 'spell.web', 'Web', 13, 3, $total, $total >= 13],
                [$result['kind'], $result['spell'], $result['name'], $result['dc'], $result['modifier'], $result['total'], $result['kept']],
            );
            $this->assertSame($result['kept'] ? 'spell.web' : null, $response->json('sheet.play.concentration.spell.key'));
        }
    }

    public function test_being_down_dead_or_incapacitated_ends_it(): void
    {
        $id = $this->character('fighter', 5);
        $this->hold($id, 'spell.web');
        $response = $this->act($id, 'damage', ['amount' => 60])->assertOk();
        $this->assertNull($response->json('sheet.play.concentration'));
        $this->assertSame(['kind' => 'concentration-ended', 'spell' => 'spell.web', 'name' => 'Web', 'reason' => 'down'], $response->json('play_result'));
        $this->refused($id, 'concentrate', ['spell' => 'spell.web']);

        $this->done($id, 'heal', ['amount' => 100]);
        $this->hold($id, 'spell.web');
        $this->assertNotNull($this->done($id, 'condition', ['condition' => 'condition.prone', 'on' => true]));
        foreach (Srd5eConcentration::INCAPACITATING as $condition) {
            $this->assertSame('incapacitated', $this->act($id, 'condition', ['condition' => $condition, 'on' => true])->assertOk()->json('play_result.reason'));
            $this->refused($id, 'concentrate', ['spell' => 'spell.web']);
            $this->done($id, 'condition', ['condition' => $condition, 'on' => false]);
            $this->hold($id, 'spell.web');
        }
        $this->assertSame('dead', $this->act($id, 'exhaustion', ['change' => 6])->assertOk()->json('play_result.reason'));
    }

    public function test_rests_and_rage_end_it(): void
    {
        $id = $this->character('barbarian');
        // Ten minutes don't outlast a Short Rest; an hour may, when it was cast late, and so may a longer Dominate Beast.
        $this->hold($id, 'spell.silence');
        $this->assertSame('rest', $this->act($id, 'short-rest')->assertOk()->json('play_result.reason'));
        foreach (['spell.dominate-beast', 'spell.web'] as $spell) {
            $this->assertFalse($this->hold($id, $spell)['spell']['ends_on_short_rest']);
            $this->assertSame($spell, $this->done($id, 'short-rest')['spell']['key']);
        }
        $this->assertSame('rest', $this->act($id, 'long-rest')->assertOk()->json('play_result.reason'));

        $this->hold($id, 'spell.web');
        $this->assertSame('rage', $this->act($id, 'use', ['use' => 'feature.barbarian-rage', 'change' => -1])->assertOk()->json('play_result.reason'));
        // Getting a Rage back is no Rage.
        $this->hold($id, 'spell.web');
        $this->assertNotNull($this->done($id, 'use', ['use' => 'feature.barbarian-rage', 'change' => 1]));
    }

    public function test_features_that_help_to_keep_it(): void
    {
        $save = fn (int $id) => $this->sheet($id)['play']['concentration']['save'];

        // Eldritch Mind, always; a Warlock has no Constitution proficiency.
        $id = $this->character('warlock', 2, ['choices' => ['invocations' => [['key' => 'invocation.eldritch-mind', 'target' => null]]]]);
        $this->assertSame(['modifier' => 2, 'advantage' => 'invocation.eldritch-mind'], $save($id));

        // Extended Spell, for the spell cast with it, and twice as long; not for a spell of less than a minute.
        $id = $this->character('sorcerer', 2, ['choices' => ['metamagic' => ['metamagic.extended-spell', 'metamagic.subtle-spell']]]);
        $this->assertTrue($this->sheet($id)['play']['concentration']['can_extend']);
        $this->assertNull($this->hold($id, 'spell.web')['save']['advantage']);
        $held = $this->hold($id, 'spell.web', ['extended' => true]);
        $this->assertSame([['modifier' => 4, 'advantage' => 'metamagic.extended-spell'], ['count' => 2, 'unit' => 'hour']], [$held['save'], $held['spell']['duration']]);
        // Nobody else can.
        $id = $this->character('wizard');
        $this->assertFalse($this->hold($id, 'spell.web', ['extended' => true])['spell']['extended']);

        // Relentless Hunter: damage can't break Hunter's Mark, but it can break another spell.
        $id = $this->character('ranger', 13);
        $this->hold($id, 'spell.hunters-mark');
        $this->assertSame([], $this->done($id, 'damage', ['amount' => 5])['spell']['saves']);
        $this->hold($id, 'spell.web');
        $this->assertSame([10], $this->done($id, 'damage', ['amount' => 5])['spell']['saves']);
        $id = $this->character('ranger', 12);
        $this->hold($id, 'spell.hunters-mark');
        $this->assertSame([10], $this->done($id, 'damage', ['amount' => 5])['spell']['saves']);
    }

    public function test_features_that_add_to_saving_throws(): void
    {
        $saves = fn (int $id) => collect($this->sheet($id)['abilities'])->mapWithKeys(fn ($one) => [$one['index'] => $one['save']])->all();

        // A Paladin (Wis and Cha) from level 6 adds Charisma +2 to all of them.
        $this->assertSame(['str' => -1, 'dex' => 2, 'con' => 2, 'int' => 1, 'wis' => 3, 'cha' => 5], $saves($this->character('paladin', 5)));
        $id = $this->character('paladin', 6);
        $this->assertSame(['str' => 1, 'dex' => 4, 'con' => 4, 'int' => 3, 'wis' => 5, 'cha' => 7], $saves($id));
        $this->assertSame(4, $this->sheet($id)['play']['concentration']['save']['modifier']);
        // A Monk is proficient in every save from level 14, a Rogue (Dex and Int) in Wisdom and Charisma from 15.
        $this->assertSame(['str' => 4, 'dex' => 7, 'con' => 7, 'int' => 6, 'wis' => 5, 'cha' => 7], $saves($this->character('monk', 14)));
        $this->assertSame(['str' => -1, 'dex' => 7, 'con' => 2, 'int' => 6, 'wis' => 5, 'cha' => 7], $saves($this->character('rogue', 15)));
    }

    public function test_the_game_master_deals_the_damage_and_the_player_rolls(): void
    {
        $id = $this->character('cleric', 3);
        $this->hold($id, 'spell.web');
        Sanctum::actingAs($this->master);
        $this->done($id, 'damage', ['amount' => 4]);
        Sanctum::actingAs($this->player);
        $this->assertSame([10], $this->sheet($id)['play']['concentration']['spell']['saves']);
        $this->assertNotNull($this->done($id, 'concentration-save', ['outcome' => 'success'])['spell']);
        // Who stays out of it: anyone without a part in this character.
        Sanctum::actingAs(User::factory()->create());
        $this->assertContains($this->act($id, 'concentrate', ['spell' => 'spell.web'])->status(), [403, 404]);
    }

    public function test_every_entry_the_rules_name_exists(): void
    {
        $keys = [
            ...Srd5eConcentration::INCAPACITATING, ...array_keys(Srd5eConcentration::LONGER), ...array_keys(Srd5eConcentration::WITHOUT_FROM), Srd5eConcentration::ELDRITCH_MIND, Srd5eConcentration::EXTENDED_SPELL,
            Srd5eConcentration::RELENTLESS_HUNTER, Srd5eConcentration::HUNTERS_MARK, Srd5eConcentration::RAGE,
            ...array_keys(Srd5eRules::SAVE_FEATURES), Srd5eRules::AURA_OF_PROTECTION, ...array_keys(Srd5eSpells::CLASS_SPELLS),
        ];
        $found = $this->table->system->entries()->whereIn('key', $keys)->pluck('key')->all();
        $this->assertSame([], array_values(array_diff($keys, $found)));
    }
}
