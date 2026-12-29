<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Levelling up by the Fantasia 5E rules: the game master grants, the player chooses. */
class LevelUpTest extends TestCase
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

    /** A high elf wizard sage: Intelligence 17, Constitution 14 (+2), d6 hit points. */
    private function wizard(): int
    {
        return $this->createCharacter([
            'name' => 'Ilvara',
            'class' => 'class.wizard',
            'species' => 'species.elf',
            'subspecies' => 'subspecies.elven-lineage-high-elf',
            'background' => 'background.sage',
            'ability_method' => 'standard',
            'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 15, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['int' => 2, 'con' => 1],
            'skills' => ['skill.investigation', 'skill.medicine'],
            'class_equipment' => 0,
            'background_equipment' => 0,
        ]);
    }

    /** A dwarf paladin soldier in chain mail with a shield: Armor Class 18. */
    private function paladin(): int
    {
        return $this->createCharacter([
            'name' => 'Brannoc',
            'class' => 'class.paladin',
            'species' => 'species.dwarf',
            'background' => 'background.soldier',
            'ability_method' => 'standard',
            'abilities' => ['str' => 15, 'dex' => 10, 'con' => 14, 'int' => 8, 'wis' => 12, 'cha' => 13],
            'background_bonus' => ['str' => 2, 'con' => 1],
            'skills' => ['skill.insight', 'skill.persuasion'],
            'class_equipment' => 0,
            'background_equipment' => 0,
        ]);
    }

    private function createCharacter(array $input): int
    {
        Sanctum::actingAs($this->player);

        return $this->postJson("/api/tables/{$this->table->id}/characters", $input)->assertCreated()->json('id');
    }

    private function url(int $id, string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters/{$id}{$path}";
    }

    private function grant(int $id)
    {
        Sanctum::actingAs($this->master);

        return $this->postJson($this->url($id, '/grant'))->assertOk();
    }

    private function take(int $id, array $choices = [])
    {
        Sanctum::actingAs($this->player);

        return $this->postJson($this->url($id, '/level-up'), $choices + ['hit_points' => 'fixed']);
    }

    /** Grant and take levels up to $level with fixed hit points and $choices by level. */
    private function levelTo(int $id, int $level, array $choices = []): array
    {
        $sheet = [];
        for ($next = 2; $next <= $level; $next++) {
            $this->grant($id);
            $sheet = $this->take($id, $choices[$next] ?? [])->assertOk()->json('sheet');
        }

        return $sheet;
    }

    private function nextLevel(int $id)
    {
        Sanctum::actingAs($this->player);

        return $this->getJson($this->url($id, '/level-up'));
    }

    public function test_the_game_master_grants_a_level_and_can_take_back_an_unused_one(): void
    {
        $id = $this->wizard();

        // The player can't grant their own levels.
        Sanctum::actingAs($this->player);
        $this->postJson($this->url($id, '/grant'))->assertForbidden();
        $this->getJson($this->url($id))->assertJsonPath('can_level_up', false)->assertJsonPath('can_grant', false);

        $this->grant($id)
            ->assertJsonPath('level', 1)
            ->assertJsonPath('granted_level', 2)
            ->assertJsonPath('can_level_up', false)
            ->assertJsonPath('can_take_back', true);

        Sanctum::actingAs($this->player);
        $this->getJson($this->url($id))->assertJsonPath('can_level_up', true);

        Sanctum::actingAs($this->master);
        $this->deleteJson($this->url($id, '/grant'))->assertOk()->assertJsonPath('granted_level', 1);
        $this->deleteJson($this->url($id, '/grant'))->assertStatus(409);

        // Someone not at the table doesn't learn the character exists.
        Sanctum::actingAs(User::factory()->create());
        $this->postJson($this->url($id, '/grant'))->assertNotFound();
    }

    public function test_a_level_is_taken_only_when_granted_and_only_by_its_player(): void
    {
        $id = $this->wizard();

        $this->nextLevel($id)->assertStatus(409);
        $this->take($id)->assertStatus(409);

        $this->grant($id);
        // The game master grants but doesn't choose for the player.
        $this->getJson($this->url($id, '/level-up'))->assertForbidden();
        $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed'])->assertForbidden();

        $this->take($id, ['hit_points' => 'max'])->assertUnprocessable()->assertJsonValidationErrors('hit_points');
    }

    public function test_level_2_adds_the_fixed_hit_points_and_the_new_features(): void
    {
        $id = $this->wizard();
        $this->grant($id);

        $options = $this->nextLevel($id)->assertOk()
            ->assertJsonPath('level', 2)
            ->assertJsonPath('hit_points', ['die' => 6, 'fixed' => 4, 'con_modifier' => 2, 'con_items' => ['raise' => 0, 'least' => 0], 'bonus' => 0])
            ->assertJsonPath('subclass', null)
            ->assertJsonPath('feat', null)
            ->assertJsonPath('fighting_style', null)
            ->assertJsonPath('changes.proficiency_bonus', [2, 2])
            ->assertJsonPath('changes.spellcasting.prepared', [4, 5])
            ->assertJsonPath('changes.spellcasting.slots', [['1' => 2], ['1' => 3]])
            ->json();
        $this->assertSame([['key' => 'feature.wizard-scholar', 'from' => 'class', 'level' => 2]], $options['features']);
        $this->assertArrayHasKey('feature.wizard-scholar', $options['names']);

        $response = $this->take($id)->assertOk()
            ->assertJsonPath('level', 2)
            ->assertJsonPath('can_level_up', false)
            ->assertJsonPath('level_up.hit_points', ['method' => 'fixed', 'value' => 4, 'gain' => 6]);
        $sheet = $response->json('sheet');

        // 8 at level 1, then 4 + 2.
        $this->assertSame(14, $sheet['hit_points']['max']);
        $this->assertSame(['die' => 6, 'count' => 2], $sheet['hit_dice']);
        $this->assertSame(5, $sheet['spellcasting']['prepared']);
        $this->assertContains('feature.wizard-scholar', array_column($sheet['features'], 'key'));
        $this->assertSame('fixed', $sheet['levels'][0]['hit_points']['method']);
    }

    public function test_a_rolled_level_is_rolled_once_and_the_game_master_sees_it(): void
    {
        $id = $this->wizard();
        $this->grant($id);

        $rolled = $this->take($id, ['hit_points' => 'roll'])->assertOk()->json('level_up.hit_points');
        $this->assertSame('roll', $rolled['method']);
        $this->assertContains($rolled['value'], range(1, 6));
        $this->assertSame($rolled['value'] + 2, $rolled['gain']);

        Sanctum::actingAs($this->master);
        $sheet = $this->getJson($this->url($id))->assertOk()->json('sheet');
        $this->assertSame(8 + $rolled['gain'], $sheet['hit_points']['max']);
        $this->assertSame(['method' => 'roll', 'value' => $rolled['value'], 'gain' => $rolled['gain']], $sheet['levels'][0]['hit_points']);
    }

    public function test_level_3_asks_for_the_subclass(): void
    {
        $id = $this->wizard();
        $this->levelTo($id, 2);
        $this->grant($id);

        $this->nextLevel($id)->assertOk()
            ->assertJsonPath('subclass.options.0.key', 'subclass.evoker')
            ->assertJsonPath('subclass.options.0.features', ['feature.evoker-evocation-savant', 'feature.evoker-potent-cantrip']);

        $this->take($id)->assertUnprocessable()->assertJsonValidationErrors('subclass');
        $this->take($id, ['subclass' => 'subclass.champion'])->assertUnprocessable()->assertJsonValidationErrors('subclass');

        $sheet = $this->take($id, ['subclass' => 'subclass.evoker'])->assertOk()->json('sheet');
        $this->assertSame('subclass.evoker', $sheet['subclass']);
        $features = collect($sheet['features']);
        $this->assertSame('subclass', $features->firstWhere('key', 'feature.evoker-potent-cantrip')['from']);
        // The "Wizard Subclass" placeholder gives way to the subclass's own features.
        $this->assertNull($features->firstWhere('key', 'feature.wizard-subclass'));
        $this->assertSame('Evoker', $sheet['names']['subclass.evoker']['name']);
    }

    public function test_level_4_takes_a_feat_and_its_ability_increase(): void
    {
        $id = $this->wizard();
        $this->levelTo($id, 3, [3 => ['subclass' => 'subclass.evoker']]);
        $this->grant($id);

        $feat = $this->nextLevel($id)->assertOk()
            ->assertJsonPath('feat.from', 'feature.wizard-ability-score-improvement')
            ->json('feat');
        $keys = array_column($feat['options'], 'key');
        $this->assertSame('feat.ability-score-improvement', $keys[0]);
        // Dexterity 14 meets Grappler's 13; Magic Initiate (from the background) can be taken again.
        $this->assertContains('feat.grappler', $keys);
        $this->assertContains('feat.magic-initiate', $keys);
        // No Fighting Style feature, and the boons wait for level 19.
        $this->assertNotContains('feat.defense', $keys);
        $this->assertNotContains('feat.boon-of-fate', $keys);

        $this->take($id)->assertUnprocessable()->assertJsonValidationErrors('feat');
        $asi = ['feat' => 'feat.ability-score-improvement'];
        $this->take($id, $asi + ['increase' => ['int' => 3]])->assertUnprocessable()->assertJsonValidationErrors('increase');
        $this->take($id, $asi + ['increase' => ['int' => 1]])->assertUnprocessable()->assertJsonValidationErrors('increase');
        $this->take($id, $asi + ['increase' => ['int' => 1, 'luck' => 1]])->assertUnprocessable()->assertJsonValidationErrors('increase');

        $sheet = $this->take($id, $asi + ['increase' => ['int' => 2]])->assertOk()->json('sheet');
        $int = collect($sheet['abilities'])->firstWhere('index', 'int');
        $this->assertSame([19, 4], [$int['score'], $int['modifier']]);
        // 8 + proficiency 2 + Intelligence 4.
        $this->assertSame(14, $sheet['spellcasting']['save_dc']);
        $this->assertContains(
            ['key' => 'feat.ability-score-improvement', 'from' => 'feat', 'level' => 4],
            $sheet['features'],
        );
        $this->assertNull(collect($sheet['features'])->firstWhere('key', 'feature.wizard-ability-score-improvement'));
    }

    public function test_an_increase_cannot_go_above_the_feats_cap(): void
    {
        $id = $this->wizard();
        $asi = ['feat' => 'feat.ability-score-improvement', 'increase' => ['int' => 2]];
        $this->levelTo($id, 7, [3 => ['subclass' => 'subclass.evoker'], 4 => $asi]);
        $this->grant($id);

        // Intelligence 19: +2 would make 21.
        $this->take($id, $asi)->assertUnprocessable()->assertJsonValidationErrors('increase');
        $sheet = $this->take($id, ['feat' => 'feat.ability-score-improvement', 'increase' => ['int' => 1, 'con' => 1]])->assertOk()->json('sheet');

        $this->assertSame(20, collect($sheet['abilities'])->firstWhere('index', 'int')['score']);
        // Constitution 15 is still +2: 8, then seven levels of 4 + 2.
        $this->assertSame(8 + 7 * 6, $sheet['hit_points']['max']);
    }

    public function test_skilled_teaches_skills_the_character_does_not_have(): void
    {
        $id = $this->wizard();
        $this->levelTo($id, 3, [3 => ['subclass' => 'subclass.evoker']]);
        $this->grant($id);

        $skilled = ['feat' => 'feat.skilled'];
        $this->take($id, $skilled + ['feat_skills' => ['skill.stealth', 'skill.insight']])->assertUnprocessable()->assertJsonValidationErrors('feat_skills');
        // Arcana comes from the background already.
        $this->take($id, $skilled + ['feat_skills' => ['skill.stealth', 'skill.insight', 'skill.arcana']])->assertUnprocessable()->assertJsonValidationErrors('feat_skills');

        $sheet = $this->take($id, $skilled + ['feat_skills' => ['skill.stealth', 'skill.insight', 'skill.perception']])->assertOk()->json('sheet');
        $perception = collect($sheet['skills'])->firstWhere('key', 'skill.perception');
        $this->assertTrue($perception['proficient']);
        // Wisdom 12 (+1) + proficiency 2.
        $this->assertSame(3, $perception['modifier']);
        $this->assertSame(13, $sheet['passive_perception']);
    }

    public function test_a_paladin_picks_a_fighting_style_at_level_2(): void
    {
        $id = $this->paladin();
        Sanctum::actingAs($this->player);
        $this->assertSame(18, $this->getJson($this->url($id))->json('sheet.armor_class.value'));
        $this->grant($id);

        $this->nextLevel($id)->assertOk()
            ->assertJsonPath('fighting_style.from', 'feature.paladin-fighting-style')
            ->assertJsonPath('fighting_style.options', ['feat.archery', 'feat.defense', 'feat.great-weapon-fighting', 'feat.two-weapon-fighting', 'blessed-warrior']);

        $this->take($id)->assertUnprocessable()->assertJsonValidationErrors('fighting_style');
        $this->take($id, ['fighting_style' => 'feat.alert'])->assertUnprocessable()->assertJsonValidationErrors('fighting_style');

        $sheet = $this->take($id, ['fighting_style' => 'feat.defense'])->assertOk()->json('sheet');
        // Defense: +1 while wearing armor.
        $this->assertSame(19, $sheet['armor_class']['value']);
        $this->assertTrue($sheet['armor_class']['defense']);
        $this->assertSame('feat.defense', $sheet['levels'][0]['fighting_style']);
    }

    public function test_levels_are_taken_one_at_a_time_up_to_20(): void
    {
        $id = $this->wizard();
        $this->grant($id);
        $this->grant($id)->assertJsonPath('granted_level', 3);

        $this->take($id)->assertOk()->assertJsonPath('level', 2)->assertJsonPath('can_level_up', true);
        $this->take($id, ['subclass' => 'subclass.evoker'])->assertOk()->assertJsonPath('level', 3)->assertJsonPath('can_level_up', false);
        $this->take($id)->assertStatus(409);

        for ($level = 4; $level <= 19; $level++) {
            $this->grant($id);
        }
        $this->grant($id)->assertJsonPath('granted_level', 20)->assertJsonPath('can_grant', false);
        Sanctum::actingAs($this->master);
        $this->postJson($this->url($id, '/grant'))->assertUnprocessable();
    }
}
