<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** A Warlock's Eldritch Invocations: prerequisites, the ones asking for a cantrip or feat, and their spells. */
class InvocationsTest extends TestCase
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

    /** A soldier (Athletics, Intimidation, Savage Attacker), at $level by fixed hit points. */
    private function warlock(int $level = 1, array $input = []): int
    {
        Sanctum::actingAs($this->player);
        $id = $this->postJson("/api/tables/{$this->table->id}/characters", $input + [
            'name' => 'Morrigan', 'class' => 'class.warlock', 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 12, 'wis' => 10, 'cha' => 15],
            'background_bonus' => ['con' => 2, 'dex' => 1], 'skills' => ['skill.arcana', 'skill.deception'],
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
        for ($next = 2; $next <= $level; $next++) {
            Sanctum::actingAs($this->master);
            $this->postJson($this->url($id, '/grant'))->assertOk();
            Sanctum::actingAs($this->player);
            $this->postJson($this->url($id, '/level-up'), ['hit_points' => 'fixed'] + match ($next) {
                3 => ['subclass' => 'subclass.fiend-patron'],
                4 => ['feat' => 'feat.ability-score-improvement', 'increase' => ['cha' => 2]],
                default => [],
            })->assertOk();
        }

        return $id;
    }

    private function url(int $id, string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters/{$id}{$path}";
    }

    /** @param  array<int, string|array>  $invocations  keys, or [key, target, skills] */
    private function choose(int $id, array $invocations, array $more = [])
    {
        return $this->putJson($this->url($id, '/choices'), $more + ['invocations' => array_map(function ($one) {
            [$key, $target, $skills] = [...(array) $one, null, null];

            return ['key' => "invocation.{$key}"] + array_filter(['target' => $target, 'skills' => $skills]);
        }, $invocations)]);
    }

    private function spells(int $id, array $cantrips, array $more = [])
    {
        return $this->putJson($this->url($id, '/spells'), $more + ['cantrips' => $cantrips, 'prepared' => []]);
    }

    private function open(int $id): ?array
    {
        return $this->getJson($this->url($id, '/choices'))->assertOk()->json('invocations');
    }

    private function refused($response): void
    {
        $response->assertUnprocessable()->assertJsonValidationErrors('invocations');
    }

    public function test_the_content_has_every_invocation_in_both_languages(): void
    {
        $system = $this->table->system;
        $entries = $system->entries()->where('kind', 'invocation')->with('translations')->get();
        $this->assertCount(28, $entries);
        foreach ($entries as $entry) {
            foreach (['en', 'pt_BR'] as $locale) {
                $text = $entry->textFor($locale, 'en');
                $this->assertSame($locale, $text->locale, $entry->key);
                $this->assertNotEmpty($text->summary, $entry->key);
                $this->assertNotEmpty($text->body, $entry->key);
            }
            // What the data points at exists.
            foreach (array_filter([$entry->data['requires'] ?? null, ...array_column($entry->data['spells'] ?? [], 'key')]) as $key) {
                $this->assertTrue($system->entries()->where('key', $key)->exists(), $key);
            }
        }
    }

    public function test_a_level_one_warlock_takes_one_invocation(): void
    {
        $id = $this->warlock();
        $options = $this->open($id);
        $this->assertSame(1, $options['count']);
        $this->assertSame([
            'invocation.armor-of-shadows', 'invocation.eldritch-mind', 'invocation.pact-of-the-blade', 'invocation.pact-of-the-chain', 'invocation.pact-of-the-tome',
        ], array_column($options['options'], 'key'));
        $this->assertCount(23, $options['later']);
        $this->assertSame(1, $this->getJson($this->url($id))->json('sheet.choices.missing.invocations'));

        $this->refused($this->choose($id, ['armor-of-shadows', 'eldritch-mind']));
        $this->refused($this->choose($id, ['devils-sight']));
        $this->refused($this->choose($id, ['nothing']));

        $sheet = $this->choose($id, ['armor-of-shadows'])->assertOk()->json('sheet');
        $this->assertSame(0, $sheet['choices']['missing']['invocations']);
        $this->assertSame([['key' => 'spell.mage-armor', 'uses' => 'at-will', 'from' => 'invocation.armor-of-shadows']], $sheet['spells']['invocations']);
        $this->assertContains(['key' => 'invocation.armor-of-shadows', 'from' => 'invocation', 'level' => 1], $sheet['features']);
        $this->assertSame('Armor of Shadows', $sheet['names']['invocation.armor-of-shadows']['name']);
    }

    public function test_only_a_warlock_has_invocations(): void
    {
        $id = $this->warlock(1, ['class' => 'class.wizard', 'skills' => ['skill.arcana', 'skill.history']]);
        $this->assertNull($this->open($id));
        $this->refused($this->choose($id, ['armor-of-shadows']));
        $this->assertSame(0, $this->getJson($this->url($id))->json('sheet.choices.missing.invocations'));
    }

    public function test_invocations_that_improve_a_cantrip_need_one_that_fits(): void
    {
        $id = $this->warlock(2);
        // No cantrip known yet, so the prerequisite isn't met.
        $this->refused($this->choose($id, ['agonizing-blast']));

        $this->spells($id, ['spell.eldritch-blast', 'spell.chill-touch'])->assertOk();
        $this->assertSame([
            ['key' => 'spell.chill-touch', 'targets' => ['cantrip-damage', 'cantrip-attack'], 'tome' => false],
            ['key' => 'spell.eldritch-blast', 'targets' => ['cantrip-damage', 'cantrip-attack', 'cantrip-range'], 'tome' => false],
        ], collect($this->open($id)['cantrips'])->map(fn ($one) => ['key' => $one['key'], 'targets' => $one['targets'], 'tome' => $one['tome']])->all());

        // Chill Touch has a range of touch.
        $this->refused($this->choose($id, [['eldritch-spear', 'spell.chill-touch']]));
        // Not known, and not a cantrip at all.
        $this->refused($this->choose($id, [['agonizing-blast', 'spell.poison-spray']]));
        // The same invocation again needs a different cantrip.
        $this->refused($this->choose($id, [['agonizing-blast', 'spell.eldritch-blast'], ['agonizing-blast', 'spell.eldritch-blast']]));
        $this->refused($this->choose($id, ['devils-sight', 'devils-sight']));

        $sheet = $this->choose($id, [['agonizing-blast', 'spell.eldritch-blast'], ['agonizing-blast', 'spell.chill-touch'], ['repelling-blast', 'spell.eldritch-blast']])
            ->assertOk()->json('sheet');
        $this->assertSame(0, $sheet['choices']['missing']['invocations']);
        $this->assertSame([], $sheet['choices']['missing']['invocation_targets']);
        $this->assertCount(1, array_filter($sheet['features'], fn ($feature) => $feature['key'] === 'invocation.agonizing-blast'));

        // Saved without a cantrip, or with one swapped away since: the sheet asks for it.
        $sheet = $this->choose($id, ['agonizing-blast', ['repelling-blast', 'spell.eldritch-blast']])->assertOk()->json('sheet');
        $this->assertSame(['invocation.agonizing-blast'], $sheet['choices']['missing']['invocation_targets']);
        $sheet = $this->spells($id, ['spell.chill-touch'])->assertOk()->json('sheet');
        $this->assertSame(['invocation.agonizing-blast', 'invocation.repelling-blast'], $sheet['choices']['missing']['invocation_targets']);
        $this->assertFalse($sheet['choices']['complete']);
    }

    public function test_an_invocation_that_needs_another_comes_with_it(): void
    {
        $id = $this->warlock(5);
        $this->assertSame(5, $this->open($id)['count']);
        $this->refused($this->choose($id, ['thirsting-blade', 'eldritch-smite']));
        $this->refused($this->choose($id, ['pact-of-the-blade', 'thirsting-blade', 'devouring-blade']));
        $this->choose($id, ['pact-of-the-blade', 'thirsting-blade', 'eldritch-smite', 'pact-of-the-tome', 'gift-of-the-depths'])->assertOk()
            ->assertJsonPath('sheet.choices.missing.invocations', 0)
            ->assertJsonPath('sheet.spells.invocations.0', ['key' => 'spell.water-breathing', 'uses' => 'once', 'from' => 'invocation.gift-of-the-depths']);
    }

    public function test_a_book_of_shadows_holds_cantrips_and_rituals_of_any_class(): void
    {
        $id = $this->warlock(2);
        $this->getJson($this->url($id, '/spells'))->assertJsonPath('tome', null);
        $this->spells($id, ['spell.mage-hand', 'spell.minor-illusion'])->assertOk();
        $sheet = $this->choose($id, ['pact-of-the-tome'])->assertOk()->json('sheet');
        $this->assertTrue($sheet['spells']['missing']['tome']);

        $options = $this->getJson($this->url($id, '/spells'))->assertOk()->json();
        $this->assertSame(['cantrips' => 3, 'rituals' => 2], $options['tome']['limits']);
        $this->assertContains('spell.fire-bolt', $options['tome']['cantrips']);
        $this->assertContains('spell.alarm', $options['tome']['rituals']);
        $this->assertNotContains('spell.magic-missile', $options['tome']['rituals']);
        $this->assertTrue($options['spell_info']['spell.alarm']['ritual']);

        $class = ['spell.mage-hand', 'spell.minor-illusion'];
        $wrong = [
            'tome.cantrips' => [
                ['cantrips' => ['spell.fire-bolt', 'spell.guidance', 'spell.light', 'spell.mending']],
                // Known from the class already.
                ['cantrips' => ['spell.mage-hand']],
            ],
            'tome.rituals' => [
                ['rituals' => ['spell.magic-missile']],
                ['rituals' => ['spell.detect-magic']],
            ],
        ];
        foreach ($wrong as $field => $cases) {
            foreach ($cases as $tome) {
                $this->spells($id, $class, ['prepared' => ['spell.detect-magic'], 'tome' => $tome])->assertUnprocessable()->assertJsonValidationErrors($field);
            }
        }

        $book = ['cantrips' => ['spell.fire-bolt', 'spell.guidance', 'spell.light'], 'rituals' => ['spell.alarm', 'spell.identify']];
        $sheet = $this->spells($id, $class, ['tome' => $book])->assertOk()->json('sheet');
        $this->assertFalse($sheet['spells']['missing']['tome']);
        $this->assertSame($book['rituals'], $sheet['spells']['tome']['rituals']);
        $this->assertSame(0, $sheet['spells']['levels']['spell.fire-bolt']);

        // Its cantrips work as Warlock ones, so an invocation can improve one, while the book is there.
        $this->choose($id, ['pact-of-the-tome', ['agonizing-blast', 'spell.fire-bolt']])->assertOk()->assertJsonPath('sheet.choices.missing.invocation_targets', []);
        $this->refused($this->choose($id, [['agonizing-blast', 'spell.fire-bolt']]));
        // Without the pact the book is gone from the sheet.
        $this->choose($id, ['devils-sight'])->assertOk()->assertJsonPath('sheet.spells.tome', null)->assertJsonPath('sheet.spells.missing.tome', false);
    }

    public function test_lessons_of_the_first_ones_gives_an_origin_feat(): void
    {
        $id = $this->warlock(2, ['species' => 'species.human', 'size' => 'Medium']);
        $lessons = 'lessons-of-the-first-ones';
        // The background gives Savage Attacker already.
        $this->assertSame(['feat.alert', 'feat.magic-initiate', 'feat.skilled'], array_column($this->open($id)['feats'], 'key'));
        $this->refused($this->choose($id, [[$lessons, 'feat.savage-attacker']]));
        // Alert can't be taken twice, from Versatile and from here.
        $this->refused($this->choose($id, [[$lessons, 'feat.alert']], ['species_feat' => ['key' => 'feat.alert']]));
        // Nor one skill from Skillful and from Skilled.
        $this->refused($this->choose($id, [[$lessons, 'feat.skilled', ['skill.stealth']]], ['species_skill' => 'skill.stealth']));

        $before = $this->getJson($this->url($id))->json('sheet.initiative');
        $sheet = $this->choose($id, [[$lessons, 'feat.alert'], [$lessons, 'feat.skilled', ['skill.stealth', 'skill.nature', 'skill.insight']]], ['species_skill' => 'skill.survival'])
            ->assertOk()->json('sheet');
        $this->assertSame($before + 2, $sheet['initiative']);
        $this->assertTrue(collect($sheet['skills'])->firstWhere('key', 'skill.stealth')['proficient']);
        $this->assertSame([], $sheet['choices']['missing']['invocation_targets']);
        $this->assertContains(['key' => 'feat.alert', 'from' => 'invocation', 'level' => 1], $sheet['features']);
        // What it taught stays on offer when choosing again.
        $this->assertContains('feat.alert', array_column($this->open($id)['feats'], 'key'));

        // Magic Initiate from here gets its own spells.
        $this->choose($id, [[$lessons, 'feat.magic-initiate']])->assertOk()->assertJsonPath('sheet.spells.missing.initiate', true);
        $this->getJson($this->url($id, '/spells'))->assertJsonPath('initiate', [['source' => 'invocation', 'list' => null]]);
        $initiate = ['invocation' => ['list' => 'druid', 'ability' => 'cha', 'cantrips' => ['spell.guidance', 'spell.shillelagh'], 'spell' => 'spell.entangle']];
        $this->spells($id, [], ['initiate' => $initiate])->assertOk()->assertJsonPath('sheet.spells.missing.initiate', false);
    }

    public function test_the_game_master_reads_but_does_not_choose(): void
    {
        $id = $this->warlock();
        Sanctum::actingAs($this->master);
        $this->choose($id, ['armor-of-shadows'])->assertForbidden();
        $this->getJson($this->url($id))->assertOk()->assertJsonPath('sheet.choices.missing.invocations', 1);
    }
}
