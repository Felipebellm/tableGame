<?php

namespace Tests\Feature;

use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Level 1 characters by the Fantasia 5E rules, checked against the real shipped content. */
class CharacterTest extends TestCase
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

    /** A high elf wizard sage by the standard array, everything valid. */
    private function wizard(array $changes = []): array
    {
        return array_replace([
            'name' => '  Ilvara ',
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
        ], $changes);
    }

    private function create(array $input, ?User $as = null)
    {
        Sanctum::actingAs($as ?? $this->player);

        return $this->postJson("/api/tables/{$this->table->id}/characters", $input);
    }

    private function ability(array $sheet, string $index): array
    {
        return collect($sheet['abilities'])->firstWhere('index', $index);
    }

    private function skill(array $sheet, string $key): array
    {
        return collect($sheet['skills'])->firstWhere('key', $key);
    }

    public function test_a_player_makes_a_level_1_wizard_and_gets_the_sheet(): void
    {
        $response = $this->create($this->wizard())->assertCreated()
            ->assertJsonPath('name', 'Ilvara')
            ->assertJsonPath('level', 1)
            ->assertJsonPath('mine', true)
            ->assertJsonPath('can_edit', true);

        $sheet = $response->json('sheet');
        // Intelligence 15 + 2 = 17 (+3); Constitution 13 + 1 = 14 (+2).
        $this->assertSame(['score' => 17, 'modifier' => 3, 'save' => 5, 'save_proficient' => true], array_intersect_key($this->ability($sheet, 'int'), array_flip(['score', 'modifier', 'save', 'save_proficient'])));
        $this->assertSame(14, $this->ability($sheet, 'con')['score']);
        $this->assertSame(-1, $this->ability($sheet, 'str')['modifier']);
        $this->assertSame(2, $sheet['proficiency_bonus']);
        // d6 + Constitution modifier.
        $this->assertSame(8, $sheet['hit_points']['max']);
        $this->assertSame(['value' => 12, 'armor' => null, 'shield' => null, 'from' => 'unarmored', 'items' => []], $sheet['armor_class']);
        $this->assertSame(2, $sheet['initiative']);
        $this->assertSame(30, $sheet['speed']);
        $this->assertSame(11, $sheet['passive_perception']);
        // Arcana from the sage, Investigation from the class choice, Athletics untrained.
        $this->assertSame(['proficient' => true, 'modifier' => 5], array_intersect_key($this->skill($sheet, 'skill.arcana'), array_flip(['proficient', 'modifier'])));
        $this->assertTrue($this->skill($sheet, 'skill.investigation')['proficient']);
        $this->assertSame(-1, $this->skill($sheet, 'skill.athletics')['modifier']);
        $this->assertSame(['ability' => 'int', 'save_dc' => 13, 'attack_bonus' => 5, 'items' => [], 'cantrips' => 3, 'prepared' => 4, 'slots' => ['1' => 2]], $sheet['spellcasting']);
        $features = collect($sheet['features'])->pluck('key');
        $this->assertTrue($features->contains('feature.wizard-spellcasting'));
        $this->assertTrue($features->contains('trait.darkvision-60'));
        $this->assertTrue($features->contains('feat.magic-initiate'));
        $this->assertContains('equipment.calligraphers-supplies', $sheet['proficiencies']['tools']);
        $this->assertContains('equipment.spellbook', array_column($sheet['inventory']['items'], 'key'));
        $this->assertSame('Wizard', $sheet['names']['class.wizard']['name']);
        // Every key on the sheet comes with its name, the features and skills included.
        $this->assertSame('Spellcasting', $sheet['names']['feature.wizard-spellcasting']['name']);
        $this->assertSame('Arcana', $sheet['names']['skill.arcana']['name']);
        $this->assertSame(['name' => 'Intelligence', 'kind' => 'ability', 'short' => 'INT'], $sheet['names']['ability.int']);
    }

    public function test_the_sheet_comes_in_the_readers_language(): void
    {
        $id = $this->create($this->wizard())->json('id');

        $sheet = $this->withHeader('Accept-Language', 'pt-BR')
            ->getJson("/api/tables/{$this->table->id}/characters/{$id}")
            ->assertOk()
            ->assertJsonPath('sheet.size_name', 'Médio')
            ->json('sheet');
        // Keys hold dots, so read them directly rather than by JSON path.
        $this->assertSame('Mago', $sheet['names']['class.wizard']['name']);
        $this->assertSame(['name' => 'Inteligência', 'kind' => 'ability', 'short' => 'INT'], $sheet['names']['ability.int']);
    }

    public function test_armor_from_the_starting_gear_sets_the_armor_class(): void
    {
        $fighter = $this->wizard([
            'class' => 'class.fighter',
            'species' => 'species.dwarf',
            'subspecies' => null,
            'background' => 'background.soldier',
            'abilities' => ['str' => 15, 'dex' => 13, 'con' => 14, 'int' => 8, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['str' => 2, 'con' => 1],
            'skills' => ['skill.perception', 'skill.survival'],
        ]);

        $sheet = $this->create($fighter)->assertCreated()->json('sheet');

        // Chain mail: 16, no Dexterity.
        $this->assertSame(['value' => 16, 'armor' => 'equipment.chain-mail', 'shield' => null, 'from' => 'armor', 'defense' => false, 'items' => []], $sheet['armor_class']);
        // d10 + Constitution 15 (+2) + Dwarven Toughness.
        $this->assertSame(13, $sheet['hit_points']['max']);
        $this->assertNull($sheet['spellcasting']);
        $this->assertContains('equipment-category.martial-weapons', $sheet['proficiencies']['weapons']);
        $this->assertContains('equipment-category.armor', $sheet['proficiencies']['armor']);
        // The shield proficiency points at the Shield item; it is armor, not a tool.
        $this->assertContains('equipment.shield', $sheet['proficiencies']['armor']);
        $this->assertSame([], $sheet['proficiencies']['tools']);
    }

    public function test_point_buy_and_the_standard_array_are_checked(): void
    {
        $this->create($this->wizard(['abilities' => ['str' => 15, 'dex' => 14, 'con' => 13, 'int' => 15, 'wis' => 12, 'cha' => 10]]))
            ->assertUnprocessable()->assertJsonValidationErrors('abilities');

        // 15, 15, 15 cost 27 on their own; the 8s are free.
        $this->create($this->wizard([
            'ability_method' => 'point-buy',
            'abilities' => ['str' => 8, 'dex' => 15, 'con' => 15, 'int' => 15, 'wis' => 8, 'cha' => 8],
        ]))->assertCreated();

        $this->create($this->wizard([
            'ability_method' => 'point-buy',
            'abilities' => ['str' => 9, 'dex' => 15, 'con' => 15, 'int' => 15, 'wis' => 8, 'cha' => 8],
        ]))->assertUnprocessable()->assertJsonValidationErrors(['abilities' => '28']);

        $this->create($this->wizard([
            'ability_method' => 'point-buy',
            'abilities' => ['str' => 16, 'dex' => 8, 'con' => 8, 'int' => 8, 'wis' => 8, 'cha' => 8],
        ]))->assertUnprocessable()->assertJsonValidationErrors('abilities');
    }

    public function test_rolled_scores_must_be_the_ones_rolled_and_are_used_once(): void
    {
        Sanctum::actingAs($this->player);
        $first = $this->postJson("/api/tables/{$this->table->id}/characters/rolls")->assertOk()->assertJsonPath('count', 1);
        $this->assertCount(6, $first->json('sets'));
        foreach ($first->json('sets') as $set) {
            $this->assertCount(4, $set['dice']);
            $this->assertSame($set['dice'][0] + $set['dice'][1] + $set['dice'][2], $set['total']);
        }

        $roll = $this->postJson("/api/tables/{$this->table->id}/characters/rolls")->assertJsonPath('count', 2);
        $totals = array_column($roll->json('sets'), 'total');
        $abilities = array_combine(['str', 'dex', 'con', 'int', 'wis', 'cha'], $totals);
        // The +2 goes where it can't pass 20 (a rolled 18 + 2 is the most).
        $input = $this->wizard(['ability_method' => 'roll', 'abilities' => $abilities, 'background_bonus' => ['con' => 1, 'int' => 1, 'wis' => 1]]);

        $wrong = $abilities;
        $wrong['str'] = $wrong['str'] === 18 ? 17 : $wrong['str'] + 1;
        $this->create([...$input, 'abilities' => $wrong])->assertUnprocessable()->assertJsonValidationErrors('abilities');

        $sheet = $this->create($input)->assertCreated()->json('sheet');
        $this->assertSame('roll', $sheet['ability_method']);
        $this->assertSame(2, $sheet['abilities_rolled']['count']);
        $this->assertSame($roll->json('sets'), $sheet['abilities_rolled']['sets']);

        // Used up: the same scores can't make a second character.
        $this->create($input)->assertUnprocessable()->assertJsonValidationErrors('abilities');
    }

    public function test_the_background_bonus_follows_the_rules(): void
    {
        // Strength isn't one of the sage's abilities.
        $this->create($this->wizard(['background_bonus' => ['str' => 2, 'int' => 1]]))
            ->assertUnprocessable()->assertJsonValidationErrors('background_bonus');
        $this->create($this->wizard(['background_bonus' => ['int' => 2, 'wis' => 2]]))
            ->assertUnprocessable()->assertJsonValidationErrors('background_bonus');
        $this->create($this->wizard(['background_bonus' => ['con' => 1, 'int' => 1, 'wis' => 1]]))->assertCreated();
    }

    public function test_class_skills_are_checked(): void
    {
        $this->create($this->wizard(['skills' => ['skill.investigation']]))
            ->assertUnprocessable()->assertJsonValidationErrors(['skills' => '2']);
        $this->create($this->wizard(['skills' => ['skill.investigation', 'skill.stealth']]))
            ->assertUnprocessable()->assertJsonValidationErrors('skills');
        // The sage already gives Arcana.
        $this->create($this->wizard(['skills' => ['skill.arcana', 'skill.medicine']]))
            ->assertUnprocessable()->assertJsonValidationErrors('skills');
    }

    public function test_lineage_size_and_content_are_checked(): void
    {
        $this->create($this->wizard(['subspecies' => null]))->assertUnprocessable()->assertJsonValidationErrors('subspecies');
        $this->create($this->wizard(['subspecies' => 'subspecies.draconic-ancestor-red']))->assertUnprocessable()->assertJsonValidationErrors('subspecies');
        $this->create($this->wizard(['class' => 'spell.fireball']))->assertUnprocessable()->assertJsonValidationErrors('class');
        // A human picks a size; a dwarf has no lineage to pick.
        $this->create($this->wizard(['species' => 'species.human', 'subspecies' => null]))->assertUnprocessable()->assertJsonValidationErrors('size');
        $this->create($this->wizard(['species' => 'species.human', 'subspecies' => null, 'size' => 'Small']))
            ->assertCreated()->assertJsonPath('sheet.size', 'Small');
        $this->create($this->wizard(['species' => 'species.dwarf', 'subspecies' => 'subspecies.elven-lineage-drow']))
            ->assertCreated()->assertJsonPath('subspecies', null);
        $this->create($this->wizard(['class_equipment' => 5]))->assertUnprocessable()->assertJsonValidationErrors('class_equipment');
    }

    public function test_the_party_list_and_who_sees_a_sheet(): void
    {
        $id = $this->create($this->wizard())->json('id');
        $other = User::factory()->create();
        $this->table->addPlayer($other);
        $outsider = User::factory()->create();
        $sheet = "/api/tables/{$this->table->id}/characters/{$id}";

        // Another player sees the party, not the sheet.
        Sanctum::actingAs($other);
        $party = $this->getJson("/api/tables/{$this->table->id}/characters")
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Ilvara')
            ->assertJsonPath('data.0.player.id', $this->player->id)
            ->assertJsonPath('data.0.can_view', false)
            ->assertJsonPath('data.0.mine', false)
            ->assertJsonMissingPath('data.0.sheet');
        $this->assertSame('Wizard', $party->json('names')['class.wizard']);
        $this->getJson($sheet)->assertForbidden();

        // The game master reads it but can't change it.
        Sanctum::actingAs($this->master);
        $this->getJson($sheet)->assertOk()->assertJsonPath('can_edit', false)->assertJsonPath('sheet.hit_points.max', 8);
        $this->patchJson($sheet, ['name' => 'Renamed'])->assertForbidden();
        $this->deleteJson($sheet)->assertForbidden();

        // Outsiders don't learn it exists.
        Sanctum::actingAs($outsider);
        $this->getJson($sheet)->assertNotFound();
        $this->getJson("/api/tables/{$this->table->id}/characters")->assertNotFound();

        // Its player renames and deletes it.
        Sanctum::actingAs($this->player);
        $this->patchJson($sheet, ['name' => ' Ilvara Moonwhisper '])->assertOk()->assertJsonPath('name', 'Ilvara Moonwhisper');
        $this->deleteJson($sheet)->assertNoContent();
        $this->assertSame(0, Character::count());
    }

    public function test_a_character_of_another_table_is_not_found_here(): void
    {
        $id = $this->create($this->wizard())->json('id');
        $elsewhere = GameTable::createWithMaster($this->player, RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(), ['name' => 'Elsewhere']);

        Sanctum::actingAs($this->player);
        $this->getJson("/api/tables/{$elsewhere->id}/characters/{$id}")->assertNotFound();
    }
}
