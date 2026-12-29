<?php

namespace App\Characters\Srd5e;

use App\Models\Character;
use App\Models\RuleSystem;
use App\Models\SystemEntry;

/**
 * What a character's magic items change on its sheet, by the SRD 5.2.1 rules: ability scores,
 * Armor Class, saving throws, checks and spells. The items themselves are in the inventory (see
 * Srd5eInventory); the numbers come from their entries' `effects`, which only hold what lasts for
 * as long as the item is worn or held. Charges, potions and what depends on the moment are left to
 * the table.
 *
 * An item that needs Attunement does nothing magical without it. One made from a weapon or armor
 * must be equipped too; for any other, being attuned to it stands for wearing or holding it.
 */
class Srd5eMagicItems
{
    use ReadsEntries;

    public const KIND = 'magic-item';

    /** How many items a creature can be attuned to at once. */
    private const ATTUNEMENTS = 3;

    /** The Thief's "You can attune to up to four magic items at once". */
    private const USE_MAGIC_DEVICE = 'feature.thief-use-magic-device';

    /** An item that adds to a score stops here; one that sets a score doesn't. */
    private const MAX_RAISED = 20;

    public static function isMagic(?string $key): bool
    {
        return $key !== null && str_starts_with($key, self::KIND.'.');
    }

    /** @param  list<string>  $features  the keys of the character's features */
    public static function attunements(array $features): int
    {
        return self::ATTUNEMENTS + (in_array(self::USE_MAGIC_DEVICE, $features, true) ? 1 : 0);
    }

    /** Whether an item's magic works for its owner: attuned to, if it asks for that. */
    public static function works(array $item, ?SystemEntry $magic): bool
    {
        return empty($magic?->data['attunement']) || ! empty($item['attuned']);
    }

    /**
     * The items in use that change numbers, with what they change.
     *
     * @return list<array{key: string, effects: array<string, mixed>}>
     */
    public function inUse(Character $character, RuleSystem $system): array
    {
        $items = array_filter($character->inventory['items'] ?? [], fn (array $item) => self::isMagic($item['key'] ?? null));
        $entries = $this->entries($system, array_unique(array_column($items, 'key')));

        $inUse = [];
        foreach ($items as $item) {
            $magic = $entries[$item['key']] ?? null;
            $equipped = empty($magic?->data['bases']) || $item['equipped'];
            if (isset($magic?->data['effects']) && $equipped && self::works($item, $magic)) {
                $inUse[$item['key']] = ['key' => $item['key'], 'effects' => $magic->data['effects']];
            }
        }

        // By key: a second copy of the same item adds nothing.
        return array_values($inUse);
    }

    /**
     * Ability scores with the items' changes, and the item behind each one that changed.
     *
     * @param  array<string, int>  $scores
     * @param  list<array{key: string, effects: array<string, mixed>}>  $inUse
     * @return array{scores: array<string, int>, from: array<string, string>}
     */
    public static function scores(array $scores, array $inUse): array
    {
        $from = [];
        // First what adds, then what sets: a belt's 21 stands whatever else is worn.
        foreach (['raise', 'set'] as $effect) {
            foreach ($inUse as $item) {
                foreach ($item['effects'][$effect] ?? [] as $ability => $value) {
                    $score = $effect === 'set' ? $value : min(self::MAX_RAISED, $scores[$ability] + $value);
                    if ($score > $scores[$ability]) {
                        $scores[$ability] = $score;
                        $from[$ability] = $item['key'];
                    }
                }
            }
        }

        return ['scores' => $scores, 'from' => $from];
    }

    /** What the items in use add up to for one effect: `ac`, `saves`, `checks`, `spell_attack`... */
    public static function total(array $inUse, string $effect): int
    {
        return array_sum(array_map(fn (array $item) => $item['effects'][$effect] ?? 0, $inUse));
    }

    /**
     * The items in use that have any of $effects.
     *
     * @return list<string>
     */
    public static function with(array $inUse, string ...$effects): array
    {
        return array_column(array_filter($inUse, fn (array $item) => array_intersect_key($item['effects'], array_flip($effects)) !== []), 'key');
    }
}
