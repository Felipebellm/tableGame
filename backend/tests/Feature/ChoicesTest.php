<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** The choices inside class features and species traits: fighting style, Expertise, languages and the like. */
class ChoicesTest extends TestCase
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

    /** Strength 15 (+2), Dexterity 14, Constitution 13, Intelligence 10, Wisdom 12, Charisma 8, then the background's. */
    private function character(string $class, array $skills, array $input = []): int
    {
        Sanctum::actingAs($this->player);

        return $this->postJson("/api/tables/{$this->table->id}/characters", $input + [
            'name' => 'Someone', 'class' => "class.{$class}", 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 15, 'dex' => 14, 'con' => 13, 'int' => 10, 'wis' => 12, 'cha' => 8],
            'background_bonus' => ['str' => 2, 'con' => 1], 'skills' => $skills, 'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
    }

    private function humanFighter(): int
    {
        return $this->character('fighter', ['skill.perception', 'skill.survival'], ['species' => 'species.human', 'size' => 'Medium']);
    }

    private function url(int $id, string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters/{$id}{$path}";
    }

    private function choose(int $id, array $choices)
    {
        Sanctum::actingAs($this->player);

        return $this->putJson($this->url($id, '/choices'), $choices);
    }

    private function choices(int $id): array
    {
        Sanctum::actingAs($this->player);

        return $this->getJson($this->url($id, '/choices'))->assertOk()->json();
    }

    private function levelTo(int $id, int $level, array $choices = []): void
    {
        for ($next = 2; $next <= $level; $next++) {
            Sanctum::actingAs($this->master);
            $this->postJson($this->url($id, '/grant'))->assertOk();
            Sanctum::actingAs($this->player);
            $this->postJson($this->url($id, '/level-up'), ($choices[$next] ?? []) + ['hit_points' => 'fixed'])->assertOk();
        }
    }

    private function skill(array $sheet, string $key): array
    {
        return collect($sheet['skills'])->firstWhere('key', $key);
    }

    public function test_a_human_fighter_makes_its_level_one_choices(): void
    {
        $id = $this->humanFighter();
        $before = $this->getJson($this->url($id))->json('sheet');
        $this->assertSame([
            'fighting_style' => true, 'mastery' => 3, 'expertise' => 0, 'order' => false,
            'species_skill' => true, 'species_feat' => true, 'invocations' => 0, 'invocation_targets' => [], 'metamagic' => 0, 'languages' => 2, 'tools' => 1,
        ], $before['choices']['missing']);
        $this->assertFalse($before['choices']['complete']);
        $this->assertSame(['language.common'], $before['languages']);

        $options = $this->choices($id);
        $this->assertSame(['feat.archery', 'feat.defense', 'feat.great-weapon-fighting', 'feat.two-weapon-fighting'], $options['fighting_style']['options']);
        $this->assertContains(['key' => 'equipment.longsword', 'mastery' => 'weapon-mastery.sap'], $options['mastery']['options']);
        // The background gives Savage Attacker already.
        $this->assertSame(['feat.alert', 'feat.magic-initiate', 'feat.skilled'], array_column($options['species_feat']['options'], 'key'));
        $this->assertNotContains('skill.athletics', $options['species_skill']['options']);
        $this->assertCount(4, $options['tools']['background']['options']);
        $this->assertSame('Elvish', $options['names']['language.elvish']['name']);

        $valid = [
            'fighting_style' => 'feat.defense',
            'mastery' => ['equipment.longsword', 'equipment.longbow', 'equipment.greataxe'],
            'species_skill' => 'skill.stealth',
            'species_feat' => ['key' => 'feat.skilled', 'skills' => ['skill.arcana', 'skill.history', 'skill.medicine']],
            'languages' => ['language.elvish', 'language.dwarvish'],
            'tools' => ['background' => ['equipment.dice']],
        ];
        $sheet = $this->choose($id, $valid)->assertOk()->json('sheet');

        $this->assertTrue($sheet['choices']['complete']);
        // Defense: +1 while wearing armor.
        $this->assertSame($before['armor_class']['value'] + 1, $sheet['armor_class']['value']);
        $this->assertContains(['key' => 'equipment.longsword', 'mastery' => 'weapon-mastery.sap'], $sheet['choices']['mastery']);
        foreach (['skill.stealth', 'skill.arcana', 'skill.history', 'skill.medicine'] as $skill) {
            $this->assertTrue($this->skill($sheet, $skill)['proficient'], $skill);
        }
        $this->assertSame(['language.common', 'language.dwarvish', 'language.elvish'], $sheet['languages']);
        $this->assertContains('equipment.dice', $sheet['proficiencies']['tools']);
        $this->assertContains(['key' => 'feat.skilled', 'from' => 'species', 'level' => 1], $sheet['features']);
        // The page keeps offering what's chosen here.
        $this->assertContains('feat.defense', $this->choices($id)['fighting_style']['options']);
    }

    public function test_choices_outside_the_rules_are_refused(): void
    {
        $id = $this->humanFighter();

        $wrong = [
            'fighting_style' => ['fighting_style' => 'feat.alert'],
            'mastery' => ['mastery' => ['equipment.longsword', 'equipment.longbow', 'equipment.greataxe', 'equipment.dagger']],
            'order' => ['order' => 'protector'],
            'expertise' => ['expertise' => ['skill.athletics']],
            // Known from the background already.
            'species_skill' => ['species_skill' => 'skill.athletics'],
            'languages' => ['languages' => ['language.infernal']],
            'extra_languages' => ['extra_languages' => ['language.elvish']],
            'tools.class' => ['tools' => ['class' => ['equipment.lute']]],
            'tools.background' => ['tools' => ['background' => ['equipment.lute']]],
        ];
        foreach ($wrong as $field => $choices) {
            $this->choose($id, $choices)->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        $this->choose($id, ['species_feat' => ['key' => 'feat.savage-attacker']])->assertUnprocessable()->assertJsonValidationErrors('species_feat');
        // The same skill twice, from Skillful and Skilled.
        $this->choose($id, ['species_skill' => 'skill.stealth', 'species_feat' => ['key' => 'feat.skilled', 'skills' => ['skill.stealth']]])
            ->assertUnprocessable()->assertJsonValidationErrors('species_feat');

        // The game master reads the sheet but doesn't choose.
        Sanctum::actingAs($this->master);
        $this->getJson($this->url($id, '/choices'))->assertForbidden();
        $this->putJson($this->url($id, '/choices'), [])->assertForbidden();
        $this->getJson($this->url($id))->assertOk()->assertJsonPath('sheet.choices.complete', false);
    }

    public function test_an_elf_rogue_has_expertise_keen_senses_and_an_extra_language(): void
    {
        $id = $this->character('rogue', ['skill.stealth', 'skill.acrobatics', 'skill.insight', 'skill.deception'],
            ['species' => 'species.elf', 'subspecies' => 'subspecies.elven-lineage-wood-elf']);
        $options = $this->choices($id);

        // Insight is known already, so Keen Senses offers the other two.
        $this->assertSame(['skill.perception', 'skill.survival'], $options['species_skill']['options']);
        $this->assertSame(['language.common', 'language.thieves-cant'], $options['languages']['known']);
        $this->assertNotContains('language.druidic', $options['languages']['options']);
        $this->assertContains('language.infernal', $options['extra_languages']['options']);
        // Simple weapons and the martial ones a Rogue is proficient with.
        $weapons = array_column($options['mastery']['options'], 'key');
        $this->assertContains('equipment.dagger', $weapons);
        $this->assertContains('equipment.rapier', $weapons);
        $this->assertNotContains('equipment.longsword', $weapons);

        // Expertise can go to the skill the species teaches in the same save, not to an unknown one.
        $this->choose($id, ['expertise' => ['skill.perception']])->assertUnprocessable()->assertJsonValidationErrors('expertise');
        $valid = ['species_skill' => 'skill.perception', 'expertise' => ['skill.perception', 'skill.stealth'], 'extra_languages' => ['language.infernal']];
        $sheet = $this->choose($id, $valid)->assertOk()->json('sheet');
        // Dexterity +2 and twice the proficiency bonus.
        $this->assertSame(6, $this->skill($sheet, 'skill.stealth')['modifier']);
        $this->assertTrue($this->skill($sheet, 'skill.stealth')['expertise']);
        // 10 + Wisdom 1 + twice 2.
        $this->assertSame(15, $sheet['passive_perception']);
        $this->assertContains('language.thieves-cant', $sheet['languages']);
        $this->assertContains('language.infernal', $sheet['languages']);

        // Expertise falls away with the skill it was in.
        $sheet = $this->choose($id, ['species_skill' => 'skill.survival', 'expertise' => ['skill.stealth']])->assertOk()->json('sheet');
        $this->assertSame(1, $sheet['choices']['missing']['expertise']);
        $this->assertFalse($this->skill($sheet, 'skill.perception')['proficient']);
    }

    public function test_a_divine_order_changes_cantrips_checks_and_proficiencies(): void
    {
        $id = $this->character('cleric', ['skill.history', 'skill.medicine'], ['background' => 'background.criminal', 'background_bonus' => ['dex' => 2, 'con' => 1]]);
        $this->assertSame(['protector', 'thaumaturge'], $this->choices($id)['order']['options']);

        $sheet = $this->choose($id, ['order' => 'protector'])->assertOk()->json('sheet');
        $this->assertContains('equipment-category.heavy-armor', $sheet['proficiencies']['armor']);
        $this->assertContains('equipment-category.martial-weapons', $sheet['proficiencies']['weapons']);
        $this->assertSame(3, $sheet['spells']['limits']['cantrips']);

        $sheet = $this->choose($id, ['order' => 'thaumaturge'])->assertOk()->json('sheet');
        $this->assertNotContains('equipment-category.heavy-armor', $sheet['proficiencies']['armor']);
        $this->assertSame(4, $sheet['spells']['limits']['cantrips']);
        $this->assertSame(4, $sheet['spellcasting']['cantrips']);
        // Intelligence 0, plus Wisdom 1; History has the proficiency bonus only.
        $this->assertSame(1, $this->skill($sheet, 'skill.religion')['modifier']);
        $this->assertSame(1, $this->skill($sheet, 'skill.arcana')['modifier']);
        $this->assertSame(2, $this->skill($sheet, 'skill.history')['modifier']);

        $cantrips = ['spell.guidance', 'spell.light', 'spell.sacred-flame', 'spell.thaumaturgy'];
        $this->putJson($this->url($id, '/spells'), ['cantrips' => $cantrips, 'prepared' => []])->assertOk();
        // Back to Protector: the fourth cantrip goes with the role.
        $sheet = $this->choose($id, ['order' => 'protector'])->assertOk()->json('sheet');
        $this->assertCount(3, $sheet['spells']['cantrips']);
    }

    public function test_a_human_can_take_magic_initiate_from_versatile(): void
    {
        $id = $this->humanFighter();
        $sheet = $this->choose($id, ['species_feat' => ['key' => 'feat.magic-initiate']])->assertOk()->json('sheet');
        $this->assertTrue($sheet['spells']['missing']['initiate']);
        $this->getJson($this->url($id, '/spells'))->assertOk()->assertJsonPath('initiate', [['source' => 'species', 'list' => null]]);

        $initiate = ['species' => ['list' => 'cleric', 'ability' => 'wis', 'cantrips' => ['spell.guidance', 'spell.light'], 'spell' => 'spell.bless']];
        $sheet = $this->putJson($this->url($id, '/spells'), ['cantrips' => [], 'prepared' => [], 'initiate' => $initiate])->assertOk()->json('sheet');
        $this->assertTrue($sheet['spells']['complete']);
        // Spells and choices live side by side in the build.
        $this->assertSame('feat.magic-initiate', $sheet['choices']['species_feat']['key']);
        $sheet = $this->choose($id, ['species_feat' => ['key' => 'feat.magic-initiate'], 'languages' => ['language.orc']])->assertOk()->json('sheet');
        $this->assertSame('spell.bless', $sheet['spells']['initiate'][0]['spell']);
    }

    public function test_choices_grow_with_levels(): void
    {
        // A Bard: instruments at level 1, Expertise from level 2.
        $bard = $this->character('bard', ['skill.performance', 'skill.persuasion', 'skill.deception']);
        $this->assertNull($this->choices($bard)['expertise']);
        $this->choose($bard, ['tools' => ['class' => ['equipment.lute', 'equipment.flute', 'equipment.drum'], 'background' => ['equipment.dice']]])
            ->assertOk()->assertJsonPath('sheet.choices.missing.tools', 0);
        $this->levelTo($bard, 2);
        $this->getJson($this->url($bard))->assertJsonPath('sheet.choices.missing.expertise', 2);

        // A Wizard's Scholar at level 2 takes one of six skills it's proficient in.
        $wizard = $this->character('wizard', ['skill.arcana', 'skill.insight']);
        $this->levelTo($wizard, 2);
        $this->choose($wizard, ['expertise' => ['skill.insight']])->assertUnprocessable();
        $this->choose($wizard, ['expertise' => ['skill.arcana']])->assertOk()->assertJsonPath('sheet.choices.missing.expertise', 0);
    }

    public function test_a_barbarian_masters_melee_weapons_and_a_wizard_none(): void
    {
        $barbarian = $this->character('barbarian', ['skill.nature', 'skill.survival']);
        $mastery = $this->choices($barbarian)['mastery'];
        $this->assertSame(2, $mastery['count']);
        $this->assertContains('equipment.greataxe', array_column($mastery['options'], 'key'));
        $this->assertNotContains('equipment.longbow', array_column($mastery['options'], 'key'));

        $wizard = $this->character('wizard', ['skill.arcana', 'skill.insight']);
        $options = $this->choices($wizard);
        $this->assertNull($options['mastery']);
        $this->assertNull($options['fighting_style']);
        $this->assertNull($options['order']);
        $this->assertNull($options['species_feat']);
    }

    public function test_a_level_up_does_not_offer_the_level_one_fighting_style_again(): void
    {
        $id = $this->humanFighter();
        $this->choose($id, ['fighting_style' => 'feat.defense'])->assertOk();
        // A Champion's Additional Fighting Style comes at level 7.
        $asi = ['feat' => 'feat.ability-score-improvement', 'increase' => ['str' => 2]];
        $this->levelTo($id, 6, [3 => ['subclass' => 'subclass.champion'], 4 => ['increase' => ['con' => 2]] + $asi, 6 => ['increase' => ['dex' => 2]] + $asi]);
        Sanctum::actingAs($this->master);
        $this->postJson($this->url($id, '/grant'))->assertOk();
        Sanctum::actingAs($this->player);
        $styles = $this->getJson($this->url($id, '/level-up'))->assertOk()->json('fighting_style.options');
        $this->assertNotContains('feat.defense', $styles);
        $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed', 'fighting_style' => 'feat.archery'])->assertOk();
        // And the other way round.
        $this->choose($id, ['fighting_style' => 'feat.archery'])->assertUnprocessable()->assertJsonValidationErrors('fighting_style');
    }
}
