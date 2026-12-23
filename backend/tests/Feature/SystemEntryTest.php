<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\SystemEntry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Reading a system's content in the reader's language, with the original as the fallback. */
class SystemEntryTest extends TestCase
{
    use RefreshDatabase;

    private RuleSystem $fantasia;

    protected function setUp(): void
    {
        parent::setUp();

        $this->fantasia = RuleSystem::where('slug', 'fantasia-5e')->firstOrFail();
        $this->artisan('system:import', [
            'slug' => 'fantasia-5e',
            '--path' => base_path('tests/Fixtures/content/sample'),
        ])->assertSuccessful();
    }

    private function url(string $path = '', ?RuleSystem $system = null): string
    {
        return '/api/systems/'.($system ?? $this->fantasia)->id.'/entries'.$path;
    }

    public function test_guests_cannot_read_content(): void
    {
        $this->getJson($this->url())->assertUnauthorized();
    }

    public function test_portuguese_readers_get_the_translation(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url('/condition.blinded'), ['Accept-Language' => 'pt-BR'])
            ->assertOk()
            ->assertJsonPath('name', 'Cego')
            ->assertJsonPath('summary', 'Não consegue ver.')
            ->assertJsonPath('body', 'Uma criatura cega **não consegue ver**.')
            ->assertJsonPath('locale', 'pt_BR');
    }

    public function test_english_readers_get_the_original(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url('/condition.blinded'), ['Accept-Language' => 'en'])
            ->assertOk()
            ->assertJsonPath('name', 'Blinded')
            ->assertJsonPath('locale', 'en');
    }

    public function test_untranslated_entries_fall_back_to_the_original_and_say_so(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url('/condition.prone'), ['Accept-Language' => 'pt-BR'])
            ->assertOk()
            ->assertJsonPath('name', 'Prone')
            ->assertJsonPath('locale', 'en');
    }

    public function test_the_list_shows_top_level_entries_of_a_kind_sorted_by_name_in_the_readers_language(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url('?kind=condition'), ['Accept-Language' => 'en'])
            ->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.name', 'Blinded')
            ->assertJsonPath('1.name', 'Prone')
            ->assertJsonMissingPath('0.body');

        // "Cego" (translated) before "Prone" (not yet translated, shown in English).
        $this->getJson($this->url('?kind=condition'), ['Accept-Language' => 'pt-BR'])
            ->assertJsonPath('0.name', 'Cego')
            ->assertJsonPath('1.name', 'Prone');

        // Without a kind: every top-level entry, never the features nested in a class.
        $this->getJson($this->url())->assertJsonCount(3);
    }

    public function test_the_list_takes_several_kinds_and_carries_the_translated_labels(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url('?kind=condition,class'), ['Accept-Language' => 'pt-BR'])
            ->assertOk()
            ->assertJsonCount(3)
            ->assertJsonPath('1.name', 'Guerreiro')
            ->assertJsonPath('1.fields.primary_ability', 'Força ou Destreza');

        // Brief: names only, for looking up what an entry's data points to.
        $this->getJson($this->url('?kind=condition,class&brief=1'), ['Accept-Language' => 'pt-BR'])
            ->assertJsonPath('1', ['key' => 'class.fighter', 'kind' => 'class', 'name' => 'Guerreiro', 'locale' => 'pt_BR']);
    }

    public function test_numeric_keys_in_the_data_survive(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $spell = $this->fantasia->entries()->create([
            'kind' => 'spell',
            'key' => 'spell.fireball',
            'data' => ['level' => 3, 'damage' => ['damage_at_slot_level' => ['3' => '8d6', '4' => '9d6']]],
        ]);
        $spell->translations()->create(['locale' => 'en', 'name' => 'Fireball', 'status' => 'original']);

        $this->getJson($this->url('/spell.fireball'))
            ->assertJsonPath('data.damage.damage_at_slot_level.3', '8d6')
            ->assertJsonPath('data.damage.damage_at_slot_level.4', '9d6');
        $this->getJson($this->url('?kind=spell'))
            ->assertJsonPath('0.data.damage.damage_at_slot_level.3', '8d6');
    }

    public function test_an_entry_says_whether_its_translation_was_reviewed(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url('/condition.blinded'), ['Accept-Language' => 'pt-BR'])
            ->assertJsonPath('status', 'reviewed');
        $this->getJson($this->url('/class.fighter'), ['Accept-Language' => 'pt-BR'])
            ->assertJsonPath('status', 'draft');
        $this->getJson($this->url('/class.fighter'), ['Accept-Language' => 'en'])
            ->assertJsonPath('status', 'original');
    }

    public function test_an_entry_shows_its_fields_parent_and_children(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url('/class.fighter'), ['Accept-Language' => 'pt-BR'])
            ->assertOk()
            ->assertJsonPath('data.hit_die', 'd10')
            ->assertJsonPath('fields.primary_ability', 'Força ou Destreza')
            ->assertJsonPath('parent', null)
            ->assertJsonPath('children.0.key', 'class.fighter.second-wind')
            ->assertJsonPath('children.0.name', 'Retomar o Fôlego')
            ->assertJsonPath('children.1.name', 'Surto de Ação');

        $this->getJson($this->url('/class.fighter.second-wind'), ['Accept-Language' => 'pt-BR'])
            ->assertJsonPath('parent.key', 'class.fighter')
            ->assertJsonPath('parent.name', 'Guerreiro')
            ->assertJsonPath('children', []);

        $this->getJson($this->url('?parent=class.fighter'), ['Accept-Language' => 'en'])
            ->assertJsonCount(2)
            ->assertJsonPath('0.name', 'Second Wind');
    }

    public function test_unknown_keys_and_entries_of_another_system_are_not_found(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $own = RuleSystem::create(['name' => 'Homebrew', 'owner_id' => $user->id]);

        $this->getJson($this->url('/spell.nothing'))->assertNotFound();
        $this->getJson($this->url('/condition.blinded', $own))->assertNotFound();
        $this->getJson($this->url('?parent=class.nothing'))->assertNotFound();
    }

    public function test_a_custom_system_is_readable_by_its_owner_and_its_tables_only(): void
    {
        $owner = User::factory()->create();
        $player = User::factory()->create();
        $stranger = User::factory()->create();

        $homebrew = RuleSystem::create(['name' => 'Homebrew', 'owner_id' => $owner->id, 'source_locale' => 'pt_BR']);
        $entry = $homebrew->entries()->create(['kind' => 'rule', 'key' => 'rule.luck']);
        $entry->translations()->create(['locale' => 'pt_BR', 'name' => 'Sorte', 'status' => 'original']);

        GameTable::createWithMaster($owner, $homebrew, ['name' => 'Mesa'])->addPlayer($player);

        foreach ([$owner, $player] as $reader) {
            Sanctum::actingAs($reader);
            // Written in Portuguese: English readers get the Portuguese original.
            $this->getJson($this->url('/rule.luck', $homebrew), ['Accept-Language' => 'en'])
                ->assertOk()
                ->assertJsonPath('name', 'Sorte')
                ->assertJsonPath('locale', 'pt_BR');
        }

        Sanctum::actingAs($stranger);
        $this->getJson($this->url('', $homebrew))->assertNotFound();
        $this->getJson($this->url('/rule.luck', $homebrew))->assertNotFound();
        $this->assertSame(1, SystemEntry::where('rule_system_id', $homebrew->id)->count());
    }
}
