<?php

namespace Tests\Feature;

use App\Characters\Srd5e\Srd5eCasting;
use App\Characters\Srd5e\Srd5eSpells;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Casting from the sheet: the ways each spell can be cast, what each spends, and the Concentration it starts or ends. */
class CastingTest extends TestCase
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

    /** A soldier of $class at $level with $build on top, a dwarf unless $input says otherwise. */
    private function character(string $class, int $level = 1, array $build = [], array $input = []): int
    {
        $skills = [
            'bard' => ['skill.arcana', 'skill.deception', 'skill.history'], 'cleric' => ['skill.history', 'skill.religion'],
            'fighter' => ['skill.history', 'skill.perception'], 'paladin' => ['skill.insight', 'skill.religion'], 'druid' => ['skill.arcana', 'skill.nature'],
            'ranger' => ['skill.nature', 'skill.stealth', 'skill.survival'], 'wizard' => ['skill.arcana', 'skill.history'],
        ][$class] ?? ['skill.arcana', 'skill.deception'];
        Sanctum::actingAs($this->player);
        $id = $this->postJson($this->url(), $input + [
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

    /** @return array{play: array, result: array} */
    private function cast(int $id, string $spell, string $way, array $input = []): array
    {
        $response = $this->act($id, 'cast', ['spell' => $spell, 'way' => $way] + $input)->assertOk();

        return ['play' => $response->json('sheet.play'), 'result' => $response->json('play_result')];
    }

    /** Cast $spell with a slot and return the spell held after it. */
    private function castHeld(int $id, string $spell, int $level): ?array
    {
        return $this->cast($id, $spell, 'slot', ['level' => $level])['play']['concentration']['spell'];
    }

    private function refused(int $id, string $spell, ?string $way, array $input = [], string $field = 'way'): void
    {
        $this->act($id, 'cast', ['spell' => $spell, 'way' => $way] + $input)->assertUnprocessable()->assertJsonValidationErrors($field);
    }

    private function play(int $id): array
    {
        return $this->getJson($this->url($id))->assertOk()->json('sheet.play');
    }

    /** The ways to cast $spell, shortened: "slot 1", "use species:spell.x", "ritual", "free". */
    private function ways(array $play, string $spell): array
    {
        return array_map(fn ($way) => trim($way['way'].' '.($way['level'] ?? $way['use'] ?? '')), $play['casting'][$spell]['ways']);
    }

    private function left(array $play, string $use): ?int
    {
        return collect($play['uses'])->firstWhere('id', $use)['left'] ?? null;
    }

    public function test_a_prepared_spell_spends_a_slot_of_its_level_or_higher(): void
    {
        $id = $this->character('cleric', 3, ['spells' => ['cantrips' => ['spell.guidance', 'spell.light'], 'prepared' => ['spell.aid', 'spell.bless', 'spell.cure-wounds']]]);
        $play = $this->play($id);
        $this->assertSame(['slot 1', 'slot 2'], $this->ways($play, 'spell.cure-wounds'));
        $this->assertSame(['slot 2'], $this->ways($play, 'spell.aid'));
        $this->assertSame(['way' => 'slot', 'level' => 1, 'left' => 4, 'max' => 4, 'concentration' => false, 'breaks' => false], $play['casting']['spell.cure-wounds']['ways'][0]);
        $this->assertSame([1, true, false], [$play['casting']['spell.bless']['level'], $play['casting']['spell.bless']['concentration'], $play['casting']['spell.bless']['ritual']]);

        ['play' => $play, 'result' => $result] = $this->cast($id, 'spell.cure-wounds', 'slot', ['level' => 2]);
        $this->assertSame([4, 1], array_column($play['slots'], 'left'));
        $this->assertSame(['kind' => 'cast', 'spell' => 'spell.cure-wounds', 'name' => 'Cure Wounds', 'way' => 'slot', 'level' => 2, 'concentration' => false, 'ended' => null], $result);

        $this->cast($id, 'spell.aid', 'slot', ['level' => 2]);
        $this->refused($id, 'spell.aid', 'slot', ['level' => 2]);
        $this->refused($id, 'spell.aid', 'slot', ['level' => 1]);
        $this->refused($id, 'spell.aid', 'slot');
        $this->refused($id, 'spell.aid', 'ritual');
        $this->refused($id, 'spell.aid', null);
        // Only the spells it has, and a cantrip never takes a slot.
        $this->refused($id, 'spell.fireball', 'slot', ['level' => 2], 'spell');
        $this->refused($id, 'spell.guidance', 'slot', ['level' => 1]);
    }

    public function test_casting_starts_concentration_and_ends_the_spell_held(): void
    {
        $id = $this->character('cleric', 3, ['spells' => ['cantrips' => ['spell.guidance', 'spell.light'], 'prepared' => ['spell.bless', 'spell.cure-wounds']]]);
        ['play' => $play, 'result' => $result] = $this->cast($id, 'spell.bless', 'slot', ['level' => 1]);
        $this->assertSame(['spell.bless', 1, 3], [$play['concentration']['spell']['key'], $play['concentration']['spell']['level'], $play['slots'][0]['left']]);
        $this->assertSame([true, null], [$result['concentration'], $result['ended']]);

        // A spell without Concentration leaves it alone; a cantrip with it takes its place, for no slot.
        $this->assertSame('spell.bless', $this->cast($id, 'spell.cure-wounds', 'slot', ['level' => 1])['play']['concentration']['spell']['key']);
        ['play' => $play, 'result' => $result] = $this->cast($id, 'spell.guidance', 'free');
        $this->assertSame(['spell.guidance', 'Bless', 2], [$play['concentration']['spell']['key'], $result['ended'], $play['slots'][0]['left']]);
        // Light changes nothing on the sheet, so there is nothing to press.
        $this->assertSame([], $play['casting']['spell.light']['ways']);
        // Casting the same spell again doesn't end it, it starts over.
        $this->act($id, 'damage', ['amount' => 1])->assertOk();
        ['play' => $play, 'result' => $result] = $this->cast($id, 'spell.guidance', 'free');
        $this->assertSame([[], null], [$play['concentration']['spell']['saves'], $result['ended']]);
    }

    public function test_the_slot_decides_how_long_a_spell_is_held(): void
    {
        $id = $this->character('wizard', 17, ['spells' => ['prepared' => ['spell.bestow-curse', 'spell.dominate-person', 'spell.major-image']]]);
        $held = fn (string $spell, int $level) => $this->castHeld($id, $spell, $level);

        $this->assertSame([['count' => 1, 'unit' => 'minute'], true], [($spell = $held('spell.dominate-person', 5))['duration'], $spell['ends_on_short_rest']]);
        $this->assertSame([['count' => 8, 'unit' => 'hour'], false], [($spell = $held('spell.dominate-person', 9))['duration'], $spell['ends_on_short_rest']]);
        $this->assertSame(['count' => 10, 'unit' => 'minute'], $held('spell.bestow-curse', 4)['duration']);
        // From level 5, a Bestow Curse needs no Concentration, so it doesn't end what is held.
        $this->assertSame(['spell.bestow-curse', 4], [($spell = $held('spell.bestow-curse', 5))['key'], $spell['level']]);
        $ways = collect($this->play($id)['casting']['spell.major-image']['ways'])->where('way', 'slot')->pluck('concentration', 'level')->all();
        $this->assertSame([3 => true, 4 => false, 5 => false], array_slice($ways, 0, 3, true));

        $id = $this->character('ranger', 9);
        $this->assertSame(['count' => 8, 'unit' => 'hour'], $this->castHeld($id, 'spell.hunters-mark', 3)['duration']);
    }

    public function test_rituals_take_no_slot_and_break_concentration(): void
    {
        $id = $this->character('wizard', 1, ['spells' => [
            'prepared' => ['spell.alarm', 'spell.fog-cloud'], 'spellbook' => ['spell.alarm', 'spell.find-familiar', 'spell.fog-cloud', 'spell.shield'],
        ]]);
        $play = $this->play($id);
        $this->assertSame(['slot 1', 'ritual'], $this->ways($play, 'spell.alarm'));
        // In the book but not prepared: a Wizard casts it as a Ritual only, and what isn't a Ritual not at all.
        $this->assertSame(['ritual'], $this->ways($play, 'spell.find-familiar'));
        $this->assertArrayNotHasKey('spell.shield', $play['casting']);
        $this->refused($id, 'spell.find-familiar', 'slot', ['level' => 1]);

        $this->cast($id, 'spell.fog-cloud', 'slot', ['level' => 1]);
        ['play' => $play, 'result' => $result] = $this->cast($id, 'spell.find-familiar', 'ritual');
        $this->assertSame([null, 1, 'Fog Cloud'], [$play['concentration']['spell'], $play['slots'][0]['left'], $result['ended']]);
        // So does a casting time of a minute, with a slot.
        $this->act($id, 'concentrate', ['spell' => 'spell.fog-cloud'])->assertOk();
        $this->assertSame('Fog Cloud', $this->cast($id, 'spell.alarm', 'slot', ['level' => 1])['result']['ended']);
    }

    public function test_spells_cast_without_a_slot_spend_their_use(): void
    {
        // A Drow's Darkness and Faerie Fire, which slots cast too; a Fighter has no slots, only the use.
        $drow = ['species' => 'species.elf', 'subspecies' => 'subspecies.elven-lineage-drow'];
        $id = $this->character('fighter', 5, [], $drow);
        $this->assertSame(['use species:spell.faerie-fire'], $this->ways($this->play($id), 'spell.faerie-fire'));
        $play = $this->cast($id, 'spell.faerie-fire', 'use', ['use' => 'species:spell.faerie-fire'])['play'];
        $this->assertSame([0, 'spell.faerie-fire'], [$this->left($play, 'species:spell.faerie-fire'), $play['concentration']['spell']['key']]);
        $this->refused($id, 'spell.faerie-fire', 'use', ['use' => 'species:spell.faerie-fire']);
        $this->refused($id, 'spell.faerie-fire', 'use', ['use' => 'species:spell.darkness']);

        // Invocations: at will, or once; neither is prepared, so no slot and no Ritual.
        $id = $this->character('warlock', 9, ['choices' => ['invocations' => array_map(fn ($key) => ['key' => "invocation.{$key}", 'target' => null],
            ['armor-of-shadows', 'gift-of-the-depths', 'misty-visions', 'pact-of-the-chain'])]], $drow);
        $play = $this->play($id);
        $this->assertSame(['use species:spell.faerie-fire', 'slot 5'], $this->ways($play, 'spell.faerie-fire'));
        $this->assertSame([['free'], ['use invocation:spell.water-breathing'], ['free'], []], array_map(fn ($spell) => $this->ways($play, "spell.{$spell}"),
            ['silent-image', 'water-breathing', 'find-familiar', 'mage-armor']));
        // Contact Patron's use, a pact slot, or a Ritual.
        $this->assertSame(['use feature.warlock-contact-patron', 'slot 5', 'ritual'], $this->ways($play, 'spell.contact-other-plane'));
    }

    public function test_class_features_give_spells_and_uses_to_cast_them(): void
    {
        $id = $this->character('paladin', 5);
        $play = $this->play($id);
        $this->assertSame(['use feature.paladin-paladins-smite', 'slot 1', 'slot 2'], $this->ways($play, 'spell.divine-smite'));
        $this->assertSame(['use feature.paladin-faithful-steed', 'slot 2'], $this->ways($play, 'spell.find-steed'));
        $this->assertSame('feature.paladin-paladins-smite', $play['casting']['spell.divine-smite']['ways'][0]['feature']);
        $play = $this->cast($id, 'spell.divine-smite', 'use', ['use' => 'feature.paladin-paladins-smite'])['play'];
        $this->assertSame([0, 4], [$this->left($play, 'feature.paladin-paladins-smite'), $play['slots'][0]['left']]);

        $this->assertSame(['slot 1', 'ritual'], $this->ways($this->play($this->character('druid')), 'spell.speak-with-animals'));
        $id = $this->character('ranger');
        $this->assertSame(['use feature.ranger-favored-enemy', 'slot 1'], $this->ways($this->play($id), 'spell.hunters-mark'));
        // What a character already prepares stops counting against its limit.
        $id = $this->character('paladin', 2, ['spells' => ['prepared' => ['spell.bless', 'spell.divine-smite']]]);
        $spells = $this->getJson($this->url($id))->json('sheet.spells');
        $this->assertSame([['spell.bless'], ['spell.divine-smite']], [$spells['prepared'], array_column($spells['always'], 'key')]);
    }

    public function test_extended_spell_costs_a_sorcery_point(): void
    {
        $points = Srd5eCasting::SORCERY_POINTS;
        $id = $this->character('sorcerer', 2, ['spells' => ['prepared' => ['spell.fog-cloud', 'spell.magic-missile']], 'choices' => ['metamagic' => ['metamagic.extended-spell', 'metamagic.subtle-spell']]]);
        $play = $this->cast($id, 'spell.fog-cloud', 'slot', ['level' => 1, 'extended' => true])['play'];
        $this->assertSame([['count' => 2, 'unit' => 'hour'], 1, 2], [$play['concentration']['spell']['duration'], $this->left($play, $points), $play['slots'][0]['left']]);
        // Another spell while that one is held costs no more points.
        $this->assertSame(1, $this->left($this->cast($id, 'spell.magic-missile', 'slot', ['level' => 1])['play'], $points));
        $this->act($id, 'use', ['use' => $points, 'change' => -1])->assertOk();
        $this->refused($id, 'spell.fog-cloud', 'slot', ['level' => 1, 'extended' => true], 'extended');
        // Refused, it spent nothing.
        $this->assertSame(1, $this->play($id)['slots'][0]['left']);
        // Nobody else extends, or pays.
        $id = $this->character('wizard', 1, ['spells' => ['prepared' => ['spell.fog-cloud'], 'spellbook' => ['spell.fog-cloud']]]);
        $this->assertFalse($this->cast($id, 'spell.fog-cloud', 'slot', ['level' => 1, 'extended' => true])['play']['concentration']['spell']['extended']);
    }

    public function test_who_can_cast_and_when(): void
    {
        $id = $this->character('cleric', 1, ['spells' => ['prepared' => ['spell.cure-wounds']]]);
        $this->act($id, 'condition', ['condition' => 'condition.stunned', 'on' => true])->assertOk();
        $this->refused($id, 'spell.cure-wounds', 'slot', ['level' => 1], 'action');
        $this->act($id, 'condition', ['condition' => 'condition.stunned', 'on' => false])->assertOk();
        $this->act($id, 'damage', ['amount' => 11])->assertOk();
        $this->refused($id, 'spell.cure-wounds', 'slot', ['level' => 1], 'action');
        $this->act($id, 'heal', ['amount' => 5])->assertOk();

        Sanctum::actingAs($this->master);
        $this->assertSame(1, $this->cast($id, 'spell.cure-wounds', 'slot', ['level' => 1])['play']['slots'][0]['left']);
        Sanctum::actingAs(User::factory()->create());
        $this->assertContains($this->act($id, 'cast', ['spell' => 'spell.cure-wounds', 'way' => 'slot', 'level' => 1])->status(), [403, 404]);

        // A character without spells has nothing to cast.
        $this->assertSame([], $this->play($this->character('fighter'))['casting']);
    }

    public function test_every_entry_the_rules_name_exists(): void
    {
        $keys = [...array_keys(Srd5eCasting::FEATURE_SPELLS), ...array_values(Srd5eCasting::FEATURE_SPELLS), Srd5eCasting::SORCERY_POINTS,
            ...array_keys(Srd5eSpells::CLASS_SPELLS), ...array_merge([], ...array_map(fn ($table) => array_merge([], ...$table), array_values(Srd5eSpells::CLASS_SPELLS)))];
        $found = $this->table->system->entries()->whereIn('key', $keys)->pluck('key')->all();
        $this->assertSame([], array_values(array_diff($keys, $found)));
    }
}
