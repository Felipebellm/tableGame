<?php

namespace Tests\Feature;

use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** The API answers in the language the interface sends in Accept-Language. */
class LocaleTest extends TestCase
{
    use RefreshDatabase;

    private function createTableWithoutName(?string $language)
    {
        Sanctum::actingAs(User::factory()->create());
        $headers = $language === null ? [] : ['Accept-Language' => $language];

        return $this->postJson('/api/tables', ['rule_system_id' => 1], $headers)->assertUnprocessable();
    }

    public function test_english_is_the_default(): void
    {
        $this->createTableWithoutName(null)->assertJsonPath('errors.name.0', 'Give the table a name.');
    }

    public function test_portuguese_of_any_region_gets_brazilian_portuguese(): void
    {
        foreach (['pt-BR', 'pt-PT', 'pt', 'pt-BR,pt;q=0.9,en;q=0.8'] as $language) {
            $this->createTableWithoutName($language)->assertJsonPath('errors.name.0', 'Dê um nome à mesa.');
        }
    }

    public function test_other_languages_get_english(): void
    {
        $this->createTableWithoutName('fr-FR,fr;q=0.9')->assertJsonPath('errors.name.0', 'Give the table a name.');
    }

    public function test_framework_validation_messages_are_translated_too(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/invitations', ['email' => 'not-an-email'], ['Accept-Language' => 'pt-BR'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Informe um e-mail válido.');
    }

    public function test_policy_and_abort_messages_are_translated(): void
    {
        $master = User::factory()->create();
        $player = User::factory()->create();
        $table = GameTable::createWithMaster($master, RuleSystem::firstOrFail(), ['name' => 'Keep']);
        $table->addPlayer($player);

        Sanctum::actingAs($player);
        $this->patchJson("/api/tables/{$table->id}", ['name' => 'Mine'], ['Accept-Language' => 'pt-BR'])
            ->assertForbidden()
            ->assertJsonPath('message', 'Só o mestre da mesa pode fazer isso.');

        Sanctum::actingAs($master);
        $this->deleteJson("/api/tables/{$table->id}/members/{$master->id}", [], ['Accept-Language' => 'pt-BR'])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'O mestre não pode sair da mesa. Se quiser, exclua a mesa.');
    }

    public function test_the_predefined_system_description_is_translated_but_the_attribution_is_not(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $english = RuleSystem::firstOrFail();

        $this->getJson('/api/systems', ['Accept-Language' => 'pt-BR'])
            ->assertOk()
            ->assertJsonPath('0.description', 'Regras de fantasia compatíveis com a quinta edição, feitas a partir do System Reference Document 5.2.1.')
            ->assertJsonPath('0.attribution', $english->attribution);
    }
}
