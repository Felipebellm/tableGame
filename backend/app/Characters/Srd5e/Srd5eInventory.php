<?php

namespace App\Characters\Srd5e;

use App\Models\Character;
use App\Models\SystemEntry;

/**
 * What a character carries, by the SRD 5.2.1 rules: items and coins, what is equipped, the Armor
 * Class and attacks that follow from it, and how much it all weighs.
 *
 * The player and the game master both change it, one small action at a time (see `apply`).
 * `Character::inventory` stays null until the first change; until then the inventory is the
 * starting gear chosen at creation. An item is one of the system's equipment entries, optionally
 * with a name, a note and a magic bonus of its own, or one written in by hand (no `key`).
 *
 * `equipped` means worn, or at hand for a weapon. One armor and one shield at a time; how many
 * hands the weapons take is up to the table. The weight only warns.
 */
class Srd5eInventory
{
    use ReadsEntries;

    public const ACTIONS = ['add', 'write', 'edit', 'count', 'remove', 'equip', 'unpack', 'choose', 'coins'];

    /** Coins, from the most to the least valuable, in Copper Pieces. */
    public const COINS = ['pp' => 1000, 'gp' => 100, 'ep' => 50, 'sp' => 10, 'cp' => 1];

    public const MAX_BONUS = 3;

    public const MAX_COUNT = 9999;

    private const MAX_ITEMS = 200;

    private const MAX_COINS = 9999999;

    private const COINS_PER_POUND = 50;

    /** Pounds a Small or Medium character carries for each point of Strength; one size larger, twice that. */
    private const POUNDS_PER_STRENGTH = 15;

    private const POWERFUL_BUILD = 'trait.powerful-build';

    /** Armor too heavy for its wearer's Strength slows them by this many feet. */
    private const HEAVY_ARMOR_PENALTY = 10;

    /** A Heavy weapon needs this much Strength (melee) or Dexterity (ranged). */
    private const HEAVY_WEAPON_SCORE = 13;

    public function __construct(private Srd5eRules $rules) {}

    /* ---------- the sheet ---------- */

    /**
     * The inventory, and the numbers that follow from what is equipped.
     *
     * @param  array<string, int>  $modifiers
     * @param  list<string>  $features  the keys of the character's features, traits and feats
     * @return array{inventory: array<string, mixed>, attacks: list<array<string, mixed>>, armor_class: array<string, mixed>, armor_notes: list<string>, worn: list<string>, speed_penalty: int}
     */
    public function sheet(Character $character, array $state, array $modifiers, int $proficiency, array $features): array
    {
        $stored = $this->stored($character, $state, $modifiers);
        $entries = $this->entries($state['system'], $this->itemKeys($stored['items']));
        $items = array_map(function (array $item) use ($entries) {
            $entry = $item['key'] === null ? null : ($entries[$item['key']] ?? null);

            return $item + ['entry' => $entry, 'slot' => self::slot($entry)];
        }, $stored['items']);

        $armor = $this->worn($items, 'armor');
        $shield = $this->worn($items, 'shield');
        $trained = $this->proficiencies($state);
        $notes = $this->armorNotes($armor, $shield, $state['scores'], $trained);

        return [
            'inventory' => [
                'items' => array_map(fn (array $item) => [
                    'id' => $item['id'],
                    'key' => $item['key'],
                    'name' => $item['name'],
                    'note' => $item['note'],
                    'bonus' => $item['bonus'],
                    'count' => $item['count'],
                    'equipped' => $item['equipped'],
                    'slot' => $item['slot'],
                    'weight' => self::weight($item, $item['entry']),
                    // Only items written in by hand have their own.
                    'unit_weight' => $item['weight'],
                    'pack' => ! empty($item['entry']?->data['contents']),
                ], $items),
                'coins' => $stored['coins'],
                'choices' => $this->choices($stored['choices'], $state),
                'weight' => [
                    'total' => round(array_sum(array_map(fn ($item) => self::weight($item, $item['entry']), $items)) + array_sum($stored['coins']) / self::COINS_PER_POUND, 2),
                    'limit' => $state['scores']['str'] * self::POUNDS_PER_STRENGTH * (in_array(self::POWERFUL_BUILD, $features, true) ? 2 : 1),
                ],
            ],
            'attacks' => $this->attacks($items, $state, $modifiers, $proficiency, $features, $trained, $armor !== null || $shield !== null),
            'armor_class' => $this->armorClass($armor, $shield, in_array('shield', $notes, true), $modifiers, $features),
            'armor_notes' => $notes,
            // For what only counts without them (see Srd5eSpeed).
            'worn' => array_values(array_filter([$armor ? self::armorCategory($armor['entry']) : null, $shield ? 'shield' : null])),
            'speed_penalty' => in_array('strength', $notes, true) ? self::HEAVY_ARMOR_PENALTY : 0,
        ];
    }

    /**
     * Armor Class from the armor and shield worn; without armor, a Barbarian's or Monk's Unarmored
     * Defense, or 10 + Dexterity. A shield adds nothing without training.
     */
    private function armorClass(?array $armor, ?array $shield, bool $untrainedShield, array $modifiers, array $features): array
    {
        $shieldKey = $shield['key'] ?? null;
        $shieldBonus = $shield && ! $untrainedShield ? ($shield['entry']->data['armor_class']['base'] ?? 2) + $shield['bonus'] : 0;

        if ($armor) {
            // The Defense fighting style: +1 while wearing armor.
            $defense = in_array('feat.defense', $features, true);

            return [
                'value' => self::armorValue($armor['entry'], $modifiers) + $armor['bonus'] + $shieldBonus + ($defense ? 1 : 0),
                'armor' => $armor['key'], 'shield' => $shieldKey, 'from' => 'armor', 'defense' => $defense,
            ];
        }
        if (in_array('feature.barbarian-unarmored-defense', $features, true)) {
            return ['value' => 10 + $modifiers['dex'] + $modifiers['con'] + $shieldBonus, 'armor' => null, 'shield' => $shieldKey, 'from' => 'feature.barbarian-unarmored-defense'];
        }
        if (in_array('feature.monk-unarmored-defense', $features, true) && ! $shield) {
            return ['value' => 10 + $modifiers['dex'] + $modifiers['wis'], 'armor' => null, 'shield' => null, 'from' => 'feature.monk-unarmored-defense'];
        }

        return ['value' => 10 + $modifiers['dex'] + $shieldBonus, 'armor' => null, 'shield' => $shieldKey, 'from' => 'unarmored'];
    }

    private static function armorValue(SystemEntry $armor, array $modifiers): int
    {
        $ac = $armor->data['armor_class'];
        $dexterity = empty($ac['dex_bonus']) ? 0 : (empty($ac['max_bonus']) ? $modifiers['dex'] : min($modifiers['dex'], $ac['max_bonus']));

        return $ac['base'] + $dexterity;
    }

    /** `light`, `medium` or `heavy`. */
    private static function armorCategory(SystemEntry $armor): ?string
    {
        $categories = array_column($armor->data['equipment_categories'] ?? [], 'index');

        return collect(['light', 'medium', 'heavy'])->first(fn (string $category) => in_array("{$category}-armor", $categories, true));
    }

    /**
     * What to remember about the armor worn: `untrained` (Disadvantage on Strength and Dexterity
     * rolls, no spells), `shield` (not trained with it: no Armor Class from it), `strength` (too
     * heavy: slower) and `stealth` (Disadvantage on Stealth).
     *
     * @return list<string>
     */
    private function armorNotes(?array $armor, ?array $shield, array $scores, array $trained): array
    {
        $untrained = fn (?array $item) => $item !== null && ! $this->trainedIn($item['entry'], $trained);
        $data = $armor['entry']->data ?? [];

        return array_values(array_filter([
            $untrained($armor) ? 'untrained' : null,
            $untrained($shield) ? 'shield' : null,
            ($data['str_minimum'] ?? 0) > $scores['str'] ? 'strength' : null,
            ! empty($data['stealth_disadvantage']) ? 'stealth' : null,
        ]));
    }

    /**
     * An attack with each equipped weapon, and an Unarmed Strike.
     *
     * @return list<array<string, mixed>>
     */
    private function attacks(array $items, array $state, array $modifiers, int $proficiency, array $features, array $trained, bool $armored): array
    {
        $row = $this->rules->row($state['class'], $state['level']);
        // A Monk's die, and Dexterity for Strength, with no armor or shield.
        $martialArts = $armored ? null : ($row['class_specific']['martial_arts_die'] ?? null);
        $masteries = Srd5eChoices::chosen($state['build'])['mastery'];
        $best = $modifiers['dex'] > $modifiers['str'] ? 'dex' : 'str';

        $attacks = [];
        foreach ($items as $item) {
            if ($item['slot'] !== 'weapon' || ! $item['equipped']) {
                continue;
            }
            $data = $item['entry']->data;
            $categories = array_column($data['equipment_categories'] ?? [], 'index');
            $properties = array_column($data['properties'] ?? [], 'index');
            $has = fn (string $property) => in_array($property, $properties, true);
            $melee = in_array('melee-weapons', $categories, true);
            $monkWeapon = $martialArts !== null && $melee && (in_array('simple-weapons', $categories, true) || $has('light'));
            $die = $monkWeapon ? $martialArts : null;
            $ability = $has('finesse') || $monkWeapon ? $best : ($melee ? 'str' : 'dex');
            $proficient = $this->trainedIn($item['entry'], $trained);
            $ammunition = $data['ammunition']['key'] ?? null;
            $damage = fn (array $from) => [
                'dice' => self::betterDice($from['damage_dice'], $die),
                'modifier' => $modifiers[$ability] + $item['bonus'],
                'type' => $from['damage_type']['key'] ?? null,
            ];

            $attacks[] = [
                'item' => $item['id'],
                'key' => $item['key'],
                'name' => $item['name'],
                'ability' => $ability,
                'bonus' => $modifiers[$ability] + ($proficient ? $proficiency : 0) + $item['bonus']
                    + (! $melee && in_array('feat.archery', $features, true) ? 2 : 0),
                'damage' => $damage($data['damage']),
                'two_handed' => isset($data['two_handed_damage']) ? $damage($data['two_handed_damage']) : null,
                'reach' => $melee ? ($has('reach') ? 10 : 5) : null,
                'range' => $melee ? ($data['throw_range'] ?? null) : ($data['range'] ?? null),
                'mastery' => in_array($item['key'], $masteries, true) ? ($data['mastery']['key'] ?? null) : null,
                'ammunition' => $ammunition === null ? null : [
                    'key' => $ammunition,
                    'left' => collect($items)->where('key', $ammunition)->sum('count'),
                ],
                'notes' => array_values(array_filter([
                    $proficient ? null : 'untrained',
                    $has('heavy') && $state['scores'][$melee ? 'str' : 'dex'] < self::HEAVY_WEAPON_SCORE ? ($melee ? 'heavy-str' : 'heavy-dex') : null,
                    $melee && ($has('two-handed') || $has('versatile')) && in_array('feat.great-weapon-fighting', $features, true) ? 'great-weapon' : null,
                ])),
            ];
        }

        $ability = $martialArts !== null ? $best : 'str';
        $attacks[] = [
            'item' => null, 'key' => null, 'name' => null, 'ability' => $ability,
            'bonus' => $modifiers[$ability] + $proficiency,
            // Without Martial Arts, 1 + Strength.
            'damage' => ['dice' => self::betterDice('1', $martialArts), 'modifier' => $modifiers[$ability], 'type' => 'damage-type.bludgeoning'],
            'two_handed' => null, 'reach' => 5, 'range' => null, 'mastery' => null, 'ammunition' => null, 'notes' => [],
        ];

        return $attacks;
    }

    /** $dice, or one die of $die sides when that rolls higher on average. */
    private static function betterDice(string $dice, ?int $die): string
    {
        [$count, $sides] = array_map('intval', explode('d', $dice) + [1 => '1']);

        return $die !== null && $die + 1 > $count * ($sides + 1) ? "1d{$die}" : $dice;
    }

    /** The starting gear's open choices ("a Gaming Set"), with the items each can be. */
    private function choices(array $choices, array $state): array
    {
        $tools = Srd5eChoices::chosen($state['build'])['tools'];
        $known = [...($tools['class'] ?? []), ...($tools['background'] ?? [])];

        return array_map(function (int $index, array $choice) use ($state, $known) {
            $options = $this->optionsOf($choice, $state);

            return [
                'index' => $index,
                'count' => $choice['count'],
                'options' => $options,
                // The tool the character is proficient with, if that's among them.
                'suggested' => array_values(array_intersect($known, $options))[0] ?? null,
            ];
        }, array_keys($choices), $choices);
    }

    /** @return list<string> */
    private function optionsOf(array $choice, array $state): array
    {
        $entries = $this->entries($state['system'], $choice['from']);

        return collect($choice['from'])
            ->flatMap(fn (string $key) => ($entries[$key] ?? null)?->kind === 'equipment-category' ? ($entries[$key]->data['items'] ?? []) : [$key])
            ->unique()->values()->all();
    }

    /* ---------- changing it ---------- */

    /**
     * Do one thing with the inventory and return all of it, to store.
     *
     * @return array<string, mixed>
     */
    public function apply(Character $character, array $input): array
    {
        $state = $this->rules->state($character);
        $modifiers = array_map(fn (int $score) => Srd5eRules::modifier($score), $state['scores']);
        $inventory = $this->stored($character, $state, $modifiers);
        $count = min(self::MAX_COUNT, max(1, (int) ($input['count'] ?? 1)));
        $change = (int) ($input['change'] ?? 0);

        switch ($input['action']) {
            case 'add':
                $entry = $this->equipment($state, $input['key'] ?? null);
                if ($input['pay'] ?? false) {
                    $cost = $entry->data['cost'] ?? ['quantity' => 0, 'unit' => 'gp'];
                    $inventory['coins'] = $this->take($inventory['coins'], $cost['quantity'] * $count, $cost['unit']);
                }
                // Arrows are sold by the twenty, and counted one by one.
                $inventory = $this->put($inventory, $entry->key, $count * ($entry->data['quantity'] ?? 1));
                break;
            case 'write':
                $inventory = $this->insert($inventory, [
                    'name' => $this->nameFrom($input) ?? $this->fail('name', __('Give the item a name.')),
                    'note' => $input['note'] ?? null,
                    'weight' => (float) ($input['weight'] ?? 0),
                    'count' => $count,
                ]);
                break;
            case 'edit':
                $index = $this->find($inventory, $input);
                $inventory['items'][$index] = $this->edited($inventory['items'][$index], $input, $state);
                break;
            case 'count':
                $index = $this->find($inventory, $input);
                $left = min(self::MAX_COUNT, $inventory['items'][$index]['count'] + $change);
                if ($left > 0) {
                    $inventory['items'][$index]['count'] = $left;
                } else {
                    unset($inventory['items'][$index]);
                }
                break;
            case 'remove':
                unset($inventory['items'][$this->find($inventory, $input)]);
                break;
            case 'equip':
                $inventory['items'] = $this->equipped($inventory['items'], $this->find($inventory, $input), (bool) ($input['on'] ?? false), $state);
                break;
            case 'unpack':
                $index = $this->find($inventory, $input);
                $contents = $this->entryOf($inventory['items'][$index], $state)?->data['contents'] ?? [];
                if ($contents === []) {
                    $this->fail('item', __('There is nothing to unpack in that item.'));
                }
                if (--$inventory['items'][$index]['count'] === 0) {
                    unset($inventory['items'][$index]);
                }
                foreach ($contents as $content) {
                    $inventory = $this->put($inventory, $content['item']['key'], $content['quantity'] ?? 1);
                }
                break;
            case 'choose':
                $index = $input['choice'] ?? -1;
                $choice = $inventory['choices'][$index] ?? $this->fail('choice', __('That choice was already made.'));
                if (! in_array($input['key'] ?? null, $this->optionsOf($choice, $state), true)) {
                    $this->fail('key', __('Choose one of the items offered.'));
                }
                if (--$inventory['choices'][$index]['count'] <= 0) {
                    unset($inventory['choices'][$index]);
                    $inventory['choices'] = array_values($inventory['choices']);
                }
                $inventory = $this->put($inventory, $this->equipment($state, $input['key'])->key, 1);
                break;
            case 'coins':
                $coin = $input['coin'] ?? null;
                if (! isset(self::COINS[$coin])) {
                    $this->fail('coin', __('Choose a kind of coin.'));
                }
                $inventory['coins'] = $change < 0 ? $this->take($inventory['coins'], -$change, $coin) : [$coin => $inventory['coins'][$coin] + $change] + $inventory['coins'];
                break;
            default:
                $this->fail('action', __('Choose something that can be done here.'));
        }

        if (count($inventory['items']) > self::MAX_ITEMS) {
            $this->fail('item', __('The inventory is full: remove something first.'));
        }
        if (max($inventory['coins']) > self::MAX_COINS) {
            $this->fail('coin', __('That is more coins than anyone can carry.'));
        }
        $inventory['items'] = array_values($inventory['items']);
        $inventory['coins'] = self::ordered($inventory['coins']);

        return $inventory;
    }

    /** What is stored, or the starting gear when nothing has changed yet. */
    private function stored(Character $character, array $state, array $modifiers): array
    {
        if ($character->inventory === null) {
            return $this->starting($state, $modifiers);
        }

        return ['coins' => self::ordered($character->inventory['coins'] ?? [])] + $character->inventory + ['items' => [], 'choices' => [], 'next' => 1];
    }

    /** The gear chosen at creation: every weapon at hand, the best armor and a shield worn. */
    private function starting(array $state, array $modifiers): array
    {
        $inventory = ['items' => [], 'coins' => self::ordered([]), 'choices' => [], 'next' => 1];
        foreach (collect($this->rules->startingGear($state))->flatten(1) as $gear) {
            if ($gear['type'] === 'money') {
                $inventory['coins'][$gear['unit']] += $gear['amount'];
            } elseif ($gear['type'] === 'choice') {
                $inventory['choices'][] = ['from' => $gear['from'], 'count' => $gear['count']];
            } elseif ($gear['key'] !== null) {
                $inventory = $this->put($inventory, $gear['key'], $gear['count']);
            }
        }

        $entries = $this->entries($state['system'], $this->itemKeys($inventory['items']));
        $slot = fn (array $item) => self::slot($entries[$item['key']] ?? null);
        $armor = collect($inventory['items'])->filter(fn ($item) => $slot($item) === 'armor')
            ->sortByDesc(fn ($item) => self::armorValue($entries[$item['key']], $modifiers))->first();
        foreach ($inventory['items'] as $index => $item) {
            $inventory['items'][$index]['equipped'] = in_array($slot($item), ['weapon', 'shield'], true) || $item['id'] === ($armor['id'] ?? null);
        }

        return $inventory;
    }

    /** Add $count of an equipment entry, onto the same item when it's there unchanged. */
    private function put(array $inventory, string $key, int $count): array
    {
        foreach ($inventory['items'] as $index => $item) {
            if ($item['key'] === $key && $item['name'] === null && $item['note'] === null && $item['bonus'] === 0) {
                $inventory['items'][$index]['count'] = min(self::MAX_COUNT, $item['count'] + $count);

                return $inventory;
            }
        }

        return $this->insert($inventory, ['key' => $key, 'count' => min(self::MAX_COUNT, $count)]);
    }

    private function insert(array $inventory, array $item): array
    {
        $inventory['items'][] = $item + ['id' => $inventory['next']++, 'key' => null, 'name' => null, 'note' => null, 'bonus' => 0, 'weight' => null, 'count' => 1, 'equipped' => false];

        return $inventory;
    }

    /** The item with its own name, note, magic bonus, count and (written in by hand) weight. */
    private function edited(array $item, array $input, array $state): array
    {
        $written = $item['key'] === null;
        $name = $this->nameFrom($input);
        if ($written && $name === null) {
            $this->fail('name', __('Give the item a name.'));
        }

        return [
            'name' => $name,
            'note' => $input['note'] ?? null,
            'bonus' => self::slot($this->entryOf($item, $state)) === null ? 0 : min(self::MAX_BONUS, max(0, (int) ($input['bonus'] ?? 0))),
            'weight' => $written ? (float) ($input['weight'] ?? 0) : null,
            'count' => min(self::MAX_COUNT, max(1, (int) ($input['count'] ?? $item['count']))),
        ] + $item;
    }

    /** Equip the item at $index or put it away. Another armor (or shield) comes off for it. */
    private function equipped(array $items, int $index, bool $on, array $state): array
    {
        $entries = $this->entries($state['system'], $this->itemKeys($items));
        $slot = fn (array $item) => $item['key'] === null ? null : self::slot($entries[$item['key']] ?? null);
        $kind = $slot($items[$index]);
        if ($kind === null) {
            $this->fail('item', __('Only weapons, armor and shields can be equipped.'));
        }
        if ($on && $kind !== 'weapon') {
            $items = array_map(fn (array $item) => $slot($item) === $kind ? ['equipped' => false] + $item : $item, $items);
        }
        $items[$index]['equipped'] = $on;

        return $items;
    }

    /**
     * $amount coins of $unit out of the purse: coins of that kind first, then the largest that fit,
     * then one coin is broken and its change comes back.
     */
    private function take(array $coins, int $amount, string $unit): array
    {
        $price = $amount * self::COINS[$unit];
        if ($price > collect($coins)->map(fn ($count, $coin) => $count * self::COINS[$coin])->sum()) {
            $this->fail('coin', __('There aren\'t enough coins for that.'));
        }
        foreach ([$unit, ...array_diff(array_keys(self::COINS), [$unit])] as $coin) {
            $used = min($coins[$coin], intdiv($price, self::COINS[$coin]));
            $coins[$coin] -= $used;
            $price -= $used * self::COINS[$coin];
        }
        if ($price > 0) {
            // Every coin left is worth more than what is owed: break the smallest.
            $broken = array_key_last(array_filter(self::ordered($coins)));
            $coins[$broken]--;
            $change = self::COINS[$broken] - $price;
            foreach (['gp', 'sp', 'cp'] as $coin) {
                $coins[$coin] += intdiv($change, self::COINS[$coin]);
                $change %= self::COINS[$coin];
            }
        }

        return $coins;
    }

    /* ---------- helpers ---------- */

    /** Where an item goes when equipped: `armor`, `shield`, `weapon`, or null when it can't be. */
    private static function slot(?SystemEntry $entry): ?string
    {
        return match (true) {
            isset($entry?->data['armor_class']) => in_array('shields', array_column($entry->data['equipment_categories'] ?? [], 'index'), true) ? 'shield' : 'armor',
            isset($entry?->data['damage']['damage_dice']) => 'weapon',
            default => null,
        };
    }

    /** All of an item's pieces, in pounds. An entry's weight can be for a bundle (20 arrows). */
    private static function weight(array $item, ?SystemEntry $entry): float
    {
        $each = $item['key'] === null ? $item['weight'] : ($entry?->data['weight'] ?? 0) / ($entry?->data['quantity'] ?? 1);

        return round($each * $item['count'], 2);
    }

    private function worn(array $items, string $slot): ?array
    {
        return collect($items)->first(fn (array $item) => $item['equipped'] && $item['slot'] === $slot);
    }

    /** What the class, the background and the player's choices give proficiency with, by key. */
    private function proficiencies(array $state): array
    {
        return [
            ...$this->keys($state['class']->data['proficiencies'] ?? [], ''),
            ...$this->keys($state['background']->data['proficiencies'] ?? [], ''),
            ...Srd5eChoices::proficiencies($state['build']),
        ];
    }

    private function trainedIn(SystemEntry $item, array $trained): bool
    {
        return array_intersect([$item->key, ...array_column($item->data['equipment_categories'] ?? [], 'key')], $trained) !== [];
    }

    private function equipment(array $state, mixed $key): SystemEntry
    {
        return $state['system']->entries()->where('kind', 'equipment')->where('key', (string) $key)->first()
            ?? $this->fail('key', __('Choose an item from this table\'s rules.'));
    }

    private function entryOf(array $item, array $state): ?SystemEntry
    {
        return $item['key'] === null ? null : ($this->entries($state['system'], [$item['key']])[$item['key']] ?? null);
    }

    /** Where the item is in the list. The other person may have just removed it. */
    private function find(array $inventory, array $input): int
    {
        $index = array_search((int) ($input['item'] ?? 0), array_column($inventory['items'], 'id'), true);

        return $index === false ? $this->fail('item', __('That item isn\'t in the inventory anymore.')) : $index;
    }

    private function nameFrom(array $input): ?string
    {
        $name = trim((string) ($input['name'] ?? ''));

        return $name === '' ? null : $name;
    }

    /** @return list<string> */
    private function itemKeys(array $items): array
    {
        return array_values(array_unique(array_filter(array_column($items, 'key'))));
    }

    /** Every kind of coin, the most valuable first. */
    private static function ordered(array $coins): array
    {
        return array_map(fn (string $coin) => (int) ($coins[$coin] ?? 0), array_combine(array_keys(self::COINS), array_keys(self::COINS)));
    }
}
