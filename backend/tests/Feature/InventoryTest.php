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

/** The inventory: items, coins, what is equipped, and the Armor Class, attacks and weight that follow. */
class InventoryTest extends TestCase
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

    /** A soldier: Str 17 (+3), Dex 13 (+1), Con 15 (+2) unless $input says otherwise. $build goes over what was made. */
    private function character(string $class = 'fighter', array $input = [], array $build = []): int
    {
        $skills = [
            'fighter' => ['skill.history', 'skill.perception'], 'monk' => ['skill.acrobatics', 'skill.stealth'],
            'paladin' => ['skill.insight', 'skill.religion'], 'wizard' => ['skill.arcana', 'skill.history'],
        ];
        Sanctum::actingAs($this->player);
        $id = $this->postJson($this->url(), $input + [
            'name' => 'Morrigan', 'class' => "class.{$class}", 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 15, 'dex' => 13, 'con' => 14, 'int' => 8, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['str' => 2, 'con' => 1], 'skills' => $skills[$class],
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
        if ($build !== []) {
            $character = Character::findOrFail($id);
            $character->update(['build' => $build + $character->build]);
        }

        return $id;
    }

    private function url(int|string $id = '', string $path = ''): string
    {
        return "/api/tables/{$this->table->id}/characters".($id === '' ? '' : "/{$id}").$path;
    }

    private function act(int $id, string $action, array $input = [])
    {
        return $this->postJson($this->url($id, '/inventory'), ['action' => $action] + $input);
    }

    /** Do it and return the sheet. */
    private function done(int $id, string $action, array $input = []): array
    {
        return $this->act($id, $action, $input)->assertOk()->json('sheet');
    }

    private function refused(int $id, string $action, array $input, string $field): void
    {
        $this->act($id, $action, $input)->assertUnprocessable()->assertJsonValidationErrors($field);
    }

    private function sheet(int $id): array
    {
        return $this->getJson($this->url($id))->assertOk()->json('sheet');
    }

    private function item(array $sheet, string $key): ?array
    {
        return collect($sheet['inventory']['items'])->firstWhere('key', "equipment.{$key}");
    }

    private function attack(array $sheet, ?string $key): ?array
    {
        return collect($sheet['attacks'])->firstWhere('key', $key === null ? null : "equipment.{$key}");
    }

    public function test_it_starts_as_the_starting_gear_with_weapons_and_armor_equipped(): void
    {
        $id = $this->character('paladin');
        $sheet = $this->sheet($id);

        $this->assertNull(Character::findOrFail($id)->inventory);
        // 9 GP from the class and 14 from the background.
        $this->assertSame(['pp' => 0, 'gp' => 23, 'ep' => 0, 'sp' => 0, 'cp' => 0], $sheet['inventory']['coins']);
        $this->assertSame([6, true, 'weapon'], [$this->item($sheet, 'javelin')['count'], $this->item($sheet, 'javelin')['equipped'], $this->item($sheet, 'javelin')['slot']]);
        $this->assertTrue($this->item($sheet, 'chain-mail')['equipped']);
        $this->assertTrue($this->item($sheet, 'shield')['equipped']);
        $this->assertSame([false, null, true], [$this->item($sheet, 'priests-pack')['equipped'], $this->item($sheet, 'priests-pack')['slot'], $this->item($sheet, 'priests-pack')['pack']]);
        $this->assertSame(18, $sheet['armor_class']['value']);
        $this->assertSame('Longsword', $sheet['names']['equipment.longsword']['name']);
        // Twenty arrows weigh one pound; fifty coins too.
        $this->assertEquals(1, $this->item($sheet, 'arrows')['weight']);
        $this->assertSame(17 * 15, $sheet['inventory']['weight']['limit']);
        $weights = array_sum(array_column($sheet['inventory']['items'], 'weight'));
        $this->assertEqualsWithDelta($weights + 23 / 50, $sheet['inventory']['weight']['total'], 0.01);
        // A Holy Symbol and a Gaming Set are still to choose.
        $this->assertSame([1, 1], array_column($sheet['inventory']['choices'], 'count'));
    }

    public function test_open_choices_become_items(): void
    {
        $id = $this->character('paladin');
        $choices = $this->sheet($id)['inventory']['choices'];
        $this->assertContains('equipment.amulet', $choices[0]['options']);
        $this->assertContains('equipment.dice', $choices[1]['options']);

        $this->refused($id, 'choose', ['choice' => 0, 'key' => 'equipment.dice'], 'key');
        $this->refused($id, 'choose', ['choice' => 5, 'key' => 'equipment.dice'], 'choice');
        $sheet = $this->done($id, 'choose', ['choice' => 0, 'key' => 'equipment.amulet']);
        $this->assertSame(1, $this->item($sheet, 'amulet')['count']);
        $this->assertCount(1, $sheet['inventory']['choices']);
        $this->assertContains('equipment.dice', $sheet['inventory']['choices'][0]['options']);

        // The gaming set the character is proficient with is suggested.
        $character = Character::findOrFail($id);
        $character->update(['build' => ['choices' => ['tools' => ['class' => [], 'background' => ['equipment.playing-cards']]]] + $character->build]);
        $suggested = $this->sheet($id)['inventory']['choices'][0];
        $this->assertContains('equipment.playing-cards', $suggested['options']);
        $this->assertSame('equipment.playing-cards', $suggested['suggested']);
    }

    public function test_buying_takes_the_price_and_gives_change(): void
    {
        $id = $this->character();
        // 4 GP from the class, 14 from the background.
        $this->assertSame(18, $this->sheet($id)['inventory']['coins']['gp']);

        // Free: loot, a gift.
        $sheet = $this->done($id, 'add', ['key' => 'equipment.dagger', 'count' => 2]);
        $this->assertSame([2, false], [$this->item($sheet, 'dagger')['count'], $this->item($sheet, 'dagger')['equipped']]);
        $this->assertSame(18, $sheet['inventory']['coins']['gp']);

        // A dagger is 2 GP; it joins the other two.
        $sheet = $this->done($id, 'add', ['key' => 'equipment.dagger', 'pay' => true]);
        $this->assertSame(3, $this->item($sheet, 'dagger')['count']);
        $this->assertSame(16, $sheet['inventory']['coins']['gp']);

        // A torch is 1 CP: a Gold Piece is broken.
        $sheet = $this->done($id, 'add', ['key' => 'equipment.torch', 'pay' => true]);
        $this->assertSame(['pp' => 0, 'gp' => 15, 'ep' => 0, 'sp' => 9, 'cp' => 9], $sheet['inventory']['coins']);

        // Arrows come by the twenty.
        $before = $this->item($sheet, 'arrows')['count'];
        $this->assertSame($before + 40, $this->item($this->done($id, 'add', ['key' => 'equipment.arrows', 'count' => 2, 'pay' => true]), 'arrows')['count']);

        $this->refused($id, 'add', ['key' => 'equipment.plate-armor', 'pay' => true], 'coin');
        $this->refused($id, 'add', ['key' => 'spell.fireball'], 'key');
        $this->assertNull($this->item($this->sheet($id), 'plate-armor'));
    }

    public function test_coins_come_and_go(): void
    {
        $id = $this->character();
        $this->assertSame(['pp' => 2, 'gp' => 18, 'ep' => 0, 'sp' => 0, 'cp' => 0], $this->done($id, 'coins', ['coin' => 'pp', 'change' => 2])['inventory']['coins']);
        // Gold for gold, not the platinum.
        $this->assertSame([2, 3], array_values(array_slice($this->done($id, 'coins', ['coin' => 'gp', 'change' => -15])['inventory']['coins'], 0, 2)));
        // Not enough gold: a Platinum Piece is broken.
        $this->assertSame(['pp' => 1, 'gp' => 8, 'ep' => 0, 'sp' => 0, 'cp' => 0], $this->done($id, 'coins', ['coin' => 'gp', 'change' => -5])['inventory']['coins']);
        $this->refused($id, 'coins', ['coin' => 'gp', 'change' => -19], 'coin');
        $this->refused($id, 'coins', ['coin' => 'xp', 'change' => 1], 'coin');
        $this->assertSame(0, array_sum($this->done($id, 'coins', ['coin' => 'gp', 'change' => -18])['inventory']['coins']));
    }

    public function test_equipping_sets_the_armor_class(): void
    {
        $id = $this->character();
        $sheet = $this->sheet($id);
        // Chain mail; Disadvantage on Stealth.
        $this->assertSame([16, ['stealth'], 30], [$sheet['armor_class']['value'], $sheet['armor_notes'], $sheet['speed']]);

        // Off: 10 + Dexterity.
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'chain-mail')['id'], 'on' => false]);
        $this->assertSame([11, 'unarmored', []], [$sheet['armor_class']['value'], $sheet['armor_class']['from'], $sheet['armor_notes']]);

        // A new armor takes the other one's place; a shield adds to it.
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'chain-mail')['id'], 'on' => true]);
        $sheet = $this->done($id, 'add', ['key' => 'equipment.breastplate']);
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'breastplate')['id'], 'on' => true]);
        $this->assertFalse($this->item($sheet, 'chain-mail')['equipped']);
        $this->assertSame(15, $sheet['armor_class']['value']);
        $sheet = $this->done($id, 'add', ['key' => 'equipment.shield']);
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'shield')['id'], 'on' => true]);
        $this->assertSame([17, 'equipment.breastplate', 'equipment.shield'], [$sheet['armor_class']['value'], $sheet['armor_class']['armor'], $sheet['armor_class']['shield']]);

        // Magic armor, with a name of its own.
        $breastplate = $this->item($sheet, 'breastplate')['id'];
        $sheet = $this->done($id, 'edit', ['item' => $breastplate, 'name' => 'Heart of the Keep', 'bonus' => 2, 'note' => 'From the sunken vault']);
        $this->assertSame(19, $sheet['armor_class']['value']);
        $this->assertSame(['Heart of the Keep', 'From the sunken vault', 2], array_values(array_intersect_key($this->item($sheet, 'breastplate'), ['name' => 1, 'bonus' => 1, 'note' => 1])));

        $this->refused($id, 'equip', ['item' => $this->item($sheet, 'healers-kit')['id'], 'on' => true], 'item');
        $this->refused($id, 'edit', ['item' => $breastplate, 'bonus' => 4], 'bonus');
    }

    public function test_armor_the_character_cannot_handle(): void
    {
        $id = $this->character('wizard', ['abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 15, 'wis' => 12, 'cha' => 10], 'background_bonus' => ['con' => 2, 'str' => 1]]);
        $sheet = $this->done($id, 'add', ['key' => 'equipment.plate-armor']);
        $this->assertSame([], $sheet['armor_notes']);
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'plate-armor')['id'], 'on' => true]);
        $this->assertSame(['untrained', 'strength', 'stealth'], $sheet['armor_notes']);
        $this->assertSame([18, 20, 10], [$sheet['armor_class']['value'], $sheet['speed'], $sheet['speed_penalty']]);
        // Without training a shield adds nothing.
        $sheet = $this->done($id, 'add', ['key' => 'equipment.shield']);
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'shield')['id'], 'on' => true]);
        $this->assertSame([18, ['untrained', 'shield', 'strength', 'stealth']], [$sheet['armor_class']['value'], $sheet['armor_notes']]);
        // Over the limit: shown, never refused.
        $sheet = $this->done($id, 'add', ['key' => 'equipment.plate-armor', 'count' => 3]);
        $this->assertGreaterThan($sheet['inventory']['weight']['limit'], $sheet['inventory']['weight']['total']);
    }

    public function test_attacks_follow_the_equipped_weapons(): void
    {
        $id = $this->character('fighter', [], ['choices' => ['fighting_style' => 'feat.archery', 'mastery' => ['equipment.greatsword']]]);
        $sheet = $this->sheet($id);

        // Strength +3 and proficiency +2.
        $greatsword = $this->attack($sheet, 'greatsword');
        $this->assertSame([5, 'str', ['dice' => '2d6', 'modifier' => 3, 'type' => 'damage-type.slashing']], [$greatsword['bonus'], $greatsword['ability'], $greatsword['damage']]);
        $this->assertSame(['weapon-mastery.graze', 5, null, []], [$greatsword['mastery'], $greatsword['reach'], $greatsword['range'], $greatsword['notes']]);
        $this->assertSame('Graze', $sheet['names']['weapon-mastery.graze']['name']);
        // Dexterity +1, proficiency +2, Archery +2.
        $shortbow = $this->attack($sheet, 'shortbow');
        $this->assertSame([5, 1, null, ['normal' => 80, 'long' => 320], ['key' => 'equipment.arrows', 'left' => 20]], [$shortbow['bonus'], $shortbow['damage']['modifier'], $shortbow['reach'], $shortbow['range'], $shortbow['ammunition']]);
        // Versatile and Thrown.
        $spear = $this->attack($sheet, 'spear');
        $this->assertSame(['1d6', '1d8', ['normal' => 20, 'long' => 60], null], [$spear['damage']['dice'], $spear['two_handed']['dice'], $spear['range'], $spear['mastery']]);
        // 1 + Strength.
        $this->assertSame([5, ['dice' => '1', 'modifier' => 3, 'type' => 'damage-type.bludgeoning']], [$this->attack($sheet, null)['bonus'], $this->attack($sheet, null)['damage']]);

        // Put away, it leaves the list. A magic one adds its bonus to both.
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'spear')['id'], 'on' => false]);
        $this->assertNull($this->attack($sheet, 'spear'));
        $sheet = $this->done($id, 'edit', ['item' => $greatsword['item'], 'name' => 'Dawn', 'bonus' => 1]);
        $this->assertSame(['Dawn', 6, 4], [$this->attack($sheet, 'greatsword')['name'], $this->attack($sheet, 'greatsword')['bonus'], $this->attack($sheet, 'greatsword')['damage']['modifier']]);

        // A Heavy bow asks for Dexterity 13: enough here.
        $sheet = $this->done($id, 'add', ['key' => 'equipment.longbow']);
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'longbow')['id'], 'on' => true]);
        $this->assertSame([], $this->attack($sheet, 'longbow')['notes']);
    }

    public function test_a_weapon_the_character_is_not_trained_in(): void
    {
        $id = $this->character('wizard', ['abilities' => ['str' => 8, 'dex' => 14, 'con' => 13, 'int' => 15, 'wis' => 12, 'cha' => 10], 'background_bonus' => ['con' => 2, 'str' => 1]]);
        $sheet = $this->done($id, 'add', ['key' => 'equipment.greatsword']);
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'greatsword')['id'], 'on' => true]);
        // Strength 9 (-1), no proficiency bonus.
        $this->assertSame([-1, ['untrained', 'heavy-str']], [$this->attack($sheet, 'greatsword')['bonus'], $this->attack($sheet, 'greatsword')['notes']]);
        // Finesse: Dexterity +2, and Wizards are trained in Simple weapons.
        $sheet = $this->done($id, 'add', ['key' => 'equipment.dagger']);
        $dagger = $this->item($sheet, 'dagger');
        $sheet = $this->done($id, 'equip', ['item' => $dagger['id'], 'on' => true]);
        $this->assertSame([4, 'dex'], [$this->attack($sheet, 'dagger')['bonus'], $this->attack($sheet, 'dagger')['ability']]);
    }

    public function test_martial_arts_need_no_armor_or_shield(): void
    {
        $id = $this->character('monk', ['abilities' => ['str' => 10, 'dex' => 15, 'con' => 13, 'int' => 8, 'wis' => 14, 'cha' => 12], 'background_bonus' => ['dex' => 2, 'con' => 1]]);
        $sheet = $this->sheet($id);
        // Dexterity 17 (+3): 10 + 3 + Wisdom 2.
        $this->assertSame([15, 'feature.monk-unarmored-defense'], [$sheet['armor_class']['value'], $sheet['armor_class']['from']]);
        // d6 for a dagger's d4; a spear keeps its d8 in two hands.
        $this->assertSame(['1d6', 'dex', 5], [$this->attack($sheet, 'dagger')['damage']['dice'], $this->attack($sheet, 'dagger')['ability'], $this->attack($sheet, 'dagger')['bonus']]);
        $this->assertSame(['1d6', '1d8', 'dex'], [$this->attack($sheet, 'spear')['damage']['dice'], $this->attack($sheet, 'spear')['two_handed']['dice'], $this->attack($sheet, 'spear')['ability']]);
        $this->assertSame(['1d6', 3], [$this->attack($sheet, null)['damage']['dice'], $this->attack($sheet, null)['damage']['modifier']]);

        $sheet = $this->done($id, 'add', ['key' => 'equipment.shield']);
        $sheet = $this->done($id, 'equip', ['item' => $this->item($sheet, 'shield')['id'], 'on' => true]);
        $this->assertSame(['1', 'str'], [$this->attack($sheet, null)['damage']['dice'], $this->attack($sheet, null)['ability']]);
        $this->assertSame(['1d6', 'str'], [$this->attack($sheet, 'spear')['damage']['dice'], $this->attack($sheet, 'spear')['ability']]);
    }

    public function test_items_written_in_by_hand_and_counts(): void
    {
        $id = $this->character();
        $this->refused($id, 'write', ['name' => '  '], 'name');
        $sheet = $this->done($id, 'write', ['name' => 'Rusty key', 'note' => 'Opens the lower gate', 'weight' => 0.5, 'count' => 2]);
        $key = collect($sheet['inventory']['items'])->firstWhere('name', 'Rusty key');
        $this->assertSame([null, 2, null, 'Opens the lower gate'], [$key['key'], $key['count'], $key['slot'], $key['note']]);
        $this->assertEquals([1, 0.5], [$key['weight'], $key['unit_weight']]);
        $this->refused($id, 'equip', ['item' => $key['id'], 'on' => true], 'item');
        $this->refused($id, 'edit', ['item' => $key['id'], 'name' => null], 'name');

        $sheet = $this->done($id, 'edit', ['item' => $key['id'], 'name' => 'Silver key', 'weight' => 1, 'count' => 3, 'bonus' => 2]);
        $edited = collect($sheet['inventory']['items'])->firstWhere('id', $key['id']);
        $this->assertSame(['Silver key', 3, 0, null], [$edited['name'], $edited['count'], $edited['bonus'], $edited['note']]);

        // One less, then none: it's gone, and says so to whoever presses next.
        $this->assertSame(2, collect($this->done($id, 'count', ['item' => $key['id'], 'change' => -1])['inventory']['items'])->firstWhere('id', $key['id'])['count']);
        $sheet = $this->done($id, 'count', ['item' => $key['id'], 'change' => -2]);
        $this->assertNull(collect($sheet['inventory']['items'])->firstWhere('id', $key['id']));
        $this->refused($id, 'count', ['item' => $key['id'], 'change' => -1], 'item');

        $bow = $this->item($sheet, 'shortbow')['id'];
        $this->assertNull($this->item($this->done($id, 'remove', ['item' => $bow]), 'shortbow'));
        $this->refused($id, 'juggle', [], 'action');
    }

    public function test_a_pack_opens_into_its_contents(): void
    {
        $id = $this->character('paladin');
        $sheet = $this->sheet($id);
        $total = $sheet['inventory']['weight']['total'];
        $sheet = $this->done($id, 'unpack', ['item' => $this->item($sheet, 'priests-pack')['id']]);
        $this->assertNull($this->item($sheet, 'priests-pack'));
        $this->assertSame([7, 1], [$this->item($sheet, 'rations')['count'], $this->item($sheet, 'backpack')['count']]);
        $this->assertNotSame(0, $total);
        $this->refused($id, 'unpack', ['item' => $this->item($sheet, 'rations')['id']], 'item');
        // Every item keeps an id of its own.
        $ids = array_column($sheet['inventory']['items'], 'id');
        $this->assertSame($ids, array_values(array_unique($ids)));
    }

    public function test_the_game_master_hands_out_loot_and_other_players_stay_out(): void
    {
        $id = $this->character();
        $revision = $this->getJson($this->url($id))->json('revision');
        $this->getJson($this->url($id)."?since={$revision}")->assertNoContent();

        Sanctum::actingAs($this->master);
        $this->done($id, 'add', ['key' => 'equipment.potion-of-healing', 'count' => 2]);
        $this->done($id, 'coins', ['coin' => 'gp', 'change' => 50]);

        // The player's open page finds out.
        Sanctum::actingAs($this->player);
        $sheet = $this->getJson($this->url($id)."?since={$revision}")->assertOk()->json('sheet');
        $this->assertSame([2, 68], [$this->item($sheet, 'potion-of-healing')['count'], $sheet['inventory']['coins']['gp']]);

        $other = User::factory()->create();
        Sanctum::actingAs($other);
        $this->act($id, 'coins', ['coin' => 'gp', 'change' => -1])->assertNotFound();
        $this->table->addPlayer($other);
        $this->act($id, 'coins', ['coin' => 'gp', 'change' => -1])->assertForbidden();
    }

    public function test_messages_come_in_the_readers_language(): void
    {
        $id = $this->character();
        $this->withHeader('Accept-Language', 'pt-BR')->act($id, 'coins', ['coin' => 'gp', 'change' => -500])
            ->assertUnprocessable()->assertJsonPath('errors.coin.0', 'Não há moedas suficientes para isso.');
    }
}
