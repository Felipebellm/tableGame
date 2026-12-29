<?php

namespace Tests\Feature;

use App\Characters\Srd5e\Srd5ePlay;
use App\Characters\Srd5e\Srd5eSpells;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use ReflectionClass;
use Tests\TestCase;

/**
 * Spells picked for a feature: Mystic Arcanum, Spell Mastery, Signature Spells, Magical Discoveries
 * and the cantrips instead of a fighting style. And a Champion's Defy Death.
 */
class FeatureSpellsTest extends TestCase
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

    /** A dwarf soldier of $class at $level, with $subclass from level 3. */
    private function character(string $class, int $level, ?string $subclass = null): int
    {
        $skills = [
            'bard' => ['skill.arcana', 'skill.deception', 'skill.history'], 'fighter' => ['skill.history', 'skill.perception'],
            'paladin' => ['skill.insight', 'skill.religion'], 'ranger' => ['skill.nature', 'skill.stealth', 'skill.survival'],
            'wizard' => ['skill.arcana', 'skill.history'],
        ][$class] ?? ['skill.arcana', 'skill.deception'];
        Sanctum::actingAs($this->player);
        $id = $this->postJson($this->url(), [
            'name' => 'Morrigan', 'class' => "class.{$class}", 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 12, 'wis' => 10, 'cha' => 15],
            'background_bonus' => ['con' => 2, 'dex' => 1], 'skills' => $skills,
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
        $character = Character::findOrFail($id);
        $levels = array_map(fn ($n) => ['level' => $n, 'hit_points' => ['method' => 'fixed', 'value' => 5], 'subclass' => $n === 3 ? $subclass : null],
            $level > 1 ? range(2, $level) : []);
        $character->update(['level' => $level, 'granted_level' => $level, 'build' => ['levels' => $levels] + $character->build]);

        return $id;
    }

    private function url(int|string $id = '', string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters".($id === '' ? '' : "/{$id}").$path;
    }

    private function choose(int $id, array $spells)
    {
        return $this->putJson($this->url($id, '/spells'), $spells + ['cantrips' => [], 'prepared' => []]);
    }

    private function act(int $id, string $action, array $input = [])
    {
        return $this->postJson($this->url($id, '/play'), ['action' => $action] + $input);
    }

    /** The picks open to the character, by id. */
    private function picks(int $id): array
    {
        return collect($this->getJson($this->url($id, '/spells'))->assertOk()->json('picks'))->keyBy('id')->all();
    }

    private function sheet(int $id): array
    {
        return $this->getJson($this->url($id))->assertOk()->json('sheet');
    }

    /** The ways to cast $spell, shortened: "slot 1", "use arcanum-6:spell.x", "ritual", "free". */
    private function ways(array $play, string $spell): array
    {
        return array_map(fn ($way) => trim($way['way'].' '.($way['level'] ?? $way['use'] ?? '')), $play['casting'][$spell]['ways']);
    }

    private function left(array $play, string $use): ?int
    {
        return collect($play['uses'])->firstWhere('id', $use)['left'] ?? null;
    }

    public function test_a_warlock_casts_an_arcanum_of_each_level_once_per_long_rest(): void
    {
        $this->assertSame([], $this->picks($this->character('warlock', 10)));

        $id = $this->character('warlock', 13);
        $picks = $this->picks($id);
        $this->assertSame(['arcanum-6', 'arcanum-7'], array_keys($picks));
        $this->assertContains('spell.eyebite', $picks['arcanum-6']['options']);
        $this->assertNotContains('spell.etherealness', $picks['arcanum-6']['options']);
        $this->assertContains('spell.etherealness', $picks['arcanum-7']['options']);
        // A level 6 spell of another class.
        $this->assertNotContains('spell.heal', $picks['arcanum-6']['options']);
        $this->assertSame(['arcanum-6', 'arcanum-7'], $this->sheet($id)['spells']['missing']['picks']);

        $this->choose($id, ['picks' => ['arcanum-6' => ['spell.heal']]])->assertUnprocessable()->assertJsonValidationErrors('picks.arcanum-6');
        $this->choose($id, ['picks' => ['arcanum-6' => ['spell.circle-of-death', 'spell.eyebite']]])->assertUnprocessable();
        // One that isn't open yet is left out.
        $sheet = $this->choose($id, ['picks' => ['arcanum-6' => ['spell.eyebite'], 'arcanum-7' => ['spell.etherealness'], 'arcanum-9' => ['spell.foresight']]])->assertOk()->json('sheet');
        $this->assertSame([['spell.eyebite'], ['spell.etherealness']], array_column($sheet['spells']['picks'], 'spells'));
        $this->assertSame([], $sheet['spells']['missing']['picks']);

        // No slot casts it: a Warlock's reach level 5.
        $this->assertSame(['use arcanum-6:spell.eyebite'], $this->ways($sheet['play'], 'spell.eyebite'));
        $this->assertNull($this->left($sheet['play'], 'feature.warlock-mystic-arcanum'));

        $play = $this->act($id, 'cast', ['spell' => 'spell.eyebite', 'way' => 'use', 'use' => 'arcanum-6:spell.eyebite'])->assertOk()->json('sheet.play');
        $this->assertSame([0, 1], [$this->left($play, 'arcanum-6:spell.eyebite'), $this->left($play, 'arcanum-7:spell.etherealness')]);
        $this->assertSame('spell.eyebite', $play['concentration']['spell']['key']);
        $this->act($id, 'cast', ['spell' => 'spell.eyebite', 'way' => 'use', 'use' => 'arcanum-6:spell.eyebite'])->assertUnprocessable();
        $this->assertSame(0, $this->left($this->act($id, 'short-rest')->assertOk()->json('sheet.play'), 'arcanum-6:spell.eyebite'));
        $this->assertSame(1, $this->left($this->act($id, 'long-rest')->assertOk()->json('sheet.play'), 'arcanum-6:spell.eyebite'));
    }

    public function test_a_wizard_casts_mastered_spells_at_will(): void
    {
        $id = $this->character('wizard', 18);
        $book = ['spell.detect-magic', 'spell.magic-missile', 'spell.shield', 'spell.misty-step', 'spell.web', 'spell.fireball'];
        $picks = $this->picks($id);
        $this->assertSame(['mastery-1', 'mastery-2'], array_keys($picks));
        // Cast with an action: not a Reaction or a Bonus Action.
        $this->assertContains('spell.magic-missile', $picks['mastery-1']['options']);
        $this->assertNotContains('spell.shield', $picks['mastery-1']['options']);
        $this->assertNotContains('spell.misty-step', $picks['mastery-2']['options']);

        $valid = ['spellbook' => $book, 'prepared' => ['spell.fireball', 'spell.shield'], 'picks' => ['mastery-1' => ['spell.magic-missile'], 'mastery-2' => ['spell.web']]];
        // Not in the book, the wrong casting time, or prepared as well.
        $this->choose($id, ['picks' => ['mastery-1' => ['spell.burning-hands']]] + $valid)->assertUnprocessable()->assertJsonValidationErrors('picks.mastery-1');
        $this->choose($id, ['picks' => ['mastery-1' => ['spell.shield']]] + $valid)->assertUnprocessable()->assertJsonValidationErrors('picks.mastery-1');
        $this->choose($id, ['prepared' => ['spell.web']] + $valid)->assertUnprocessable()->assertJsonValidationErrors('prepared');

        $sheet = $this->choose($id, $valid)->assertOk()->json('sheet');
        $this->assertSame(['spell.fireball', 'spell.shield'], $sheet['spells']['prepared']);
        // At its lowest level without a slot, first; higher with one.
        $this->assertSame(['free', 'slot 1', 'slot 2'], array_slice($this->ways($sheet['play'], 'spell.magic-missile'), 0, 3));
        $this->assertSame('free', $this->ways($sheet['play'], 'spell.web')[0]);
        $response = $this->act($id, 'cast', ['spell' => 'spell.magic-missile', 'way' => 'free'])->assertOk();
        $this->assertSame(['free', 1], [$response->json('play_result.way'), $response->json('play_result.level')]);
        $this->assertSame($sheet['play']['slots'], $response->json('sheet.play.slots'));
        $this->assertSame('spell.web', $this->act($id, 'cast', ['spell' => 'spell.web', 'way' => 'free'])->json('sheet.play.concentration.spell.key'));
        // Prepared, not mastered: only slots.
        $this->act($id, 'cast', ['spell' => 'spell.fireball', 'way' => 'free'])->assertUnprocessable();

        // A spell that leaves the book is no longer mastered.
        $character = Character::findOrFail($id);
        $build = $character->build;
        $build['spells']['spellbook'] = array_values(array_diff($book, ['spell.web']));
        $character->update(['build' => $build]);
        $this->assertSame(['mastery-2'], $this->sheet($id)['spells']['missing']['picks']);
    }

    public function test_a_wizard_casts_signature_spells_once_per_short_rest(): void
    {
        $id = $this->character('wizard', 20);
        $sheet = $this->choose($id, ['spellbook' => ['spell.fireball', 'spell.fly', 'spell.haste'], 'picks' => ['signature' => ['spell.fireball', 'spell.fly']]])->assertOk()->json('sheet');
        $this->assertSame(['mastery-1', 'mastery-2'], $sheet['spells']['missing']['picks']);
        $this->assertSame(['use signature:spell.fireball', 'slot 3', 'slot 4'], array_slice($this->ways($sheet['play'], 'spell.fireball'), 0, 3));

        $play = $this->act($id, 'cast', ['spell' => 'spell.fireball', 'way' => 'use', 'use' => 'signature:spell.fireball'])->assertOk()->json('sheet.play');
        $this->assertSame([0, 1], [$this->left($play, 'signature:spell.fireball'), $this->left($play, 'signature:spell.fly')]);
        $this->assertSame(1, $this->left($this->act($id, 'short-rest')->assertOk()->json('sheet.play'), 'signature:spell.fireball'));
        $this->choose($id, ['spellbook' => ['spell.fireball'], 'picks' => ['signature' => ['spell.fly']]])->assertUnprocessable()->assertJsonValidationErrors('picks.signature');
    }

    public function test_a_lore_bard_discovers_spells_of_other_classes(): void
    {
        $this->assertSame([], $this->picks($this->character('bard', 5, 'subclass.college-of-lore')));

        $id = $this->character('bard', 6, 'subclass.college-of-lore');
        $options = $this->picks($id)['discoveries']['options'];
        $this->assertContains('spell.fire-bolt', $options);
        $this->assertContains('spell.fireball', $options);
        // No slots for level 4 yet, and Eldritch Blast is a Warlock's.
        $this->assertNotContains('spell.polymorph', $options);
        $this->assertNotContains('spell.eldritch-blast', $options);

        $choices = ['cantrips' => ['spell.light', 'spell.mage-hand', 'spell.message'], 'prepared' => ['spell.healing-word'], 'picks' => ['discoveries' => ['spell.fireball', 'spell.guidance']]];
        $sheet = $this->choose($id, $choices)->assertOk()->json('sheet');
        // On top of the class's own three cantrips.
        $this->assertSame(0, $sheet['spells']['missing']['cantrips']);
        $this->assertSame(['slot 3'], $this->ways($sheet['play'], 'spell.fireball'));
        $this->assertSame(['free'], $this->ways($sheet['play'], 'spell.guidance'));
        $this->assertSame([0, 3], [$sheet['spells']['levels']['spell.guidance'], $sheet['spells']['levels']['spell.fireball']]);
        // The same spell can't be a class pick as well.
        $this->choose($id, ['prepared' => ['spell.healing-word'], 'picks' => ['discoveries' => ['spell.healing-word']]])->assertUnprocessable()->assertJsonValidationErrors('prepared');
    }

    public function test_a_paladin_or_ranger_takes_cantrips_instead_of_a_fighting_style(): void
    {
        foreach (['paladin' => ['blessed-warrior', 'spell.sacred-flame', 'spell.fire-bolt'], 'ranger' => ['druidic-warrior', 'spell.starry-wisp', 'spell.sacred-flame']] as $class => [$style, $cantrip, $other]) {
            $id = $this->character($class, 1);
            Sanctum::actingAs($this->master);
            $this->postJson($this->url($id, '/grant'))->assertOk();
            Sanctum::actingAs($this->player);
            $options = $this->getJson($this->url($id, '/level-up'))->json('fighting_style.options');
            $this->assertContains($style, $options);
            $this->assertContains('feat.defense', $options);
            $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed', 'fighting_style' => 'blessed-druid'])->assertUnprocessable();
            $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed', 'fighting_style' => $style])->assertOk();

            $sheet = $this->sheet($id);
            $this->assertSame([$style], $sheet['spells']['missing']['picks']);
            $this->assertSame($style, $sheet['levels'][0]['fighting_style']);
            // No feat came with it.
            $this->assertNotContains($style, array_column($sheet['features'], 'key'));

            $this->choose($id, ['picks' => [$style => [$other]]])->assertUnprocessable()->assertJsonValidationErrors("picks.{$style}");
            $sheet = $this->choose($id, ['picks' => [$style => [$cantrip, 'spell.guidance']]])->assertOk()->json('sheet');
            $this->assertSame([], $sheet['spells']['missing']['picks']);
            $this->assertArrayHasKey($cantrip, $sheet['play']['casting']);
        }

        // A fighter's choice has no such option, and a paladin with a feat has no cantrips to pick.
        $this->assertNotContains('blessed-warrior', $this->getJson($this->url($this->character('fighter', 1), '/choices'))->json('fighting_style.options'));
        $this->assertSame([], $this->picks($this->character('paladin', 2)));
    }

    public function test_a_champion_defies_death(): void
    {
        // Two dice, the best counts, and an 18 is as good as a 20.
        $this->assertSame('up', Srd5ePlay::deathSaveOutcome([3, 18], 0, true));
        $this->assertSame('success', Srd5ePlay::deathSaveOutcome([3, 17], 0, true));
        $this->assertSame('success', Srd5ePlay::deathSaveOutcome([1, 10], 0, true));
        $this->assertSame('two-failures', Srd5ePlay::deathSaveOutcome([1, 1], 0, true));
        $this->assertSame('success', Srd5ePlay::deathSaveOutcome([19], 0, false));
        $this->assertSame('up', Srd5ePlay::deathSaveOutcome([20], -4, false));
        $this->assertSame('failure', Srd5ePlay::deathSaveOutcome([13], -4, false));

        $roll = function (int $level) {
            $id = $this->character('fighter', $level, 'subclass.champion');
            $this->act($id, 'damage', ['amount' => $this->sheet($id)['play']['hit_points']['max']])->assertOk();

            return $this->act($id, 'death-save', ['outcome' => 'roll'])->assertOk();
        };
        $response = $roll(18);
        $this->assertCount(2, $response->json('play_result.rolls'));
        $this->assertSame('feature.champion-survivor', $response->json('sheet.play.defy_death'));
        $this->assertSame($response->json('play_result.outcome') === 'up' ? 'up' : 'down', $response->json('sheet.play.state'));
        $this->assertCount(1, $roll(17)->json('play_result.rolls'));
    }

    public function test_every_feature_the_picks_name_exists(): void
    {
        $picks = (new ReflectionClass(Srd5eSpells::class))->getConstant('PICKS');
        $keys = array_values(array_unique([...array_column($picks, 'from'), 'feature.champion-survivor']));
        $this->assertSame(count($keys), $this->table->system->entries()->whereIn('key', $keys)->count());
    }
}
