<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Choosing spells by the Fantasia 5E rules: class lists, the Wizard's spellbook, Magic Initiate. */
class SpellsTest extends TestCase
{
    use RefreshDatabase;

    private User $master;

    private User $player;

    private GameTable $table;

    /** Six level 1 Wizard spells for a new spellbook. */
    private const BOOK = ['spell.burning-hands', 'spell.detect-magic', 'spell.mage-armor', 'spell.magic-missile', 'spell.shield', 'spell.sleep'];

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

    /** A sage wizard: Intelligence 17 (+3), Magic Initiate (Wizard) from the background. */
    private function wizard(): int
    {
        return $this->createCharacter([
            'class' => 'class.wizard', 'species' => 'species.elf', 'subspecies' => 'subspecies.elven-lineage-high-elf',
            'background' => 'background.sage',
            'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 15, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['int' => 2, 'con' => 1],
            'skills' => ['skill.investigation', 'skill.medicine'],
        ]);
    }

    /** An acolyte cleric: Wisdom 17, Magic Initiate (Cleric) from the background. */
    private function cleric(): int
    {
        return $this->createCharacter([
            'class' => 'class.cleric', 'species' => 'species.dwarf', 'background' => 'background.acolyte',
            'abilities' => ['str' => 10, 'dex' => 8, 'con' => 14, 'int' => 12, 'wis' => 15, 'cha' => 13],
            'background_bonus' => ['wis' => 2, 'cha' => 1],
            'skills' => ['skill.history', 'skill.medicine'],
        ]);
    }

    private function fighter(): int
    {
        return $this->createCharacter([
            'class' => 'class.fighter', 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'abilities' => ['str' => 15, 'dex' => 13, 'con' => 14, 'int' => 8, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['str' => 2, 'con' => 1],
            'skills' => ['skill.perception', 'skill.survival'],
        ]);
    }

    private function createCharacter(array $input): int
    {
        Sanctum::actingAs($this->player);

        return $this->postJson("/api/tables/{$this->table->id}/characters", $input + [
            'name' => 'Someone', 'ability_method' => 'standard', 'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
    }

    private function url(int $id, string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters/{$id}{$path}";
    }

    private function choose(int $id, array $spells)
    {
        Sanctum::actingAs($this->player);

        return $this->putJson($this->url($id, '/spells'), $spells + ['cantrips' => [], 'prepared' => []]);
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

    public function test_a_new_wizard_has_a_spellbook_to_fill(): void
    {
        $id = $this->wizard();
        Sanctum::actingAs($this->player);

        $options = $this->getJson($this->url($id, '/spells'))->assertOk()
            ->assertJsonPath('limits.cantrips', 3)
            ->assertJsonPath('limits.prepared', 4)
            ->assertJsonPath('limits.max_level', 1)
            ->assertJsonPath('limits.spellbook.size', 6)
            ->assertJsonPath('initiate', [['source' => 'background', 'list' => 'wizard']])
            ->json();
        $this->assertContains('spell.fire-bolt', $options['cantrips']);
        $this->assertNotContains('spell.sacred-flame', $options['cantrips']);
        $this->assertContains('spell.magic-missile', $options['spells']);
        $this->assertNotContains('spell.cure-wounds', $options['spells']);
        $this->assertNotContains('spell.misty-step', $options['spells']);
        $this->assertSame(1, $options['spell_info']['spell.magic-missile']['level']);
        $this->assertArrayHasKey('spell.magic-missile', $options['names']);

        // Nothing chosen yet: the sheet says what's missing.
        $spells = $this->getJson($this->url($id))->json('sheet.spells');
        $this->assertFalse($spells['complete']);
        $this->assertSame(['cantrips' => 3, 'prepared' => 4, 'spellbook' => 6, 'land' => false, 'initiate' => true], $spells['missing']);
    }

    public function test_the_wizard_fills_the_spellbook_prepares_from_it_and_takes_magic_initiate(): void
    {
        $id = $this->wizard();
        $valid = [
            'cantrips' => ['spell.fire-bolt', 'spell.light', 'spell.mage-hand'],
            'spellbook' => self::BOOK,
            'prepared' => ['spell.magic-missile', 'spell.shield', 'spell.sleep', 'spell.mage-armor'],
            'initiate' => ['background' => ['ability' => 'int', 'cantrips' => ['spell.prestidigitation', 'spell.ray-of-frost'], 'spell' => 'spell.thunderwave']],
        ];

        $this->choose($id, ['cantrips' => ['spell.sacred-flame']] + $valid)->assertUnprocessable()->assertJsonValidationErrors('cantrips');
        $this->choose($id, ['cantrips' => [...$valid['cantrips'], 'spell.ray-of-frost']] + $valid)->assertUnprocessable()->assertJsonValidationErrors('cantrips');
        $this->choose($id, ['spellbook' => [...self::BOOK, 'spell.thunderwave']] + $valid)->assertUnprocessable()->assertJsonValidationErrors('spellbook');
        $this->choose($id, ['spellbook' => ['spell.misty-step']] + $valid)->assertUnprocessable()->assertJsonValidationErrors('spellbook');
        // Prepared from the book only.
        $this->choose($id, ['prepared' => ['spell.thunderwave']] + $valid)->assertUnprocessable()->assertJsonValidationErrors('prepared');
        // Magic Initiate (Wizard) draws from the Wizard list.
        $wrong = $valid['initiate']['background'];
        $this->choose($id, ['initiate' => ['background' => ['cantrips' => ['spell.sacred-flame']] + $wrong]] + $valid)
            ->assertUnprocessable()->assertJsonValidationErrors('initiate.background');
        $this->choose($id, ['initiate' => ['background' => ['ability' => 'str'] + $wrong]] + $valid)
            ->assertUnprocessable()->assertJsonValidationErrors('initiate.background');

        $spells = $this->choose($id, $valid)->assertOk()->json('sheet.spells');
        $this->assertTrue($spells['complete']);
        $this->assertSame(self::BOOK, $spells['spellbook']);
        $this->assertSame(['spell.mage-armor', 'spell.magic-missile', 'spell.shield', 'spell.sleep'], $spells['prepared']);
        // 8 + proficiency 2 + Intelligence 3.
        $this->assertSame(13, $spells['initiate'][0]['save_dc']);
        $this->assertSame('spell.thunderwave', $spells['initiate'][0]['spell']);
        $this->assertSame(1, $spells['levels']['spell.thunderwave']);

        // Fewer than the limits is saved, and shows as missing.
        $spells = $this->choose($id, ['cantrips' => ['spell.fire-bolt']] + $valid)->assertOk()->json('sheet.spells');
        $this->assertSame(2, $spells['missing']['cantrips']);
        $this->assertFalse($spells['complete']);

        // The game master reads the spells but doesn't choose them.
        Sanctum::actingAs($this->master);
        $this->putJson($this->url($id, '/spells'), $valid)->assertForbidden();
        $this->getJson($this->url($id, '/spells'))->assertForbidden();
    }

    public function test_the_spellbook_holds_higher_levels_only_from_when_they_open(): void
    {
        $id = $this->wizard();
        $this->levelTo($id, 3, [3 => ['subclass' => 'subclass.evoker']]);
        Sanctum::actingAs($this->player);

        $this->getJson($this->url($id, '/spells'))->assertOk()
            ->assertJsonPath('limits.spellbook.size', 10)
            ->assertJsonPath('limits.spellbook.capacity', ['1' => 10, '2' => 2])
            ->assertJsonPath('limits.max_level', 2);

        $levelTwo = ['spell.misty-step', 'spell.scorching-ray', 'spell.web'];
        $this->choose($id, ['spellbook' => [...self::BOOK, ...$levelTwo]])->assertUnprocessable()->assertJsonValidationErrors('spellbook');
        $spells = $this->choose($id, ['spellbook' => [...self::BOOK, 'spell.misty-step', 'spell.web', 'spell.thunderwave']])->assertOk()->json('sheet.spells');
        $this->assertSame(1, $spells['missing']['spellbook']);
    }

    public function test_the_game_master_adds_found_spells_to_a_spellbook(): void
    {
        $id = $this->wizard();
        $this->choose($id, ['spellbook' => self::BOOK])->assertOk();

        // Only the game master, only a Wizard spell the character could cast, not one in the book.
        $this->postJson($this->url($id, '/spellbook'), ['spell' => 'spell.thunderwave'])->assertForbidden();
        Sanctum::actingAs($this->master);
        $this->postJson($this->url($id, '/spellbook'), ['spell' => 'spell.misty-step'])->assertUnprocessable();
        $this->postJson($this->url($id, '/spellbook'), ['spell' => 'spell.shield'])->assertUnprocessable();
        $this->postJson($this->url($id, '/spellbook'), ['spell' => 'spell.thunderwave'])->assertOk()
            ->assertJsonPath('sheet.spells.found', ['spell.thunderwave']);

        // Found spells don't use up the book, and can be prepared.
        $spells = $this->choose($id, ['spellbook' => self::BOOK, 'prepared' => ['spell.thunderwave']])->assertOk()->json('sheet.spells');
        $this->assertSame([...self::BOOK, 'spell.thunderwave'], $spells['spellbook']);
        $this->assertSame(['spell.thunderwave'], $spells['prepared']);

        // Taken out again, it's no longer prepared either.
        Sanctum::actingAs($this->master);
        $spells = $this->deleteJson($this->url($id, '/spellbook/spell.thunderwave'))->assertOk()->json('sheet.spells');
        $this->assertSame([], $spells['found']);
        $this->assertSame([], $spells['prepared']);

        $fighter = $this->fighter();
        Sanctum::actingAs($this->master);
        $this->postJson($this->url($fighter, '/spellbook'), ['spell' => 'spell.thunderwave'])->assertUnprocessable();
    }

    public function test_a_life_cleric_always_has_its_domain_spells_prepared(): void
    {
        $id = $this->cleric();
        $this->choose($id, ['cantrips' => ['spell.guidance', 'spell.light', 'spell.sacred-flame'], 'prepared' => ['spell.bless', 'spell.guiding-bolt', 'spell.healing-word', 'spell.command']])->assertOk();

        $this->levelTo($id, 3, [3 => ['subclass' => 'subclass.life-domain']]);
        Sanctum::actingAs($this->player);
        $spells = $this->getJson($this->url($id))->assertOk()->json('sheet.spells');

        $always = collect($spells['always']);
        $this->assertSame(['spell.aid', 'spell.bless', 'spell.cure-wounds', 'spell.lesser-restoration'], $always->pluck('key')->all());
        $this->assertSame('feature.life-domain-spells', $always->first()['from']);
        // Bless is now always prepared, so it stops counting: one more to choose.
        $this->assertNotContains('spell.bless', $spells['prepared']);
        $this->assertSame(6 - 3, $spells['missing']['prepared']);

        // And it can't be picked as one of the prepared spells.
        $this->choose($id, ['prepared' => ['spell.bless']])->assertUnprocessable()->assertJsonValidationErrors('prepared');
        $this->getJson($this->url($id, '/spells'))->assertOk()->assertJsonPath('limits.max_level', 2);
    }

    public function test_a_fighter_has_no_spells(): void
    {
        $id = $this->fighter();
        Sanctum::actingAs($this->player);

        $this->assertNull($this->getJson($this->url($id))->json('sheet.spells'));
        $this->getJson($this->url($id, '/spells'))->assertOk()->assertJsonPath('limits.caster', false)->assertJsonPath('cantrips', []);
        $this->choose($id, ['cantrips' => ['spell.fire-bolt']])->assertUnprocessable()->assertJsonValidationErrors('cantrips');
    }
}
