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

/** Magic items: in the compendium, in the inventory, attuned to, and the numbers they change. */
class MagicItemsTest extends TestCase
{
    use RefreshDatabase;

    private User $player;

    private GameTable $table;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('system:import', ['slug' => 'fantasia-5e']);

        $this->player = User::factory()->create();
        $this->table = GameTable::createWithMaster(
            User::factory()->create(),
            RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(),
            ['name' => 'The Sunken Keep'],
        );
        $this->table->addPlayer($this->player);
        Sanctum::actingAs($this->player);
    }

    /** A soldier: Str 17 (+3), Dex 13 (+1), Con 15 (+2), Wis 12 (+1). $build goes over what was made. */
    private function character(string $class = 'fighter', array $build = [], array $attributes = []): int
    {
        $skills = ['fighter' => ['skill.history', 'skill.perception'], 'wizard' => ['skill.arcana', 'skill.history'],
            'barbarian' => ['skill.nature', 'skill.survival'], 'rogue' => ['skill.acrobatics', 'skill.deception', 'skill.insight', 'skill.stealth']];
        $id = $this->postJson($this->url(), [
            'name' => 'Morrigan', 'class' => "class.{$class}", 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 15, 'dex' => 13, 'con' => 14, 'int' => 8, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['str' => 2, 'con' => 1], 'skills' => $skills[$class],
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');
        $character = Character::findOrFail($id);
        $character->forceFill($attributes)->update(['build' => $build + $character->build]);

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

    /** Add a magic item, equip and attune to it when it takes either, and return the sheet. */
    private function wear(int $id, string $key, ?string $base = null): array
    {
        $sheet = $this->done($id, 'add', ['key' => "magic-item.{$key}"] + ($base ? ['base' => "equipment.{$base}"] : []));
        $item = $this->item($sheet, $key);
        if ($item['slot']) {
            $sheet = $this->done($id, 'equip', ['item' => $item['id'], 'on' => true]);
        }

        return $item['magic']['attunement'] ? $this->done($id, 'attune', ['item' => $item['id'], 'on' => true]) : $sheet;
    }

    private function sheet(int $id): array
    {
        return $this->getJson($this->url($id))->assertOk()->json('sheet');
    }

    private function item(array $sheet, string $key): ?array
    {
        return collect($sheet['inventory']['items'])->firstWhere('key', "magic-item.{$key}");
    }

    private function attack(array $sheet, array $item): ?array
    {
        return collect($sheet['attacks'])->firstWhere('item', $item['id']);
    }

    private function ability(array $sheet, string $ability): array
    {
        return collect($sheet['abilities'])->firstWhere('index', $ability);
    }

    public function test_the_compendium_has_them_in_both_languages(): void
    {
        $url = "/api/systems/{$this->table->system->id}/entries";
        $list = $this->getJson("{$url}?kind=magic-item")->assertOk()->json();
        $this->assertCount(300, $list);
        $this->assertSame([], array_diff(array_unique(array_column(array_column($list, 'data'), 'rarity')), ['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact', 'varies']));

        $this->getJson("{$url}/magic-item.staff-of-healing")->assertOk()
            ->assertJsonPath('name', 'Staff of Healing')->assertJsonPath('data.type', 'staff')->assertJsonPath('data.rarity', 'rare')
            ->assertJsonPath('data.attunement', true)->assertJsonPath('fields.attunement', 'Bard, Cleric, or Druid');
        $this->getJson("{$url}/magic-item.staff-of-healing", ['Accept-Language' => 'pt-BR'])->assertOk()
            ->assertJsonPath('name', 'Cajado da Cura')->assertJsonPath('fields.attunement', 'Bardo, Clérigo ou Druida');
        // One entry for each version, with its own rarity.
        $this->getJson("{$url}/magic-item.potion-of-healing-greater")->assertOk()->assertJsonPath('data.rarity', 'uncommon');
        $this->getJson("{$url}/magic-item.ioun-stone-agility", ['Accept-Language' => 'pt-BR'])->assertOk()->assertJsonPath('name', 'Pedra Ioun (Agilidade)');
    }

    public function test_a_magic_weapon_is_made_from_one_the_player_picks(): void
    {
        $id = $this->character();
        $this->act($id, 'add', ['key' => 'magic-item.weapon-2'])->assertUnprocessable()->assertJsonValidationErrors('base');
        $this->act($id, 'add', ['key' => 'magic-item.weapon-2', 'base' => 'equipment.chain-mail'])->assertUnprocessable()->assertJsonValidationErrors('base');

        $coins = $this->sheet($id)['inventory']['coins'];
        $sheet = $this->wear($id, 'weapon-2', 'longsword');
        $item = $this->item($sheet, 'weapon-2');
        $this->assertSame(['equipment.longsword', 2, 'weapon', true, true], [$item['base'], $item['bonus'], $item['slot'], $item['magic']['plain'], $item['magic']['own_bonus']]);
        $this->assertSame([false, $coins], [$item['magic']['attunement'], $sheet['inventory']['coins']]);
        $this->assertEquals(3, $item['weight']);
        $this->assertSame('Longsword', $sheet['names']['equipment.longsword']['name']);
        // Str +3, proficiency +2, magic +2.
        $attack = $this->attack($sheet, $item);
        $this->assertSame(['equipment.longsword', 7, '1d8', 5], [$attack['key'], $attack['bonus'], $attack['damage']['dice'], $attack['damage']['modifier']]);

        // Another of the same joins it; one made from something else doesn't.
        $this->done($id, 'add', ['key' => 'magic-item.weapon-2', 'base' => 'equipment.longsword']);
        $sheet = $this->done($id, 'add', ['key' => 'magic-item.weapon-2', 'base' => 'equipment.dagger']);
        $this->assertSame([2, 1], collect($sheet['inventory']['items'])->where('key', 'magic-item.weapon-2')->pluck('count')->all());

        // Magic arrows are arrows for a bow, whatever else is carried.
        $sheet = $this->wear($id, 'energy-bow', 'longbow');
        $this->assertSame([null, 'damage-type.force'], [$this->attack($sheet, $this->item($sheet, 'energy-bow'))['ammunition'], $this->attack($sheet, $this->item($sheet, 'energy-bow'))['damage']['type']]);
        $sheet = $this->done($id, 'add', ['key' => 'magic-item.ammunition-1', 'base' => 'equipment.arrows', 'count' => 10]);
        $this->assertSame([10, null], [$this->item($sheet, 'ammunition-1')['count'], $this->item($sheet, 'ammunition-1')['slot']]);
        $sheet = $this->wear($id, 'oathbow', 'shortbow');
        $plain = collect($sheet['inventory']['items'])->firstWhere('key', 'equipment.arrows')['count'] ?? 0;
        $this->assertSame($plain + 10, $this->attack($sheet, $this->item($sheet, 'oathbow'))['ammunition']['left']);
    }

    public function test_magic_waits_for_attunement(): void
    {
        $id = $this->character();
        $sheet = $this->done($id, 'add', ['key' => 'magic-item.sun-blade']);
        $item = $this->item($sheet, 'sun-blade');
        // Only a Longsword can be one: nothing to choose.
        $this->assertSame(['equipment.longsword', false], [$item['base'], $item['magic']['attuned']]);

        $attack = $this->attack($this->done($id, 'equip', ['item' => $item['id'], 'on' => true]), $item);
        $this->assertSame([5, 'damage-type.slashing', ['attunement']], [$attack['bonus'], $attack['damage']['type'], $attack['notes']]);
        $sheet = $this->done($id, 'attune', ['item' => $item['id'], 'on' => true]);
        $attack = $this->attack($sheet, $item);
        $this->assertSame([7, 'damage-type.radiant', []], [$attack['bonus'], $attack['damage']['type'], $attack['notes']]);
        $this->assertSame(['used' => 1, 'max' => 3], $sheet['inventory']['attunement']);

        // A plain item has nothing to attune to.
        $sword = collect($sheet['inventory']['items'])->firstWhere('slot', 'armor');
        $this->act($id, 'attune', ['item' => $sword['id'], 'on' => true])->assertUnprocessable()->assertJsonValidationErrors('item');
    }

    public function test_three_attunements_and_never_two_of_the_same(): void
    {
        $id = $this->character();
        $this->wear($id, 'ring-of-protection');
        $this->done($id, 'edit', ['item' => $this->item($this->sheet($id), 'ring-of-protection')['id'], 'name' => 'Grey band']);
        $sheet = $this->done($id, 'add', ['key' => 'magic-item.ring-of-protection']);
        $second = collect($sheet['inventory']['items'])->where('key', 'magic-item.ring-of-protection')->firstWhere('name', null);
        $this->assertFalse($second['magic']['attuned']);
        $this->act($id, 'attune', ['item' => $second['id'], 'on' => true])->assertUnprocessable()->assertJsonValidationErrors('item');

        $this->wear($id, 'cloak-of-protection');
        $sheet = $this->wear($id, 'bracers-of-defense');
        $this->assertSame(['used' => 3, 'max' => 3], $sheet['inventory']['attunement']);
        $sheet = $this->done($id, 'add', ['key' => 'magic-item.amulet-of-health']);
        $amulet = $this->item($sheet, 'amulet-of-health')['id'];
        $this->act($id, 'attune', ['item' => $amulet, 'on' => true])->assertUnprocessable()
            ->assertJsonPath('errors.item.0', 'Already attuned to 3 items, the most there can be: end one first.');
        $this->act($id, 'attune', ['item' => $amulet, 'on' => true])->assertUnprocessable();
        $this->postJson($this->url($id, '/inventory'), ['action' => 'attune', 'item' => $amulet, 'on' => true], ['Accept-Language' => 'pt-BR'])
            ->assertJsonPath('errors.item.0', 'Já há sintonia com 3 itens, o máximo possível: encerre uma antes.');

        $this->done($id, 'attune', ['item' => $this->item($sheet, 'bracers-of-defense')['id'], 'on' => false]);
        $this->assertSame(3, $this->done($id, 'attune', ['item' => $amulet, 'on' => true])['inventory']['attunement']['used']);

        // A Thief's Use Magic Device, at level 13, allows a fourth.
        $thief = $this->character('rogue', ['levels' => array_map(fn (int $level) => ['level' => $level, 'hit_points' => ['method' => 'fixed', 'value' => 5]] + ($level === 3 ? ['subclass' => 'subclass.thief'] : []), range(2, 13))], ['level' => 13]);
        $this->assertSame(4, $this->sheet($thief)['inventory']['attunement']['max']);
    }

    public function test_armor_class_and_saves_from_magic_items(): void
    {
        $id = $this->character();
        $before = $this->sheet($id);
        $this->assertSame([16, 5], [$before['armor_class']['value'], $this->ability($before, 'str')['save']]);

        $sheet = $this->wear($id, 'ring-of-protection');
        $this->assertSame([17, ['magic-item.ring-of-protection'], 6, 2], [$sheet['armor_class']['value'], $sheet['armor_class']['items'], $this->ability($sheet, 'str')['save'], $this->ability($sheet, 'dex')['save']]);
        $this->assertSame(['magic-item.ring-of-protection'], $sheet['save_items']);

        // Bracers of Defense do nothing under armor.
        $sheet = $this->wear($id, 'bracers-of-defense');
        $this->assertSame([17, ['magic-item.ring-of-protection']], [$sheet['armor_class']['value'], $sheet['armor_class']['items']]);
        $mail = collect($sheet['inventory']['items'])->firstWhere('key', 'equipment.chain-mail')['id'];
        $sheet = $this->done($id, 'equip', ['item' => $mail, 'on' => false]);
        // 10 + Dexterity 1 + 2 + 1.
        $this->assertSame([14, 'unarmored'], [$sheet['armor_class']['value'], $sheet['armor_class']['from']]);
        $this->assertEqualsCanonicalizing(['magic-item.ring-of-protection', 'magic-item.bracers-of-defense'], $sheet['armor_class']['items']);

        // Dwarven Plate +2 made from Plate Armor (18), and a Shield +1.
        $sheet = $this->wear($id, 'dwarven-plate', 'plate-armor');
        $this->assertSame(18 + 2 + 1, $sheet['armor_class']['value']);
        $sheet = $this->wear($id, 'shield-1');
        $this->assertSame(18 + 2 + 1 + 3, $sheet['armor_class']['value']);
        $this->assertSame(['magic-item.dwarven-plate', 'magic-item.shield-1'], [$sheet['armor_class']['armor'], $sheet['armor_class']['shield']]);
    }

    public function test_armor_that_asks_for_less(): void
    {
        $id = $this->character();
        $this->assertSame(['stealth'], $this->sheet($id)['armor_notes']);
        $sheet = $this->wear($id, 'mithral-armor', 'plate-armor');
        $this->assertSame([18, []], [$sheet['armor_class']['value'], $sheet['armor_notes']]);

        // A Wizard has no training with armor, and needs none for Elven Chain.
        $wizard = $this->character('wizard');
        $this->assertContains('untrained', $this->wear($wizard, 'armor-1', 'chain-shirt')['armor_notes']);
        $sheet = $this->wear($wizard, 'elven-chain', 'chain-shirt');
        $this->assertSame([], $sheet['armor_notes']);
        // Chain Shirt 13 + Dexterity 1 + 1.
        $this->assertSame(15, $sheet['armor_class']['value']);
    }

    public function test_items_that_set_or_raise_an_ability_score(): void
    {
        $id = $this->character();
        $before = $this->sheet($id);
        $this->assertSame([15, 13], [$this->ability($before, 'con')['score'], $before['hit_points']['max']]);

        // Constitution 19 (+4): two more Hit Points at level 1.
        $sheet = $this->wear($id, 'amulet-of-health');
        $con = $this->ability($sheet, 'con');
        $this->assertSame([19, 4, 'magic-item.amulet-of-health', 15], [$con['score'], $con['modifier'], $con['item'], $con['natural']]);
        $this->assertSame(15, $sheet['hit_points']['max']);
        $this->assertSame([17, null], [$this->ability($sheet, 'str')['score'], $this->ability($sheet, 'str')['item']]);

        // Strength 21 with a belt: more to carry, better attacks. The gauntlets' 19 change nothing then.
        $this->wear($id, 'gauntlets-of-ogre-power');
        $sheet = $this->wear($id, 'belt-of-giant-strength-hill');
        $this->assertSame([21, 'magic-item.belt-of-giant-strength-hill'], [$this->ability($sheet, 'str')['score'], $this->ability($sheet, 'str')['item']]);
        $this->assertSame(21 * 15, $sheet['inventory']['weight']['limit']);

        // Levels go by the character's own scores.
        Character::findOrFail($id)->forceFill(['granted_level' => 2])->save();
        $options = $this->getJson($this->url($id, '/level-up'))->assertOk()->json();
        $this->assertSame([17, 15, 4], [$options['abilities']['str'], $options['abilities']['con'], $options['hit_points']['con_modifier']]);
        $this->assertSame(['raise' => 0, 'least' => 19], $options['hit_points']['con_items']);

        // Put away, it all goes back.
        $sheet = $this->done($id, 'attune', ['item' => $this->item($sheet, 'amulet-of-health')['id'], 'on' => false]);
        $this->assertSame([15, 13], [$this->ability($sheet, 'con')['score'], $sheet['hit_points']['max']]);
    }

    public function test_items_that_raise_a_score_stop_at_20(): void
    {
        $id = $this->character('fighter', ['abilities' => ['method' => 'standard', 'rolls' => null, 'base' => ['str' => 15, 'dex' => 13, 'con' => 18, 'int' => 8, 'wis' => 12, 'cha' => 10], 'bonus' => ['str' => 2, 'con' => 1]]]);
        $this->assertSame(20, $this->ability($this->wear($id, 'belt-of-dwarvenkind'), 'con')['score']);
        $this->assertSame(15, $this->ability($this->wear($id, 'ioun-stone-agility'), 'dex')['score']);
    }

    public function test_spells_checks_and_a_robe(): void
    {
        $id = $this->character('wizard');
        $before = $this->sheet($id);
        $sheet = $this->wear($id, 'robe-of-the-archmagi');
        $this->assertSame([$before['spellcasting']['save_dc'] + 2, $before['spellcasting']['attack_bonus'] + 2], [$sheet['spellcasting']['save_dc'], $sheet['spellcasting']['attack_bonus']]);
        $this->assertSame(['magic-item.robe-of-the-archmagi'], $sheet['spellcasting']['items']);
        // 15 + Dexterity.
        $this->assertSame([16, 'magic-item.robe-of-the-archmagi'], [$sheet['armor_class']['value'], $sheet['armor_class']['from']]);
        $sheet = $this->wear($id, 'wand-of-the-war-mage-1');
        $this->assertSame([$before['spellcasting']['save_dc'] + 2, $before['spellcasting']['attack_bonus'] + 3], [$sheet['spellcasting']['save_dc'], $sheet['spellcasting']['attack_bonus']]);

        $sheet = $this->wear($id, 'stone-of-good-luck-luckstone');
        $this->assertSame([$before['initiative'] + 1, $before['passive_perception'] + 1], [$sheet['initiative'], $sheet['passive_perception']]);
        $this->assertSame(array_map(fn ($skill) => $skill['modifier'] + 1, $before['skills']), array_column($sheet['skills'], 'modifier'));
    }

    public function test_a_death_save_is_a_saving_throw(): void
    {
        $id = $this->character();
        $this->wear($id, 'ring-of-protection');
        $this->postJson($this->url($id, '/play'), ['action' => 'damage', 'amount' => 14])->assertOk();
        $result = $this->postJson($this->url($id, '/play'), ['action' => 'death-save', 'outcome' => 'roll'])->assertOk()->json('play_result');
        $this->assertSame([1, ['magic-item.ring-of-protection']], [$result['modifier'], $result['modifier_from']]);
        $this->assertSame($result['roll'] + 1, $result['total']);
    }

    public function test_inventories_from_before_magic_items_still_work(): void
    {
        $id = $this->character();
        Character::findOrFail($id)->update(['inventory' => ['coins' => ['gp' => 3], 'next' => 3, 'choices' => [], 'items' => [
            ['id' => 1, 'key' => 'equipment.longsword', 'name' => null, 'note' => null, 'bonus' => 1, 'weight' => null, 'count' => 1, 'equipped' => true],
            ['id' => 2, 'key' => null, 'name' => 'Letter', 'note' => null, 'bonus' => 0, 'weight' => 0, 'count' => 1, 'equipped' => false],
        ]]]);
        $sheet = $this->wear($id, 'staff-of-power');
        $this->assertCount(3, $sheet['inventory']['items']);
        $this->assertSame([1, null, null], [$sheet['inventory']['items'][0]['bonus'], $sheet['inventory']['items'][0]['magic'], $sheet['inventory']['items'][1]['key']]);
        // The staff is a Quarterstaff +2 that also adds 2 to Armor Class: 10 + 1 + 2.
        $attack = $this->attack($sheet, $this->item($sheet, 'staff-of-power'));
        $this->assertSame(['equipment.quarterstaff', 7, 13], [$attack['key'], $attack['bonus'], $sheet['armor_class']['value']]);
    }
}
