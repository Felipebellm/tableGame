<?php

namespace App\Characters\Srd5e;

/**
 * How fast a character moves, by the SRD 5.2.1 rules: the species' Speed, what the lineage and the
 * class add to it, and less for armor too heavy to handle. Some features only count without
 * certain armor, so it follows what is equipped (see Srd5eInventory).
 *
 * What changes it for a while is up to the table: spells, Large Form, Dragon Wings, Exhaustion,
 * conditions, and carrying too much.
 */
class Srd5eSpeed
{
    /** Traits that set the Speed to a number of feet. */
    public const SETS = ['trait.wood-elf-speed-increase' => 35];

    /**
     * Features that add to it: `feet`, or `row`, that column of the class table. `without` is what
     * can't be worn for it to count: armor of a category, or a shield.
     */
    public const ADDS = [
        'feature.barbarian-fast-movement' => ['feet' => 10, 'without' => ['heavy']],
        'feature.monk-unarmored-movement' => ['row' => 'unarmored_movement_bonus', 'without' => ['light', 'medium', 'heavy', 'shield']],
        'feature.ranger-roving' => ['feet' => 10, 'without' => ['heavy']],
    ];

    /** What gives a Climb or a Swim Speed; each is equal to the Speed. */
    public const SPECIAL = [
        'climb' => ['feature.ranger-roving', 'feature.thief-second-story-work'],
        'swim' => ['feature.ranger-roving', 'invocation.gift-of-the-depths'],
    ];

    /** Used for a species that doesn't say. */
    private const USUAL = 30;

    /**
     * The sheet's part: the Speed, what raised it and by how many feet, what the armor or shield
     * worn cancels, what heavy armor takes away, and the special speeds.
     *
     * @param  array<string, mixed>  $row  the class table's row for the character's level
     * @param  list<string>  $features  the keys of the character's features, traits and feats
     * @param  list<string>  $worn  `light`, `medium` or `heavy` for the armor, and `shield`
     * @return array{speed: int, speed_bonuses: list<array{key: string, feet: int}>, speed_lost: list<string>, speed_penalty: int, special_speeds: array{climb: ?int, swim: ?int}}
     */
    public static function sheet(?int $species, array $row, array $features, array $worn, int $penalty): array
    {
        $speed = $species ?? self::USUAL;
        $bonuses = [];
        $lost = [];
        foreach (self::SETS as $key => $feet) {
            if (in_array($key, $features, true) && $feet > $speed) {
                $bonuses[] = ['key' => $key, 'feet' => $feet - $speed];
            }
        }
        foreach (self::ADDS as $key => $rule) {
            $feet = $rule['feet'] ?? (int) ($row['class_specific'][$rule['row']] ?? 0);
            if (! in_array($key, $features, true) || $feet === 0) {
                continue;
            }
            if (array_intersect($rule['without'], $worn) === []) {
                $bonuses[] = ['key' => $key, 'feet' => $feet];
            } else {
                $lost[] = $key;
            }
        }
        $speed += array_sum(array_column($bonuses, 'feet')) - $penalty;

        return [
            'speed' => $speed,
            'speed_bonuses' => $bonuses,
            'speed_lost' => $lost,
            'speed_penalty' => $penalty,
            'special_speeds' => array_map(fn (array $keys) => array_intersect($keys, $features) === [] ? null : $speed, self::SPECIAL),
        ];
    }
}
