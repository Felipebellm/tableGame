<?php

namespace App\Characters\Srd5e;

use App\Models\Character;

/**
 * What changes during play, by the SRD 5.2.1 rules: hit points and temporary ones, death saves,
 * Hit Dice, spell slots, features with limited uses, conditions, Exhaustion, Heroic Inspiration,
 * and what a Short and a Long Rest give back. Casting a spell, which spends some of these, is in
 * Srd5eCasting; the spell being concentrated on, in Srd5eConcentration.
 *
 * The player and the game master both change it, one small action at a time, so two people acting
 * at once don't undo each other. `Character::play` holds what is spent (see `stored`); what is
 * left follows from the character's level and choices.
 *
 * What a feature does is up to the table: this counts its uses. Features that give something back
 * in their own way (Arcane Recovery, Magical Cunning, Font of Magic) are marked as used here and
 * the slots or points given back by hand.
 *
 * Not yet: slots above the table's number (a Sorcerer's from Sorcery Points).
 */
class Srd5ePlay
{
    use ReadsEntries;

    public const ACTIONS = [
        'damage', 'heal', 'temporary', 'death-save', 'stabilize', 'revive', 'roll-hit-die', 'hit-dice',
        'slot', 'use', 'condition', 'exhaustion', 'inspiration', 'short-rest', 'long-rest',
        'cast', 'concentrate', 'end-concentration', 'concentration-save',
    ];

    /** This many death saves of a kind settle it; this much Exhaustion kills. */
    private const DEATH_SAVES = 3;

    private const MAX_EXHAUSTION = 6;

    public const EXHAUSTION = 'condition.exhaustion';

    /**
     * Features, traits and feats with limited uses; the ones that cast a spell the player picked
     * (Mystic Arcanum, Signature Spells) are counted by spell, in `uses`. `max` is a number, or:
     * - row: that column of the class table (the sheet then calls it by the column's name);
     * - ability: that ability's modifier, at least 1;
     * - levels: the number reached at each level;
     * - per_level: that many for each level;
     * - proficiency: the proficiency bonus.
     * A Long Rest gives every use back; `short` says what a Short Rest does: a number, or 'all'.
     */
    private const USES = [
        'feature.barbarian-rage' => ['max' => ['row' => 'rage_count'], 'short' => 1],
        'feature.barbarian-persistent-rage' => ['max' => 1],
        'feature.berserker-intimidating-presence' => ['max' => 1],
        'feature.bard-bardic-inspiration' => ['max' => ['ability' => 'cha']],
        'feature.cleric-channel-divinity' => ['max' => ['row' => 'channel_divinity_charges'], 'short' => 1],
        'feature.cleric-divine-intervention' => ['max' => 1],
        'feature.druid-wild-shape' => ['max' => ['row' => 'wild_shape_uses'], 'short' => 1],
        'feature.druid-wild-resurgence' => ['max' => 1],
        'feature.druid-archdruid' => ['max' => 1],
        // One Circle Spell without a slot, and slots back after a Short Rest: once each.
        'feature.land-natural-recovery' => ['max' => 2],
        'feature.fighter-second-wind' => ['max' => ['row' => 'second_wind_uses'], 'short' => 1],
        'feature.fighter-action-surge' => ['max' => ['levels' => [2 => 1, 17 => 2]], 'short' => 'all'],
        'feature.fighter-indomitable' => ['max' => ['levels' => [9 => 1, 13 => 2, 17 => 3]]],
        'feature.monk-monks-focus' => ['max' => ['row' => 'focus_points'], 'short' => 'all'],
        'feature.monk-uncanny-metabolism' => ['max' => 1],
        'feature.open-hand-wholeness-of-body' => ['max' => ['ability' => 'wis']],
        'feature.paladin-lay-on-hands' => ['max' => ['per_level' => 5]],
        'feature.paladin-paladins-smite' => ['max' => 1],
        'feature.paladin-channel-divinity' => ['max' => ['row' => 'channel_divinity_charges'], 'short' => 1],
        'feature.paladin-faithful-steed' => ['max' => 1],
        'feature.devotion-holy-nimbus' => ['max' => 1],
        'feature.ranger-favored-enemy' => ['max' => ['row' => 'favored_enemies']],
        'feature.ranger-tireless' => ['max' => ['ability' => 'wis']],
        'feature.ranger-natures-veil' => ['max' => ['ability' => 'wis']],
        'feature.rogue-stroke-of-luck' => ['max' => 1, 'short' => 'all'],
        'feature.sorcerer-innate-sorcery' => ['max' => 2],
        'feature.sorcerer-font-of-magic' => ['max' => ['row' => 'sorcery_points']],
        'feature.sorcerer-sorcerous-restoration' => ['max' => 1],
        'feature.draconic-sorcery-dragon-wings' => ['max' => 1],
        'feature.draconic-sorcery-dragon-companion' => ['max' => 1],
        'feature.warlock-magical-cunning' => ['max' => 1],
        'feature.warlock-contact-patron' => ['max' => 1],
        'feature.fiend-patron-dark-ones-own-luck' => ['max' => ['ability' => 'cha']],
        'feature.fiend-patron-hurl-through-hell' => ['max' => 1],
        'feature.wizard-arcane-recovery' => ['max' => 1],

        'trait.adrenaline-rush' => ['max' => 'proficiency', 'short' => 'all'],
        'trait.relentless-endurance' => ['max' => 1],
        'trait.stonecunning' => ['max' => 'proficiency'],
        'trait.draconic-breath-weapon-acid' => ['max' => 'proficiency'],
        'trait.draconic-breath-weapon-cold' => ['max' => 'proficiency'],
        'trait.draconic-breath-weapon-fire' => ['max' => 'proficiency'],
        'trait.draconic-breath-weapon-lightning' => ['max' => 'proficiency'],
        'trait.draconic-breath-weapon-poison' => ['max' => 'proficiency'],
        'trait.draconic-flight' => ['max' => ['levels' => [5 => 1]]],
        'trait.giant-ancestry-clouds-jaunt' => ['max' => 'proficiency'],
        'trait.giant-ancestry-fires-burn' => ['max' => 'proficiency'],
        'trait.giant-ancestry-frosts-chill' => ['max' => 'proficiency'],
        'trait.giant-ancestry-hills-tumble' => ['max' => 'proficiency'],
        'trait.giant-ancestry-stones-endurance' => ['max' => 'proficiency'],
        'trait.giant-ancestry-storms-thunder' => ['max' => 'proficiency'],
        'trait.large-form' => ['max' => ['levels' => [5 => 1]]],

        'feat.boon-of-fate' => ['max' => 1, 'short' => 'all'],
    ];

    /** Features that change what a rest gives back. */
    private const FONT_OF_INSPIRATION = 'feature.bard-font-of-inspiration';

    private const PACT_MAGIC = 'feature.warlock-pact-magic';

    /** Defy Death: Advantage on death saves, and a roll this high counts as a 20. */
    private const SURVIVOR = 'feature.champion-survivor';

    private const DEFY_DEATH_FROM = 18;

    private const TIRELESS = 'feature.ranger-tireless';

    private const RESOURCEFUL = 'trait.resourceful';

    private Srd5eConcentration $concentration;

    private Srd5eCasting $casting;

    public function __construct(private Srd5eRules $rules)
    {
        $this->concentration = new Srd5eConcentration($rules);
        $this->casting = new Srd5eCasting($this->concentration);
    }

    /** What is stored, with every field present: hit points and dice lost, slots and uses spent. */
    public static function stored(Character $character): array
    {
        return ($character->play ?? []) + [
            'lost' => 0,
            'temporary' => 0,
            'hit_dice' => 0,
            'saves' => ['successes' => 0, 'failures' => 0],
            'stable' => false,
            'dead' => false,
            'slots' => [],
            'uses' => [],
            'conditions' => [],
            'exhaustion' => 0,
            'inspiration' => false,
            // The spell held, or null (see Srd5eConcentration).
            'concentration' => null,
        ];
    }

    /** What Exhaustion takes from every d20 roll: 2 for each level. */
    public static function exhaustionPenalty(array $play): int
    {
        return -2 * $play['exhaustion'];
    }

    /** What the whole table sees in the party list: hit points, state and conditions. */
    public function vitals(Character $character): array
    {
        $play = self::stored($character);
        $max = $this->rules->hitPoints($this->rules->state($character))['max'];
        $current = max(0, $max - $play['lost']);

        return [
            'hit_points' => ['current' => $current, 'max' => $max, 'temporary' => $play['temporary']],
            // up, down (rolling death saves), stable or dead.
            'state' => match (true) {
                $play['dead'] => 'dead',
                $current > 0 => 'up',
                $play['stable'] => 'stable',
                default => 'down',
            },
            'conditions' => $play['conditions'],
            'exhaustion' => $play['exhaustion'],
        ];
    }

    /**
     * The play part of the sheet: what is left of everything.
     *
     * @param  array|null  $spells  the sheet's spells, for the ones cast without a slot
     */
    public function sheet(Character $character, array $state, ?array $spells): array
    {
        $play = self::stored($character);
        $vitals = $this->vitals($character);
        $slots = $this->slots($state, $play);
        $uses = $this->uses($state, $play, $spells);
        $known = $this->casting->known($state, $spells);

        return [
            ...$vitals,
            'death_saves' => $play['saves'],
            'defy_death' => $this->defiesDeath($state) ? self::SURVIVOR : null,
            'hit_dice' => ['die' => $this->hitDie($state), 'max' => $state['level'], 'left' => max(0, $state['level'] - $play['hit_dice'])],
            'slots' => $slots,
            'uses' => $uses,
            // Every spell that can be cast, by key, with the ways to cast it now.
            'casting' => (object) $this->casting->sheet($known, $slots, $uses),
            'inspiration' => $play['inspiration'],
            'concentration' => $this->concentration->sheet($state, $play, $vitals['hit_points']['max'], $spells === null ? null : $known),
            'condition_options' => $this->conditions($state),
        ];
    }

    /**
     * Do one thing and return what to store, and the dice when some were rolled here.
     *
     * @return array{play: array<string, mixed>, result: ?array<string, mixed>}
     */
    public function apply(Character $character, array $input): array
    {
        $state = $this->rules->state($character);
        $play = self::stored($character);
        $max = $this->rules->hitPoints($state)['max'];
        // A level's choices can have changed the maximum since the hit points were lost.
        $play['lost'] = min($play['lost'], $max);
        $amount = max(0, (int) ($input['amount'] ?? 0));
        $change = (int) ($input['change'] ?? 0);
        $result = null;

        switch ($input['action']) {
            case 'damage':
                $play = $this->concentration->damaged($state, $this->damage($play, $max, $amount, (bool) ($input['critical'] ?? false)), $amount);
                break;
            case 'heal':
                $this->ensureAlive($play);
                $play = $this->heal($play, $amount);
                break;
            case 'temporary':
                $this->ensureAlive($play);
                // They don't add up: the player keeps the old ones or takes the new.
                $play['temporary'] = $amount;
                break;
            case 'death-save':
                [$play, $result] = $this->deathSave($state, $play, $max, $input['outcome'] ?? null);
                break;
            case 'stabilize':
                $this->ensureDown($play, $max);
                $play = self::settled($play, stable: true);
                break;
            case 'revive':
                if (! $play['dead']) {
                    $this->fail('action', __('This character isn\'t dead.'));
                }
                $play = ['dead' => false, 'lost' => $max - 1, 'exhaustion' => min($play['exhaustion'], self::MAX_EXHAUSTION - 1)] + self::settled($play);
                break;
            case 'roll-hit-die':
                [$play, $result] = $this->rollHitDie($state, $play, $max);
                break;
            case 'hit-dice':
                $play['hit_dice'] = self::spend($play['hit_dice'], $change, $state['level']);
                break;
            case 'slot':
                $level = (string) ($input['level'] ?? '');
                $slots = array_column($this->slots($state, $play), 'max', 'level');
                if (! isset($slots[$level])) {
                    $this->fail('level', __('This character has no spell slots of that level.'));
                }
                $play['slots'][$level] = self::spend($play['slots'][$level] ?? 0, $change, $slots[$level]);
                break;
            case 'use':
                $use = collect($this->uses($state, $play))->firstWhere('id', $input['use'] ?? null);
                if ($use === null) {
                    $this->fail('use', __('This character doesn\'t have that feature.'));
                }
                $play['uses'][$use['id']] = self::spend($play['uses'][$use['id']] ?? 0, $change, $use['max']);
                break;
            case 'condition':
                $key = $input['condition'] ?? null;
                if (! in_array($key, $this->conditions($state), true)) {
                    $this->fail('condition', __('Choose one of the conditions.'));
                }
                $others = array_diff($play['conditions'], [$key]);
                $play['conditions'] = array_values(($input['on'] ?? false) ? [...$others, $key] : $others);
                sort($play['conditions']);
                break;
            case 'exhaustion':
                $play['exhaustion'] = min(self::MAX_EXHAUSTION, max(0, $play['exhaustion'] + $change));
                if ($play['exhaustion'] === self::MAX_EXHAUSTION) {
                    $play = $this->dies($play, $max);
                }
                break;
            case 'inspiration':
                $play['inspiration'] = (bool) ($input['on'] ?? false);
                break;
            case 'short-rest':
            case 'long-rest':
                $this->ensureCanRest($play, $max);
                $play = $input['action'] === 'long-rest' ? $this->longRest($state, $play) : $this->shortRest($state, $play);
                break;
            case 'cast':
                $spells = $this->spells($state);
                [$play, $result] = $this->casting->cast($state, $play, $max, $this->casting->known($state, $spells), $this->slots($state, $play), $this->uses($state, $play, $spells), $input);
                break;
            case 'concentrate':
                $play = $this->concentration->start($state, $play, $max, $input['spell'] ?? null, (bool) ($input['extended'] ?? false));
                break;
            case 'end-concentration':
                $play = $this->concentration->end($play);
                break;
            case 'concentration-save':
                [$play, $result] = $this->concentration->save($state, $play, $input['outcome'] ?? null, (bool) ($input['advantage'] ?? false));
                break;
            default:
                $this->fail('action', __('Choose something that can be done here.'));
        }
        [$play, $ended] = $this->concentration->settle($state, $play, $input, $max);
        $result ??= $ended;

        // Only what is spent is worth keeping.
        $play['slots'] = array_filter($play['slots']);
        $play['uses'] = array_filter($play['uses']);

        return ['play' => $play, 'result' => $result];
    }

    /* ---------- hit points ---------- */

    /** Temporary hit points go first. At 0, what is left over can kill; more damage there fails death saves. */
    private function damage(array $play, int $max, int $amount, bool $critical): array
    {
        $this->ensureAlive($play);
        $absorbed = min($play['temporary'], $amount);
        $play['temporary'] -= $absorbed;
        $amount -= $absorbed;
        if ($amount === 0) {
            return $play;
        }

        $current = $max - $play['lost'];
        if ($current === 0) {
            if ($amount >= $max) {
                return $this->dies($play, $max);
            }
            $play['stable'] = false;

            return $this->failSaves($play, $max, $critical ? 2 : 1);
        }

        $play['lost'] = min($max, $play['lost'] + $amount);
        if ($amount - $current >= $max) {
            return $this->dies($play, $max);
        }

        return self::settled($play);
    }

    private function heal(array $play, int $amount): array
    {
        if ($amount === 0) {
            return $play;
        }
        $play['lost'] = max(0, $play['lost'] - $amount);

        return self::settled($play);
    }

    /** @return array{0: array, 1: ?array} the play after a death save, and the d20 when rolled here */
    private function deathSave(array $state, array $play, int $max, mixed $outcome): array
    {
        $this->ensureDown($play, $max);
        $result = null;
        if ($outcome === 'roll') {
            $defies = $this->defiesDeath($state);
            ['rolls' => $rolls, 'rerolled' => $rerolled] = $this->rules->d20($state, $defies);
            // A death save is a saving throw: a Ring of Protection counts.
            $modifier = self::exhaustionPenalty($play) + Srd5eMagicItems::total($state['magic'], 'saves');
            $outcome = self::deathSaveOutcome($rolls, $modifier, $defies);
            $result = [
                'kind' => 'death-save', 'outcome' => $outcome, 'roll' => max($rolls), 'rolls' => $rolls, 'rerolled' => $rerolled,
                'modifier' => $modifier, 'total' => max($rolls) + $modifier,
                // What the modifier comes from.
                'modifier_from' => [...($play['exhaustion'] > 0 ? [self::EXHAUSTION] : []), ...Srd5eMagicItems::with($state['magic'], 'saves')],
            ];
            if ($outcome === 'up') {
                return [$this->heal($play, 1), $result];
            }
            if ($outcome === 'two-failures') {
                return [$this->failSaves($play, $max, 2), $result];
            }
        }
        if ($outcome === 'failure') {
            return [$this->failSaves($play, $max, 1), $result];
        }
        if ($outcome !== 'success') {
            $this->fail('outcome', __('A death save succeeds or fails.'));
        }
        $play['saves']['successes']++;

        return [$play['saves']['successes'] >= self::DEATH_SAVES ? self::settled($play, stable: true) : $play, $result];
    }

    private function defiesDeath(array $state): bool
    {
        return in_array(self::SURVIVOR, array_column($state['features'], 'key'), true);
    }

    /**
     * How a death save goes. A 20 and a 1 are what the die itself shows, whatever is taken from it;
     * for a Champion's Defy Death an 18 or 19 counts as a 20.
     *
     * @param  list<int>  $rolls  two with Advantage
     * @return string up, success, failure or two-failures
     */
    public static function deathSaveOutcome(array $rolls, int $modifier, bool $defiesDeath): string
    {
        $roll = max($rolls);

        return match (true) {
            $roll >= ($defiesDeath ? self::DEFY_DEATH_FROM : 20) => 'up',
            $roll === 1 => 'two-failures',
            $roll + $modifier >= 10 => 'success',
            default => 'failure',
        };
    }

    private function failSaves(array $play, int $max, int $count): array
    {
        $play['saves']['failures'] = min(self::DEATH_SAVES, $play['saves']['failures'] + $count);

        return $play['saves']['failures'] >= self::DEATH_SAVES ? $this->dies($play, $max) : $play;
    }

    /** The death saves start over: the character is up again, stable, or has just dropped. */
    private static function settled(array $play, bool $stable = false): array
    {
        return ['saves' => ['successes' => 0, 'failures' => 0], 'stable' => $stable] + $play;
    }

    private function dies(array $play, int $max): array
    {
        return ['dead' => true, 'lost' => $max, 'temporary' => 0] + self::settled($play);
    }

    /** @return array{0: array, 1: array} */
    private function rollHitDie(array $state, array $play, int $max): array
    {
        $this->ensureCanRest($play, $max);
        if ($play['hit_dice'] >= $state['level']) {
            $this->fail('action', __('No Hit Dice are left: a Long Rest gives them back.'));
        }
        if ($play['lost'] === 0) {
            $this->fail('action', __('No Hit Points are missing.'));
        }
        $die = $this->hitDie($state);
        $roll = random_int(1, $die);
        $modifier = Srd5eRules::modifier($state['scores']['con']);
        $gain = min($play['lost'], max(1, $roll + $modifier));
        $play['hit_dice']++;

        return [$this->heal($play, $gain), ['kind' => 'hit-die', 'die' => $die, 'roll' => $roll, 'modifier' => $modifier, 'gain' => $gain]];
    }

    private function hitDie(array $state): int
    {
        return $state['class']->data['hit_die'] ?? 8;
    }

    /* ---------- rests ---------- */

    private function shortRest(array $state, array $play): array
    {
        foreach ($this->uses($state, $play) as $use) {
            $spent = $play['uses'][$use['id']] ?? 0;
            if ($use['short'] !== null && $spent > 0) {
                $play['uses'][$use['id']] = $use['short'] === 'all' ? 0 : max(0, $spent - $use['short']);
            }
        }
        $features = array_column($state['features'], 'key');
        if (in_array(self::PACT_MAGIC, $features, true)) {
            $play['slots'] = [];
        }
        if (in_array(self::TIRELESS, $features, true)) {
            $play['exhaustion'] = max(0, $play['exhaustion'] - 1);
        }

        return $play;
    }

    /** Everything back and one level of Exhaustion gone. Conditions stay: what caused them decides. */
    private function longRest(array $state, array $play): array
    {
        return [
            'lost' => 0,
            'temporary' => 0,
            'hit_dice' => 0,
            'slots' => [],
            'uses' => [],
            'exhaustion' => max(0, $play['exhaustion'] - 1),
            'inspiration' => $play['inspiration'] || in_array(self::RESOURCEFUL, $this->traits($state), true),
        ] + self::settled($play);
    }

    /* ---------- slots, uses, conditions ---------- */

    /** @return list<array{level: int, max: int, left: int, short: bool}> `short`: a Short Rest gives them back */
    private function slots(array $state, array $play): array
    {
        $short = in_array(self::PACT_MAGIC, array_column($state['features'], 'key'), true);
        $slots = [];
        foreach (Srd5eRules::slots($this->rules->row($state['class'], $state['level'])) as $level => $max) {
            $slots[] = ['level' => (int) $level, 'max' => $max, 'left' => max(0, $max - ($play['slots'][$level] ?? 0)), 'short' => $short];
        }

        return $slots;
    }

    /**
     * Everything with limited uses: features, traits, feats, and spells cast without a slot.
     * `resource` is the class table's name for it, when it has one.
     *
     * @return list<array{id: string, key: string, resource: ?string, kind: string, max: int, left: int, short: int|string|null}>
     */
    private function uses(array $state, array $play, ?array $spells = null): array
    {
        $row = $this->rules->row($state['class'], $state['level']);
        $proficiency = $row['prof_bonus'] ?? 2;
        $modifiers = array_map(fn (int $score) => Srd5eRules::modifier($score), $state['scores']);
        $features = array_column($state['features'], 'key');

        $uses = [];
        foreach (array_unique([...$features, ...$this->traits($state), ...array_column($state['feats'], 'key')]) as $key) {
            $rule = self::USES[$key] ?? null;
            if ($rule === null) {
                continue;
            }
            $max = $rule['max'];
            $uses[] = ['id' => $key, 'key' => $key, 'resource' => $max['row'] ?? null, 'kind' => 'feature', 'short' => $rule['short'] ?? null, 'max' => match (true) {
                is_int($max) => $max,
                $max === 'proficiency' => $proficiency,
                isset($max['row']) => (int) ($row['class_specific'][$max['row']] ?? 0),
                isset($max['ability']) => max(1, $modifiers[$max['ability']]),
                isset($max['per_level']) => $max['per_level'] * $state['level'],
                default => (int) collect($max['levels'])->filter(fn ($count, $level) => $level <= $state['level'])->max(),
            }];
        }
        if (in_array(self::FONT_OF_INSPIRATION, $features, true)) {
            $uses = array_map(fn ($use) => $use['key'] === 'feature.bard-bardic-inspiration' ? ['short' => 'all'] + $use : $use, $uses);
        }

        $spells ??= $this->spells($state);
        $free = [];
        foreach ($spells['species']['spells'] ?? [] as $spell) {
            $free["species:{$spell['key']}"] = [$spell['key'], $spell['uses']];
        }
        foreach ($spells['initiate'] ?? [] as $feat) {
            if ($feat['spell'] !== null) {
                $free["initiate-{$feat['source']}:{$feat['spell']}"] = [$feat['spell'], 1];
            }
        }
        foreach ($spells['invocations'] ?? [] as $spell) {
            if ($spell['uses'] === 'once') {
                $free["invocation:{$spell['key']}"] = [$spell['key'], 1];
            }
        }
        foreach ($spells['picks'] ?? [] as $pick) {
            foreach (in_array($pick['cast'], ['once', 'rest'], true) ? $pick['spells'] : [] as $spell) {
                $free["{$pick['id']}:{$spell}"] = [$spell, 1, $pick['cast'] === 'rest' ? 'all' : null];
            }
        }
        foreach ($free as $id => $spell) {
            $uses[] = ['id' => $id, 'key' => $spell[0], 'resource' => null, 'kind' => 'spell', 'short' => $spell[2] ?? null, 'max' => $spell[1]];
        }

        return array_values(array_map(fn ($use) => $use + ['left' => max(0, $use['max'] - ($play['uses'][$use['id']] ?? 0))],
            array_filter($uses, fn ($use) => $use['max'] > 0)));
    }

    /** The sheet's spells, null without any. */
    private function spells(array $state): ?array
    {
        return (new Srd5eSpells($this->rules))->sheet($state, array_map(fn (int $score) => Srd5eRules::modifier($score), $state['scores']),
            $this->rules->row($state['class'], $state['level'])['prof_bonus'] ?? 2);
    }

    /** The species' and lineage's traits, by key. */
    private function traits(array $state): array
    {
        return array_column([
            ...$this->rules->traits($state['species'], $state['level'], 'species'),
            ...($state['subspecies'] ? $this->rules->traits($state['subspecies'], $state['level'], 'subspecies') : []),
        ], 'key');
    }

    /** The conditions to pick from: all but Exhaustion, which has levels. */
    private function conditions(array $state): array
    {
        return $state['system']->entries()->where('kind', 'condition')->where('key', '!=', self::EXHAUSTION)->orderBy('key')->pluck('key')->all();
    }

    /** What is spent after giving back $change (or spending, when negative), from none to all. */
    private static function spend(int $spent, int $change, int $max): int
    {
        return min($max, max(0, min($spent, $max) - $change));
    }

    /* ---------- what can't be done now ---------- */

    private function ensureAlive(array $play): void
    {
        if ($play['dead']) {
            $this->fail('action', __('This character is dead: bring them back first.'));
        }
    }

    private function ensureDown(array $play, int $max): void
    {
        $this->ensureAlive($play);
        if ($play['lost'] < $max || $play['stable']) {
            $this->fail('action', __('Death saves are for a dying character, at 0 Hit Points.'));
        }
    }

    private function ensureCanRest(array $play, int $max): void
    {
        $this->ensureAlive($play);
        if ($play['lost'] >= $max) {
            $this->fail('action', __('Resting takes at least 1 Hit Point.'));
        }
    }
}
