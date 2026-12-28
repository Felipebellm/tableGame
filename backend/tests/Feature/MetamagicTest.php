<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** A Sorcerer's Metamagic options: two at level 2, two more at 10 and at 17. */
class MetamagicTest extends TestCase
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

    private function sorcerer(array $input = []): int
    {
        Sanctum::actingAs($this->player);

        return $this->postJson("/api/tables/{$this->table->id}/characters", $input + [
            'name' => 'Seraphine', 'class' => 'class.sorcerer', 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 12, 'wis' => 10, 'cha' => 15],
            'background_bonus' => ['con' => 2, 'dex' => 1], 'skills' => ['skill.arcana', 'skill.deception'],
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
    }

    /** Levels $from to $to, by fixed hit points. */
    private function levelUp(int $id, int $from, int $to): void
    {
        for ($next = $from; $next <= $to; $next++) {
            Sanctum::actingAs($this->master);
            $this->postJson($this->url($id, '/grant'))->assertOk();
            Sanctum::actingAs($this->player);
            $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed'] + match ($next) {
                3 => ['subclass' => 'subclass.draconic-sorcery'],
                4 => ['feat' => 'feat.ability-score-improvement', 'increase' => ['cha' => 2]],
                8, 12, 16 => ['feat' => 'feat.ability-score-improvement', 'increase' => ['con' => 1, 'wis' => 1]],
                default => [],
            })->assertOk();
        }
    }

    private function url(int $id, string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters/{$id}{$path}";
    }

    private function choose(int $id, array $options)
    {
        return $this->putJson($this->url($id, '/choices'), ['metamagic' => array_map(fn ($one) => "metamagic.{$one}", $options)]);
    }

    private function open(int $id): ?array
    {
        return $this->getJson($this->url($id, '/choices'))->assertOk()->json('metamagic');
    }

    private function refused($response): void
    {
        $response->assertUnprocessable()->assertJsonValidationErrors('metamagic');
    }

    public function test_the_content_has_every_option_in_both_languages(): void
    {
        $entries = $this->table->system->entries()->where('kind', 'metamagic')->with(['translations', 'parent'])->get();
        $this->assertCount(10, $entries);
        $this->assertSame(['metamagic.heightened-spell', 'metamagic.quickened-spell'],
            $entries->filter(fn ($entry) => $entry->data['cost'] === 2)->pluck('key')->sort()->values()->all());
        foreach ($entries as $entry) {
            $this->assertSame('feature.sorcerer-metamagic', $entry->parent->key);
            foreach (['en', 'pt_BR'] as $locale) {
                $text = $entry->textFor($locale, 'en');
                $this->assertSame($locale, $text->locale, $entry->key);
                $this->assertNotEmpty($text->summary, $entry->key);
                $this->assertNotEmpty($text->body, $entry->key);
            }
        }
    }

    public function test_a_sorcerer_takes_two_options_at_level_two(): void
    {
        $id = $this->sorcerer();
        $this->assertNull($this->open($id));
        $this->refused($this->choose($id, ['subtle-spell']));
        $this->assertSame(0, $this->getJson($this->url($id))->json('sheet.choices.missing.metamagic'));

        $this->levelUp($id, 2, 2);
        $options = $this->open($id);
        $this->assertSame(['feature.sorcerer-metamagic', 2], [$options['from'], $options['count']]);
        $this->assertCount(10, $options['options']);
        $this->assertSame(['key' => 'metamagic.careful-spell', 'cost' => 1], array_diff_key($options['options'][0], ['summary' => true]));
        $this->assertNotEmpty($options['options'][0]['summary']);

        $sheet = $this->getJson($this->url($id))->json('sheet');
        $this->assertSame(2, $sheet['choices']['missing']['metamagic']);
        $this->assertFalse($sheet['choices']['complete']);

        $this->refused($this->choose($id, ['careful-spell', 'subtle-spell', 'twinned-spell']));
        $this->refused($this->choose($id, ['nothing']));
        // Fewer than allowed can be saved, and the same one twice doesn't count twice.
        $this->assertSame(1, $this->choose($id, ['subtle-spell', 'subtle-spell'])->assertOk()->json('sheet.choices.missing.metamagic'));

        $sheet = $this->choose($id, ['quickened-spell', 'subtle-spell'])->assertOk()->json('sheet');
        $this->assertSame(0, $sheet['choices']['missing']['metamagic']);
        $this->assertEqualsCanonicalizing([
            ['key' => 'metamagic.quickened-spell', 'cost' => 2],
            ['key' => 'metamagic.subtle-spell', 'cost' => 1],
        ], $sheet['choices']['metamagic']);
        $this->assertContains(['key' => 'metamagic.subtle-spell', 'from' => 'metamagic', 'level' => 1], $sheet['features']);
        $this->assertSame('Subtle Spell', $sheet['names']['metamagic.subtle-spell']['name']);
        $this->assertSame('Metamagic', $sheet['names'][$sheet['choices']['from']['metamagic']]['name']);
        // The page opens with what was saved.
        $this->assertEqualsCanonicalizing(['metamagic.quickened-spell', 'metamagic.subtle-spell'],
            $this->getJson($this->url($id, '/choices'))->json('chosen.metamagic'));
    }

    public function test_levels_ten_and_seventeen_add_two_more_each(): void
    {
        $id = $this->sorcerer();
        $this->levelUp($id, 2, 9);
        $this->choose($id, ['quickened-spell', 'subtle-spell'])->assertOk();
        $this->assertSame(2, $this->open($id)['count']);

        $this->levelUp($id, 10, 10);
        $this->assertSame(4, $this->open($id)['count']);
        // What was chosen before the level stays.
        $sheet = $this->getJson($this->url($id))->json('sheet');
        $this->assertSame(2, $sheet['choices']['missing']['metamagic']);
        $this->assertCount(2, $sheet['choices']['metamagic']);

        $this->levelUp($id, 11, 17);
        $this->assertSame(6, $this->open($id)['count']);
        $this->choose($id, ['careful-spell', 'distant-spell', 'empowered-spell', 'extended-spell', 'heightened-spell', 'quickened-spell'])
            ->assertOk()->assertJsonPath('sheet.choices.missing.metamagic', 0);
    }

    public function test_only_a_sorcerer_has_metamagic(): void
    {
        $id = $this->sorcerer(['class' => 'class.wizard', 'skills' => ['skill.arcana', 'skill.history']]);
        $this->levelUp($id, 2, 2);
        $this->assertNull($this->open($id));
        $this->refused($this->choose($id, ['subtle-spell']));
    }
}
