<?php

namespace App\Characters\Srd5e;

use App\Characters\CharacterRules;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\SystemEntry;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

/**
 * Character creation and the character sheet by the SRD 5.2.1 (2024) rules, for Fantasia 5E.
 *
 * A new character is level 1: a class, a species (and its lineage when it has them), a
 * background, six ability scores (standard array, point buy or 4d6 drop the lowest) raised by
 * the background, the class's skill choices and one starting-gear option from the class and
 * from the background. Each level after that (see Srd5eLevelUp) adds hit points and, at some
 * levels, a subclass, a feat or a fighting style. Everything else on the sheet follows from
 * those choices, from the ones inside features and traits (see Srd5eChoices) and from the spells
 * chosen on top (see Srd5eSpells). What changes during play, such as hit points and spell slots, is
 * in Srd5ePlay; what the character carries, and the Armor Class and attacks from it, in
 * Srd5eInventory; what its magic items change, in Srd5eMagicItems; how fast it moves, in Srd5eSpeed.
 */
class Srd5eRules implements CharacterRules
{
    use ReadsEntries;

    public const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

    public const METHODS = ['standard', 'point-buy', 'roll'];

    public const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

    /** What each score costs in a point buy, and the points there are to spend. */
    public const POINT_BUY_COST = [8 => 0, 9 => 1, 10 => 2, 11 => 3, 12 => 4, 13 => 5, 14 => 7, 15 => 9];

    public const POINT_BUY_BUDGET = 27;

    public const MAX_SCORE = 20;

    /** Features that add saving throw proficiencies, and the one that adds Charisma to every save. */
    public const SAVE_FEATURES = [
        'feature.monk-disciplined-survivor' => self::ABILITIES,
        'feature.rogue-slippery-mind' => ['wis', 'cha'],
    ];

    public const AURA_OF_PROTECTION = 'feature.paladin-aura-of-protection';

    /** Features that raise ability scores on their own: which, by how much, and how high at most. */
    public const FEATURE_INCREASES = [
        'feature.barbarian-primal-champion' => ['abilities' => ['str', 'con'], 'amount' => 4, 'max' => 25],
        'feature.monk-body-and-mind' => ['abilities' => ['dex', 'wis'], 'amount' => 4, 'max' => 25],
    ];

    /** A Halfling's: a 1 on the d20 is rolled again. */
    public const LUCK = 'trait.luck';

    /** Rolled scores wait this long (seconds) for the character to be created. */
    private const ROLL_TTL = 86400;

    public static function supports(RuleSystem $system): bool
    {
        return $system->slug === 'fantasia-5e';
    }

    public function build(GameTable $table, User $user, array $input): array
    {
        $system = $table->system;

        $class = $this->choose($system, $input['class'] ?? null, 'class', 'class', __('Choose one of the classes.'));
        $species = $this->choose($system, $input['species'] ?? null, 'species', 'species', __('Choose one of the species.'));
        $background = $this->choose($system, $input['background'] ?? null, 'background', 'background', __('Choose one of the backgrounds.'));

        $lineages = $system->entries()->where('parent_id', $species->id)->where('kind', 'subspecies')->pluck('key')->all();
        $subspecies = $input['subspecies'] ?? null;
        if ($lineages !== [] && ! in_array($subspecies, $lineages, true)) {
            $this->fail('subspecies', __('Choose one of this species\' lineages.'));
        }
        if ($lineages === []) {
            $subspecies = null;
        }

        $sizes = array_column($species->data['size_options']['from']['options'] ?? [], 'size');
        $size = $sizes === [] ? ($species->data['size'] ?? null) : ($input['size'] ?? null);
        if ($sizes !== [] && ! in_array($size, $sizes, true)) {
            $this->fail('size', __('Choose a size for this species.'));
        }

        [$base, $rolls] = $this->checkScores($table, $user, $input['ability_method'] ?? null, $input['abilities'] ?? []);
        $bonus = $this->checkBonus($background, $input['background_bonus'] ?? [], $base);
        $skills = $this->checkSkills($class, $background, $input['skills'] ?? []);

        $equipment = [
            'class' => $this->checkOption($class->data['starting_equipment_options'][0] ?? null, $input['class_equipment'] ?? null, 'class_equipment'),
            'background' => $this->checkOption($background->data['equipment_options'][0] ?? null, $input['background_equipment'] ?? null, 'background_equipment'),
        ];

        if ($rolls !== null) {
            // Used up: the next character rolls again.
            Cache::forget($this->rollKey($table, $user));
        }

        return [
            'class' => $class->key,
            'species' => $species->key,
            'subspecies' => $subspecies,
            'size' => $size,
            'background' => $background->key,
            'abilities' => [
                'method' => $input['ability_method'],
                'base' => $base,
                'bonus' => $bonus,
                // Kept on the sheet, so the game master can see the dice and how often they were rolled.
                'rolls' => $rolls,
            ],
            'skills' => $skills,
            'equipment' => $equipment,
        ];
    }

    public function rollAbilities(GameTable $table, User $user): array
    {
        $sets = [];
        foreach (self::ABILITIES as $_) {
            $dice = [random_int(1, 6), random_int(1, 6), random_int(1, 6), random_int(1, 6)];
            rsort($dice);
            // 4d6, drop the lowest.
            $sets[] = ['dice' => $dice, 'total' => $dice[0] + $dice[1] + $dice[2]];
        }

        $key = $this->rollKey($table, $user);
        $count = (Cache::get($key)['count'] ?? 0) + 1;
        $roll = ['sets' => $sets, 'count' => $count];
        Cache::put($key, $roll, self::ROLL_TTL);

        return $roll;
    }

    /** The roll waiting for $user's next character at $table, if any. */
    public function pendingRoll(GameTable $table, User $user): ?array
    {
        return Cache::get($this->rollKey($table, $user));
    }

    public function sheet(Character $character, string $locale): array
    {
        $state = $this->state($character);
        ['system' => $system, 'build' => $build, 'level' => $level, 'class' => $class, 'background' => $background] = $state;
        $scores = $state['scores'];
        $modifiers = array_map(fn (int $score) => self::modifier($score), $scores);

        $row = $this->row($class, $level);
        $proficiency = $row['prof_bonus'] ?? 2;
        $saves = $this->saves($state);
        $feats = array_column($state['feats'], 'key');
        // A Stone of Good Luck: added to every ability check, so to skills and initiative too.
        $checks = Srd5eMagicItems::total($state['magic'], 'checks');

        // Skills: every skill of the system, with its ability, proficient from the class,
        // background, species or a feat. Expertise adds the proficiency bonus twice.
        $skills = $system->entries()->where('kind', 'skill')->get()
            ->map(function (SystemEntry $skill) use ($modifiers, $state, $proficiency, $checks) {
                $ability = $skill->data['ability_score']['index'] ?? 'str';
                $proficient = in_array($skill->key, $state['skills'], true);
                $expertise = in_array($skill->key, $state['expertise'], true);

                return [
                    'key' => $skill->key,
                    'ability' => $ability,
                    'proficient' => $proficient,
                    'expertise' => $expertise,
                    'modifier' => $modifiers[$ability] + ($proficient ? $proficiency : 0) + ($expertise ? $proficiency : 0)
                        + Srd5eChoices::checkBonus($state['build'], $skill->key, $modifiers['wis']) + $checks,
                ];
            })
            ->sortBy('key')
            ->values();
        $perception = $skills->firstWhere('key', 'skill.perception')['modifier'] ?? $modifiers['wis'];

        $features = collect($state['features'])
            ->merge($this->traits($state['species'], $level, 'species'))
            ->merge($state['subspecies'] ? $this->traits($state['subspecies'], $level, 'subspecies') : [])
            ->merge(array_map(fn ($key) => ['key' => $key, 'from' => 'invocation', 'level' => 1], Srd5eChoices::invocationKeys($build)))
            ->merge(array_map(fn ($key) => ['key' => $key, 'from' => 'metamagic', 'level' => 1], Srd5eChoices::chosen($build)['metamagic']))
            ->merge($state['feats'])
            ->values();

        $spellcasting = null;
        if (isset($class->data['spellcasting']['spellcasting_ability']['index']) && isset($row['spellcasting'])) {
            $ability = $class->data['spellcasting']['spellcasting_ability']['index'];
            $spellcasting = [
                'ability' => $ability,
                'save_dc' => 8 + $proficiency + $modifiers[$ability] + Srd5eMagicItems::total($state['magic'], 'spell_dc'),
                'attack_bonus' => $proficiency + $modifiers[$ability] + Srd5eMagicItems::total($state['magic'], 'spell_attack'),
                // The magic items behind part of those numbers.
                'items' => Srd5eMagicItems::with($state['magic'], 'spell_dc', 'spell_attack'),
                'cantrips' => ($row['spellcasting']['cantrips_known'] ?? 0) + Srd5eChoices::extraCantrips($build),
                'prepared' => $row['spellcasting']['prepared_spells'] ?? 0,
                'slots' => (object) self::slots($row),
            ];
        }

        $hitPoints = $this->hitPoints($state);
        $history = array_map(fn (array $step) => [
            'level' => $step['level'],
            'hit_points' => $step['hit_points'] + ['gain' => $hitPoints['gains'][$step['level']]],
            'subclass' => $step['subclass'] ?? null,
            'feat' => $step['feat']['key'] ?? null,
            'increase' => (object) ($step['feat']['increase'] ?? []),
            'skills' => $step['feat']['skills'] ?? [],
            'fighting_style' => $step['fighting_style'] ?? null,
            // A feature that raises ability scores on its own, like Primal Champion.
            'raised' => $state['raised'][$step['level']] ?? null,
        ], $build['levels'] ?? []);
        $spells = (new Srd5eSpells($this))->sheet($state, $modifiers, $proficiency);
        $gear = (new Srd5eInventory($this))->sheet($character, $state, $modifiers, $proficiency, $features->pluck('key')->all());

        $choices = new Srd5eChoices($this);
        $sheet = [
            'level' => $level,
            'class' => $class->key,
            'subclass' => $state['subclass']?->key,
            'species' => $state['species']->key,
            'subspecies' => $state['subspecies']?->key,
            'background' => $background->key,
            'size' => $build['size'],
            'proficiency_bonus' => $proficiency,
            'abilities' => array_map(fn (string $ability) => [
                'key' => "ability.{$ability}",
                'index' => $ability,
                'score' => $scores[$ability],
                // The magic item that changes the score, if any, and the score without it.
                'item' => $state['score_items'][$ability] ?? null,
                'natural' => $state['natural'][$ability],
                'modifier' => $modifiers[$ability],
                'save' => $saves[$ability]['modifier'],
                'save_proficient' => $saves[$ability]['proficient'],
            ], self::ABILITIES),
            // Magic items added to every save above.
            'save_items' => Srd5eMagicItems::with($state['magic'], 'saves'),
            'hit_points' => ['max' => $hitPoints['max']],
            'hit_dice' => ['die' => $class->data['hit_die'] ?? 8, 'count' => $level],
            // What is left of hit points, slots and uses, and the conditions (see Srd5ePlay).
            'play' => (new Srd5ePlay($this))->sheet($character, $state, $spells),
            // What is equipped sets the Armor Class and the attacks (see Srd5eInventory).
            'armor_class' => $gear['armor_class'],
            'armor_notes' => $gear['armor_notes'],
            'attacks' => $gear['attacks'],
            'initiative' => $modifiers['dex'] + (in_array('feat.alert', $feats, true) ? $proficiency : 0) + $checks,
            // The species' Speed and what features add, for the armor worn (see Srd5eSpeed).
            ...Srd5eSpeed::sheet($state['species']->data['speed'] ?? null, $row, $features->pluck('key')->all(), $gear['worn'], $gear['speed_penalty']),
            'passive_perception' => 10 + $perception,
            // Magic items added to initiative, skills and every other check.
            'check_items' => Srd5eMagicItems::with($state['magic'], 'checks'),
            // Plain arrays, not collections: keysIn() below walks arrays only.
            'skills' => $skills->all(),
            'spellcasting' => $spellcasting,
            // The spells chosen, always prepared, from Magic Initiate and the species (see Srd5eSpells).
            'spells' => $spells,
            // Fighting style, weapon mastery, Expertise and the like (see Srd5eChoices).
            'choices' => $choices->sheet($state),
            'languages' => $choices->knows($state),
            // Rages, Sneak Attack dice, Focus Points and the like, at this level.
            'resources' => $row['class_specific'] ?? [],
            'features' => $features->all(),
            'proficiencies' => $this->proficiencies($class, $background, $system, Srd5eChoices::proficiencies($build)),
            'inventory' => $gear['inventory'],
            'levels' => $history,
            'abilities_rolled' => $build['abilities']['rolls'],
            'ability_method' => $build['abilities']['method'],
        ];

        $sheet['names'] = $this->names($system, [...$this->keysIn($sheet), Srd5ePlay::EXHAUSTION], $locale);
        $sheet['size_name'] = $this->sizeName($state['species'], $build['size'], $locale, $system->source_locale);

        return $sheet;
    }

    /**
     * Saving throws: the class's proficiencies, the ones features add, a Paladin's Aura of
     * Protection, which covers the Paladin too, and what magic items add to every save.
     *
     * @return array<string, array{modifier: int, proficient: bool}> by ability
     */
    public function saves(array $state): array
    {
        $features = array_column($state['features'], 'key');
        $proficient = array_column($state['class']->data['saving_throws'] ?? [], 'index');
        foreach (self::SAVE_FEATURES as $feature => $abilities) {
            if (in_array($feature, $features, true)) {
                $proficient = [...$proficient, ...$abilities];
            }
        }
        $proficiency = $this->row($state['class'], $state['level'])['prof_bonus'] ?? 2;
        $aura = in_array(self::AURA_OF_PROTECTION, $features, true) ? max(1, self::modifier($state['scores']['cha'])) : 0;
        $items = Srd5eMagicItems::total($state['magic'], 'saves');

        $saves = [];
        foreach (self::ABILITIES as $ability) {
            $has = in_array($ability, $proficient, true);
            $saves[$ability] = ['modifier' => self::modifier($state['scores'][$ability]) + ($has ? $proficiency : 0) + $aura + $items, 'proficient' => $has];
        }

        return $saves;
    }

    /**
     * What $features raise the ability scores by, no higher than each allows.
     *
     * @param  list<array{key: string}>  $features
     * @param  array<string, int>  $scores
     * @return array<string, int> by ability, only the ones that go up
     */
    public static function featureIncrease(array $features, array $scores): array
    {
        $increase = [];
        foreach (array_column($features, 'key') as $key) {
            $rule = self::FEATURE_INCREASES[$key] ?? ['abilities' => []];
            foreach ($rule['abilities'] as $ability) {
                $increase[$ability] = min($rule['amount'], max(0, $rule['max'] - $scores[$ability]));
            }
        }

        return array_filter($increase);
    }

    /**
     * Roll the d20 of a D20 Test, two with Advantage. A Halfling's Luck rolls a 1 again, and the
     * new roll counts; with two dice, only one of them is rolled again.
     *
     * @param  (callable(): int)|null  $die  a die to use instead, for the tests
     * @return array{rolls: list<int>, rerolled: ?string} the dice that count, and what rolled one of them again
     */
    public function d20(array $state, bool $advantage = false, ?callable $die = null): array
    {
        $die ??= fn () => random_int(1, 20);
        $rolls = $advantage ? [$die(), $die()] : [$die()];
        $one = array_search(1, $rolls, true);
        if ($one === false || ! in_array(self::LUCK, array_column($this->traits($state['species'], $state['level'], 'species'), 'key'), true)) {
            return ['rolls' => $rolls, 'rerolled' => null];
        }
        $rolls[$one] = $die();

        return ['rolls' => $rolls, 'rerolled' => self::LUCK];
    }

    /**
     * The hit point maximum, and what each level added to it. Level 1 gives the whole hit die;
     * every level after, what was rolled or the fixed value. Constitution counts at every level, so
     * raising it raises them all.
     *
     * @return array{max: int, gains: array<int, int>}
     */
    public function hitPoints(array $state): array
    {
        $con = self::modifier($state['scores']['con']);
        $gains = [1 => max(1, ($state['class']->data['hit_die'] ?? 8) + $con) + $this->hitPointBonus($state, 1)];
        foreach ($state['build']['levels'] ?? [] as $step) {
            $gains[$step['level']] = max(1, $step['hit_points']['value'] + $con) + $this->hitPointBonus($state, $step['level']);
        }

        return ['max' => array_sum($gains), 'gains' => $gains];
    }

    /** Hit points a trait or feature adds at $level: Dwarven Toughness and Draconic Resilience. */
    public function hitPointBonus(array $state, int $level): int
    {
        $toughness = in_array('dwarven-toughness', array_column($state['species']->data['traits'] ?? [], 'index'), true) ? 1 : 0;
        $resilience = collect($state['features'])->firstWhere('key', 'feature.draconic-sorcery-draconic-resilience')['level'] ?? null;

        return $toughness + match (true) {
            $resilience === null || $level < $resilience => 0,
            $level === $resilience => 3,
            default => 1,
        };
    }

    public function vitals(Character $character): array
    {
        return (new Srd5ePlay($this))->vitals($character);
    }

    public function play(Character $character, array $input): array
    {
        return (new Srd5ePlay($this))->apply($character, $input);
    }

    public function inventory(Character $character, array $input): array
    {
        return (new Srd5eInventory($this))->apply($character, $input);
    }

    public function levelUpOptions(Character $character, string $locale): array
    {
        return (new Srd5eLevelUp($this))->options($character, $locale);
    }

    public function levelUp(Character $character, array $input): array
    {
        return (new Srd5eLevelUp($this))->apply($character, $input);
    }

    public function spellOptions(Character $character, string $locale): array
    {
        return (new Srd5eSpells($this))->options($character, $locale);
    }

    public function chooseSpells(Character $character, array $input): array
    {
        return (new Srd5eSpells($this))->apply($character, $input);
    }

    public function choiceOptions(Character $character, string $locale): array
    {
        return (new Srd5eChoices($this))->options($character, $locale);
    }

    public function makeChoices(Character $character, array $input): array
    {
        return (new Srd5eChoices($this))->apply($character, $input);
    }

    public function addFoundSpell(Character $character, mixed $key): array
    {
        return (new Srd5eSpells($this))->addFound($character, $key);
    }

    public function removeFoundSpell(Character $character, string $key): array
    {
        return (new Srd5eSpells($this))->removeFound($character, $key);
    }

    /**
     * Where a character stands at its level: its entries, ability scores, class and subclass
     * features, feats (the background's, the species', an invocation's and those taken since), skill
     * proficiencies with where each comes from, Expertise, and the magic items in use.
     *
     * `scores` count what magic items change and `natural` don't: levels and feats go by those.
     *
     * @return array<string, mixed>
     */
    public function state(Character $character): array
    {
        $system = $character->table->system;
        $build = $character->build;
        $steps = $build['levels'] ?? [];
        $subclassKey = collect($steps)->pluck('subclass')->filter()->first();

        $picked = $this->entries($system, array_filter([$build['class'], $build['species'], $build['subspecies'], $build['background'], $subclassKey]));
        $class = $picked[$build['class']];
        $subclass = $subclassKey ? $picked[$subclassKey] ?? null : null;
        $background = $picked[$build['background']];

        $scores = [];
        foreach (self::ABILITIES as $ability) {
            $scores[$ability] = $build['abilities']['base'][$ability] + ($build['abilities']['bonus'][$ability] ?? 0);
        }

        $feats = [];
        if (isset($background->data['feat']['key'])) {
            $feats[] = ['key' => $background->data['feat']['key'], 'from' => 'background', 'level' => 1];
        }
        $choices = Srd5eChoices::chosen($build);
        if ($choices['species_feat'] !== null) {
            $feats[] = ['key' => $choices['species_feat']['key'], 'from' => 'species', 'level' => 1];
        }
        if ($choices['fighting_style'] !== null) {
            $feats[] = ['key' => $choices['fighting_style'], 'from' => 'feat', 'level' => 1];
        }
        foreach (Srd5eChoices::invocationFeats($build) as $feat) {
            $feats[] = ['key' => $feat['key'], 'from' => 'invocation', 'level' => 1];
        }
        $skillSources = [
            'class' => $build['skills'],
            'background' => $this->keys($background->data['proficiencies'] ?? [], 'skill.'),
            'species_skill' => array_filter([$choices['species_skill']]),
            'species_feat' => $choices['species_feat']['skills'] ?? [],
            'invocations' => array_merge([], ...array_column(Srd5eChoices::invocationFeats($build), 'skills')),
            'levels' => [],
        ];

        foreach ($steps as $step) {
            foreach ($step['feat']['increase'] ?? [] as $ability => $amount) {
                $scores[$ability] += $amount;
            }
            foreach (array_filter([$step['feat']['key'] ?? null, $step['fighting_style'] ?? null]) as $feat) {
                if (! str_starts_with($feat, 'feat.')) {
                    // Blessed or Druidic Warrior: cantrips instead of a fighting style feat (see Srd5eSpells).
                    continue;
                }
                $feats[] = ['key' => $feat, 'from' => 'feat', 'level' => $step['level']];
            }
            $skillSources['levels'] = [...$skillSources['levels'], ...($step['feat']['skills'] ?? [])];
        }
        $skills = array_values(array_unique(array_merge(...array_values($skillSources))));

        // Last, on top of every feat: these come at level 20.
        $features = $this->classFeatures($class, $subclass, 1, $character->level);
        $raised = [];
        foreach ($features as $feature) {
            $increase = self::featureIncrease([$feature], $scores);
            if ($increase !== []) {
                $raised[$feature['level']] = ['key' => $feature['key'], 'increase' => $increase];
            }
            foreach ($increase as $ability => $amount) {
                $scores[$ability] += $amount;
            }
        }

        $magic = (new Srd5eMagicItems)->inUse($character, $system);
        ['scores' => $withItems, 'from' => $scoreItems] = Srd5eMagicItems::scores($scores, $magic);

        return [
            'system' => $system,
            'build' => $build,
            'level' => $character->level,
            'class' => $class,
            'subclass' => $subclass,
            'species' => $picked[$build['species']],
            'subspecies' => $build['subspecies'] ? $picked[$build['subspecies']] ?? null : null,
            'background' => $background,
            'scores' => $withItems,
            'natural' => $scores,
            // The magic item behind each score it changes, by ability, and all of those in use.
            'score_items' => $scoreItems,
            'magic' => $magic,
            // What features added to them, by level: the feature's key and the increase.
            'raised' => $raised,
            'feats' => $feats,
            'skills' => $skills,
            'skill_sources' => $skillSources,
            'expertise' => array_values(array_intersect($choices['expertise'], $skills)),
            'features' => $features,
        ];
    }

    /** The class table's row for $level: proficiency bonus, features, spell slots and the rest. */
    public function row(SystemEntry $class, int $level): array
    {
        return collect($class->data['levels'] ?? [])->firstWhere('level', $level) ?? [];
    }

    /**
     * The class's and subclass's features gained from level $from to $to, by key, without the
     * placeholders that stand for a choice (the subclass, a feat): the choice shows instead.
     *
     * @return list<array{key: string, from: string, level: int}>
     */
    public function classFeatures(SystemEntry $class, ?SystemEntry $subclass, int $from, int $to): array
    {
        $features = [];
        foreach (['class' => $class, 'subclass' => $subclass] as $source => $entry) {
            foreach ($entry?->data['levels'] ?? [] as $row) {
                if ($row['level'] < $from || $row['level'] > $to) {
                    continue;
                }
                foreach ($row['features'] ?? [] as $key) {
                    if (! self::isPlaceholder($key)) {
                        $features[$key] ??= ['key' => $key, 'from' => $source, 'level' => $row['level']];
                    }
                }
            }
        }

        return array_values($features);
    }

    /** "Fighter Subclass", "Ability Score Improvement", "Epic Boon": a choice, not a feature. */
    public static function isPlaceholder(string $key): bool
    {
        return str_ends_with($key, '-subclass')
            || str_ends_with($key, '-ability-score-improvement')
            || str_ends_with($key, '-epic-boon');
    }

    /** Spell slots in a class table row, by spell level: ["1" => 4, "2" => 2]. */
    public static function slots(array $row): array
    {
        $slots = [];
        foreach (range(1, 9) as $spellLevel) {
            if (($row['spellcasting']["spell_slots_level_{$spellLevel}"] ?? 0) > 0) {
                $slots[(string) $spellLevel] = $row['spellcasting']["spell_slots_level_{$spellLevel}"];
            }
        }

        return $slots;
    }

    public static function modifier(int $score): int
    {
        return (int) floor(($score - 10) / 2);
    }

    /* ---------- checking the choices ---------- */

    private function choose(RuleSystem $system, mixed $key, string $kind, string $field, string $message): SystemEntry
    {
        $entry = is_string($key)
            ? $system->entries()->where('key', $key)->where('kind', $kind)->whereNull('parent_id')->first()
            : null;

        return $entry ?? $this->fail($field, $message);
    }

    /**
     * The base scores, in ability order, and the dice they came from when rolled.
     *
     * @return array{0: array<string, int>, 1: ?array}
     */
    private function checkScores(GameTable $table, User $user, mixed $method, mixed $input): array
    {
        if (! in_array($method, self::METHODS, true)) {
            $this->fail('ability_method', __('Choose how to set the ability scores.'));
        }

        $base = [];
        foreach (self::ABILITIES as $ability) {
            $value = is_array($input) ? ($input[$ability] ?? null) : null;
            if (! is_int($value)) {
                $this->fail('abilities', __('Give every ability a score.'));
            }
            $base[$ability] = $value;
        }
        $sorted = array_values($base);
        rsort($sorted);

        $rolls = null;
        if ($method === 'standard' && $sorted !== self::STANDARD_ARRAY) {
            $this->fail('abilities', __('Use each standard array score once: 15, 14, 13, 12, 10 and 8.'));
        }
        if ($method === 'point-buy') {
            $spent = 0;
            foreach ($base as $value) {
                if (! array_key_exists($value, self::POINT_BUY_COST)) {
                    $this->fail('abilities', __('With point buy, every score is from 8 to 15.'));
                }
                $spent += self::POINT_BUY_COST[$value];
            }
            if ($spent > self::POINT_BUY_BUDGET) {
                $this->fail('abilities', __('These scores cost :spent points; you have :budget.', ['spent' => $spent, 'budget' => self::POINT_BUY_BUDGET]));
            }
        }
        if ($method === 'roll') {
            $rolls = $this->pendingRoll($table, $user);
            $totals = array_column($rolls['sets'] ?? [], 'total');
            rsort($totals);
            if ($rolls === null || $totals !== $sorted) {
                $this->fail('abilities', __('Use the scores you rolled, each once.'));
            }
        }

        return [$base, $rolls];
    }

    /**
     * The background's increase: +2 to one of its three abilities and +1 to another, or +1 to all
     * three. No score goes above 20.
     *
     * @param  array<string, int>  $base
     * @return array<string, int>
     */
    private function checkBonus(SystemEntry $background, mixed $input, array $base): array
    {
        $allowed = array_column($background->data['ability_scores'] ?? [], 'index');
        $bonus = array_filter(is_array($input) ? $input : [], fn ($value) => $value !== 0 && $value !== null);
        $values = array_values($bonus);
        rsort($values);

        $valid = in_array($values, [[2, 1], [1, 1, 1]], true)
            && array_diff(array_keys($bonus), $allowed) === [];
        if (! $valid) {
            $this->fail('background_bonus', __('Raise one of your background\'s abilities by 2 and another by 1, or all three by 1.'));
        }
        foreach ($bonus as $ability => $value) {
            if ($base[$ability] + $value > self::MAX_SCORE) {
                $this->fail('background_bonus', __('No ability score can go above 20.'));
            }
        }

        return $bonus;
    }

    /** @return list<string> the class skills picked, sorted */
    private function checkSkills(SystemEntry $class, SystemEntry $background, mixed $input): array
    {
        $choice = $this->skillChoice($class);
        if ($choice === null) {
            return [];
        }

        $picked = is_array($input) ? array_values(array_unique(array_filter($input, 'is_string'))) : [];
        if (count($picked) !== $choice['choose'] || array_diff($picked, $choice['from']) !== []) {
            $this->fail('skills', __('Choose :count skills from your class\'s list.', ['count' => $choice['choose']]));
        }
        if (array_intersect($picked, $this->keys($background->data['proficiencies'] ?? [], 'skill.')) !== []) {
            $this->fail('skills', __('Your background already gives one of these skills; choose another.'));
        }
        sort($picked);

        return $picked;
    }

    /**
     * The class's skill choice: how many, and from which skills.
     *
     * @return array{choose: int, from: list<string>}|null
     */
    public function skillChoice(SystemEntry $class): ?array
    {
        foreach ($class->data['proficiency_choices'] ?? [] as $choice) {
            $from = $this->keys(array_column($choice['from']['options'] ?? [], 'item'), '');
            if ($from !== [] && collect($from)->every(fn ($key) => str_starts_with($key, 'skill.'))) {
                return ['choose' => (int) $choice['choose'], 'from' => $from];
            }
        }

        return null;
    }

    private function checkOption(?array $choice, mixed $index, string $field): ?int
    {
        $count = count($choice['from']['options'] ?? []);
        if ($count === 0) {
            return null;
        }
        if (! is_int($index) || $index < 0 || $index >= $count) {
            $this->fail($field, __('Choose one of the starting equipment options.'));
        }

        return $index;
    }

    /* ---------- working out the sheet ---------- */

    /**
     * The starting gear chosen at creation, from the class and from the background.
     *
     * @return array{class: list<array<string, mixed>>, background: list<array<string, mixed>>}
     */
    public function startingGear(array $state): array
    {
        return [
            'class' => $this->optionItems($state['class']->data['starting_equipment_options'][0] ?? null, $state['build']['equipment']['class']),
            'background' => $this->optionItems($state['background']->data['equipment_options'][0] ?? null, $state['build']['equipment']['background']),
        ];
    }

    /**
     * The gear in one starting-equipment option, flattened: items with how many, coins, and
     * "one of" choices (an artisan's tool of your choice) by the entries they choose from.
     *
     * @return list<array<string, mixed>>
     */
    private function optionItems(?array $choice, ?int $index): array
    {
        $option = $index === null ? null : ($choice['from']['options'][$index] ?? null);

        return $option ? $this->flatten($option) : [];
    }

    private function flatten(array $option): array
    {
        return match ($option['option_type'] ?? null) {
            'multiple' => collect($option['items'] ?? [])->flatMap(fn ($item) => $this->flatten($item))->all(),
            // "A Holy Symbol" names a category: the player picks one item of it.
            'counted_reference' => str_starts_with($option['of']['key'] ?? '', 'equipment-category.')
                ? [['type' => 'choice', 'from' => [$option['of']['key']], 'count' => $option['count'] ?? 1]]
                : [['type' => 'item', 'key' => $option['of']['key'] ?? null, 'count' => $option['count'] ?? 1]],
            'money' => [['type' => 'money', 'amount' => $option['count'] ?? 0, 'unit' => $option['unit'] ?? 'gp']],
            'choice' => [['type' => 'choice', 'from' => $this->choiceKeys($option['choice'] ?? []), 'count' => $option['choice']['choose'] ?? 1]],
            default => [],
        };
    }

    /** The entries a "choose one" draws from: a whole category, or several categories or items. */
    private function choiceKeys(array $choice): array
    {
        $from = $choice['from'] ?? [];
        if (isset($from['equipment_category']['key'])) {
            return [$from['equipment_category']['key']];
        }

        return collect($from['options'] ?? [])
            ->flatMap(fn ($option) => ($option['option_type'] ?? null) === 'choice'
                ? $this->choiceKeys($option['choice'] ?? [])
                : array_filter([$option['item']['key'] ?? $option['of']['key'] ?? null]))
            ->values()
            ->all();
    }

    /** A species' or lineage's traits up to the character's level. */
    public function traits(SystemEntry $entry, int $level, string $from): array
    {
        return collect($entry->data['traits'] ?? [])
            ->filter(fn ($trait) => ($trait['level'] ?? 1) <= $level)
            ->map(fn ($trait) => ['key' => "trait.{$trait['index']}", 'from' => $from])
            ->values()
            ->all();
    }

    /** Armor, weapon and tool proficiencies from the class, the background and $chosen, by entry key. */
    private function proficiencies(SystemEntry $class, SystemEntry $background, RuleSystem $system, array $chosen): array
    {
        $keys = array_merge(
            $this->keys($class->data['proficiencies'] ?? [], ''),
            $this->keys($background->data['proficiencies'] ?? [], ''),
            $chosen,
        );
        $keys = array_values(array_unique(array_filter($keys, fn ($key) => ! str_starts_with($key, 'skill.') && ! str_starts_with($key, 'ability.'))));
        $entries = $this->entries($system, $keys);

        $groups = ['armor' => [], 'weapons' => [], 'tools' => []];
        foreach ($keys as $key) {
            $entry = $entries[$key] ?? null;
            $group = match (true) {
                str_contains($key, 'armor') || str_contains($key, 'shields') || isset($entry?->data['armor_class']) => 'armor',
                str_contains($key, 'weapons') || isset($entry?->data['damage']) => 'weapons',
                default => 'tools',
            };
            $groups[$group][] = $key;
        }

        return $groups;
    }

    private function sizeName(SystemEntry $species, ?string $size, string $locale, string $sourceLocale): ?string
    {
        $species->loadMissing('translations');
        $fields = $species->textFor($locale, $sourceLocale)?->fields ?? [];
        foreach ($species->data['size_options']['from']['options'] ?? [] as $index => $option) {
            if (($option['size'] ?? null) === $size) {
                return $fields["size_options.from.options.{$index}.size"] ?? $size;
            }
        }

        return $fields['size'] ?? $size;
    }

    private function rollKey(GameTable $table, User $user): string
    {
        return "ability-rolls:{$table->id}:{$user->id}";
    }
}
