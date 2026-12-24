<?php

namespace Tests\Feature;

use App\Content\TranslationProgress;
use App\Models\RuleSystem;
use App\Models\SystemEntry;
use App\Models\SystemEntryTranslation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class SystemContentImportTest extends TestCase
{
    use RefreshDatabase;

    private string $content;

    protected function setUp(): void
    {
        parent::setUp();

        // A writable copy of the sample, so a test can change files without touching the fixture.
        $this->content = sys_get_temp_dir().'/tablegame-content-'.uniqid();
        File::copyDirectory(base_path('tests/Fixtures/content/sample'), $this->content);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->content);

        parent::tearDown();
    }

    private function fantasia(): RuleSystem
    {
        return RuleSystem::where('slug', 'fantasia-5e')->firstOrFail();
    }

    private function import()
    {
        return $this->artisan('system:import', ['slug' => 'fantasia-5e', '--path' => $this->content]);
    }

    private function editJson(string $relativePath, callable $change): void
    {
        $file = "{$this->content}/{$relativePath}";
        $data = json_decode(File::get($file), true);
        File::put($file, json_encode($change($data), JSON_UNESCAPED_UNICODE));
    }

    private function text(string $key, string $locale): ?SystemEntryTranslation
    {
        return SystemEntryTranslation::where('locale', $locale)
            ->whereRelation('entry', 'key', $key)
            ->first();
    }

    public function test_it_imports_entries_and_both_languages(): void
    {
        $this->import()
            ->expectsOutputToContain('Entries: 5 new, 0 changed, 0 unchanged.')
            ->expectsOutputToContain('Text en: 5 written, 0 unchanged.')
            ->expectsOutputToContain('Text pt_BR: 4 written, 0 unchanged.')
            ->assertSuccessful();

        $fighter = $this->fantasia()->entries()->where('key', 'class.fighter')->firstOrFail();
        $this->assertSame(['hit_die' => 'd10'], $fighter->data);
        $this->assertSame(
            ['class.fighter.second-wind', 'class.fighter.action-surge'],
            $fighter->children()->orderBy('sort_order')->pluck('key')->all(),
        );

        $this->assertSame(SystemEntryTranslation::ORIGINAL, $this->text('class.fighter', 'en')->status);
        $this->assertSame('Guerreiro', $this->text('class.fighter', 'pt_BR')->name);
        $this->assertSame(['primary_ability' => 'Força ou Destreza'], $this->text('class.fighter', 'pt_BR')->fields);
        $this->assertSame(SystemEntryTranslation::DRAFT, $this->text('class.fighter', 'pt_BR')->status);
        $this->assertSame(SystemEntryTranslation::REVIEWED, $this->text('condition.blinded', 'pt_BR')->status);
        $this->assertNull($this->text('condition.prone', 'pt_BR'));
    }

    public function test_importing_the_same_files_again_changes_nothing(): void
    {
        $this->import()->assertSuccessful();
        $before = SystemEntryTranslation::orderBy('id')->get(['id', 'updated_at', 'source_hash'])->toArray();

        $this->import()
            ->expectsOutputToContain('Entries: 0 new, 0 changed, 5 unchanged.')
            ->expectsOutputToContain('Text pt_BR: 0 written, 4 unchanged.')
            ->assertSuccessful();

        $this->assertSame($before, SystemEntryTranslation::orderBy('id')->get(['id', 'updated_at', 'source_hash'])->toArray());
    }

    public function test_changing_the_original_makes_its_translation_stale_until_it_is_updated(): void
    {
        $this->import()->assertSuccessful();
        $progress = fn () => collect(TranslationProgress::of($this->fantasia()))->keyBy('kind');

        $this->assertSame(
            ['entries' => 2, 'reviewed' => 1, 'draft' => 0, 'stale' => 0, 'missing' => 1],
            collect($progress()['condition'])->only(['entries', 'reviewed', 'draft', 'stale', 'missing'])->all(),
        );

        $this->editJson('text/en/rules.json', function (array $text) {
            $text['condition.blinded']['body'] = 'A blinded creature cannot see and fails sight checks.';

            return $text;
        });
        $this->import()->assertSuccessful();
        $this->assertSame(1, $progress()['condition']['stale']);

        $this->editJson('text/pt_BR/rules.json', function (array $text) {
            $text['condition.blinded']['body'] = 'Uma criatura cega não consegue ver e falha em testes de visão.';

            return $text;
        });
        $this->import()->assertSuccessful();
        $this->assertSame(0, $progress()['condition']['stale']);
        $this->assertSame(1, $progress()['condition']['reviewed']);
    }

    public function test_entries_removed_from_the_files_are_kept_and_reported(): void
    {
        $this->import()->assertSuccessful();

        $this->editJson('entries/rules.json', fn (array $entries) => array_values(
            array_filter($entries, fn (array $entry) => $entry['key'] !== 'condition.prone'),
        ));
        $this->editJson('text/en/rules.json', function (array $text) {
            unset($text['condition.prone']);

            return $text;
        });

        $this->import()
            ->expectsOutputToContain('1 entries are in the database but not in the files. They were kept.')
            ->assertSuccessful();
        $this->assertTrue(SystemEntry::where('key', 'condition.prone')->exists());
    }

    public function test_bad_files_are_rejected_and_nothing_is_written(): void
    {
        $this->editJson('entries/rules.json', function (array $entries) {
            $entries[] = ['key' => 'Bad Key', 'kind' => 'rule'];
            $entries[] = ['key' => 'condition.prone', 'kind' => 'condition'];
            $entries[] = ['key' => 'rule.orphan', 'kind' => 'rule', 'parent' => 'rule.missing'];
            $entries[] = ['key' => 'rule.loop-a', 'kind' => 'rule', 'parent' => 'rule.loop-b'];
            $entries[] = ['key' => 'rule.loop-b', 'kind' => 'rule', 'parent' => 'rule.loop-a', 'colour' => 'red'];

            return $entries;
        });
        $this->editJson('text/pt_BR/rules.json', function (array $text) {
            $text['spell.unknown'] = ['name' => 'Desconhecida'];
            $text['condition.prone'] = ['name' => 'Caído', 'status' => 'finished'];

            return $text;
        });

        $this->import()
            ->expectsOutputToContain('Nothing was imported.')
            ->expectsOutputToContain('"key" must be lowercase letters')
            ->expectsOutputToContain('"condition.prone": the key is used twice.')
            ->expectsOutputToContain('its parent "rule.missing" is not an entry.')
            ->expectsOutputToContain('its parents loop back to it.')
            ->expectsOutputToContain('unknown field "colour"')
            ->expectsOutputToContain('"spell.unknown": no entry has this key.')
            ->expectsOutputToContain('"status" must be "draft" or "reviewed".')
            ->expectsOutputToContain('has no en text')
            ->assertFailed();

        $this->assertSame(0, SystemEntry::count());
        $this->assertSame(0, SystemEntryTranslation::count());
    }

    /** The deploy imports these files; a broken file would fail the deploy, so catch it here. */
    public function test_the_shipped_fantasia_5e_content_imports_cleanly(): void
    {
        $this->artisan('system:import', ['slug' => 'fantasia-5e'])
            ->expectsOutputToContain('Imported Fantasia 5E')
            ->assertSuccessful();

        $fireball = $this->fantasia()->entries()->where('key', 'spell.fireball')->firstOrFail();
        $this->assertSame(3, $fireball->data['level']);
        $this->assertSame('Bola de Fogo', $this->text('spell.fireball', 'pt_BR')->name);
        $this->assertSame('Fireball', $this->text('spell.fireball', 'en')->name);
        $this->assertSame(
            'subclass.life-domain',
            SystemEntry::where('key', 'feature.life-domain-spells')->firstOrFail()->parent->key,
        );

        // Backgrounds, feats and equipment point at other entries by key.
        $acolyte = SystemEntry::where('key', 'background.acolyte')->firstOrFail();
        $this->assertSame('feat.magic-initiate', $acolyte->data['feat']['key']);
        $this->assertSame('Acólito', $this->text('background.acolyte', 'pt_BR')->name);
        $longsword = SystemEntry::where('key', 'equipment.longsword')->firstOrFail();
        $this->assertSame('weapon-mastery.sap', $longsword->data['mastery']['key']);
        $this->assertSame('Espada Longa', $this->text('equipment.longsword', 'pt_BR')->name);
        // The converter's fix of the source: Hide Armor is Medium Armor in SRD 5.2.1.
        $hide = SystemEntry::where('key', 'equipment.hide-armor')->firstOrFail();
        $this->assertSame(['armor', 'medium-armor'], array_column($hide->data['equipment_categories'], 'index'));
    }

    public function test_only_predefined_systems_are_imported(): void
    {
        RuleSystem::create(['slug' => 'homebrew', 'name' => 'Homebrew']);

        $this->artisan('system:import', ['slug' => 'homebrew', '--path' => $this->content])
            ->expectsOutputToContain('No predefined rule system has the slug homebrew.')
            ->assertFailed();
    }
}
