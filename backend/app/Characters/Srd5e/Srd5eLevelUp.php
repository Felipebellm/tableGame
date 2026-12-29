<?php

namespace App\Characters\Srd5e;

use App\Models\Character;
use App\Models\SystemEntry;
use Illuminate\Support\Str;

/**
 * Going up one level by the SRD 5.2.1 rules. Every level adds hit points: the fixed value (half
 * the hit die + 1) or a roll of the die, plus the Constitution modifier. Some levels also ask for
 * a choice, read from the class table:
 *
 * - the subclass, when the class's "Subclass" feature comes (level 3);
 * - a feat at Ability Score Improvement (levels 4, 8, 12, 16 and some more) and at Epic Boon
 *   (level 19): Ability Score Improvement itself or any feat the character qualifies for;
 * - a fighting style feat with a Fighting Style feature (a Paladin's or Ranger's level 2), or
 *   instead of one two cantrips, picked with the spells afterwards: Blessed or Druidic Warrior.
 *
 * Spells, Expertise, Weapon Mastery and the other choices inside features are made from the sheet
 * afterwards (see Srd5eSpells and Srd5eChoices).
 */
class Srd5eLevelUp
{
    use ReadsEntries;

    /**
     * The ability increase a feat gives: which abilities, how its points split (one +2, or +1
     * to two abilities, or a single +1) and the highest score it can reach. Written in the feats'
     * text only, so kept here.
     */
    public const FEAT_INCREASES = [
        'feat.ability-score-improvement' => ['from' => Srd5eRules::ABILITIES, 'splits' => [[2], [1, 1]], 'max' => 20],
        'feat.grappler' => ['from' => ['str', 'dex'], 'splits' => [[1]], 'max' => 20],
        'feat.boon-of-combat-prowess' => ['from' => Srd5eRules::ABILITIES, 'splits' => [[1]], 'max' => 30],
        'feat.boon-of-dimensional-travel' => ['from' => Srd5eRules::ABILITIES, 'splits' => [[1]], 'max' => 30],
        'feat.boon-of-fate' => ['from' => Srd5eRules::ABILITIES, 'splits' => [[1]], 'max' => 30],
        'feat.boon-of-irresistible-offense' => ['from' => ['str', 'dex'], 'splits' => [[1]], 'max' => 30],
        'feat.boon-of-spell-recall' => ['from' => ['int', 'wis', 'cha'], 'splits' => [[1]], 'max' => 30],
        'feat.boon-of-the-night-spirit' => ['from' => Srd5eRules::ABILITIES, 'splits' => [[1]], 'max' => 30],
        'feat.boon-of-truesight' => ['from' => Srd5eRules::ABILITIES, 'splits' => [[1]], 'max' => 30],
    ];

    /** Feats that give skill proficiencies of the player's choice, and how many. */
    public const FEAT_SKILLS = ['feat.skilled' => 3];

    /** How the feat list is ordered: the boons first when they're open, then by type. */
    private const FEAT_TYPES = ['epic-boon', 'general', 'origin', 'fighting-style'];

    public function __construct(private Srd5eRules $rules) {}

    public static function fixedHitPoints(int $die): int
    {
        return intdiv($die, 2) + 1;
    }

    /** What the next level brings and which choices it needs, with the names to show them. */
    public function options(Character $character, string $locale): array
    {
        $state = $this->rules->state($character);
        $level = $character->level + 1;
        $class = $state['class'];
        $before = $this->rules->row($class, $character->level);
        $after = $this->rules->row($class, $level);
        $choices = $this->choices($state, $level);
        $die = $class->data['hit_die'] ?? 8;
        $features = $this->rules->classFeatures($class, $state['subclass'], $level, $level);
        // Primal Champion and the like: they count for this level's hit points too.
        $raised = Srd5eRules::featureIncrease($features, $state['natural']);
        $con = Srd5eMagicItems::scores(['con' => $state['natural']['con'] + ($raised['con'] ?? 0)] + $state['natural'], $state['magic'])['scores']['con'];

        $options = [
            'level' => $level,
            'class' => $class->key,
            'current_subclass' => $state['subclass']?->key,
            'hit_points' => [
                'die' => $die,
                'fixed' => self::fixedHitPoints($die),
                'con_modifier' => Srd5eRules::modifier($con),
                // What magic items do to the score, for choices that raise it: add this much, up to
                // 20, or keep it at least this high (an Amulet of Health).
                'con_items' => [
                    'raise' => array_sum(array_map(fn (array $item) => $item['effects']['raise']['con'] ?? 0, $state['magic'])),
                    'least' => max([0, ...array_map(fn (array $item) => $item['effects']['set']['con'] ?? 0, $state['magic'])]),
                ],
                // Dwarven Toughness and the like, on top at this level.
                'bonus' => $this->rules->hitPointBonus($state, $level),
            ],
            'features' => $features,
            // A lineage's spell for this level (Faerie Fire for a Drow at 3).
            'species_spells' => array_values(array_column(array_filter(
                (new Srd5eSpells($this->rules))->species($state)['upcoming'] ?? [],
                fn ($spell) => $spell['level'] === $level,
            ), 'key')),
            'subclass' => $choices['subclass'],
            'feat' => $choices['feat'],
            'fighting_style' => $choices['fighting_style'],
            'changes' => [
                'proficiency_bonus' => [$before['prof_bonus'] ?? 2, $after['prof_bonus'] ?? 2],
                // The scores a feature raises, by ability.
                'abilities' => (object) collect($raised)->map(fn (int $amount, string $ability) => [$state['natural'][$ability], $state['natural'][$ability] + $amount])->all(),
                'spellcasting' => isset($after['spellcasting']) ? [
                    'cantrips' => array_map(fn ($row) => ($row['spellcasting']['cantrips_known'] ?? 0) + Srd5eChoices::extraCantrips($state['build']), [$before, $after]),
                    'prepared' => [$before['spellcasting']['prepared_spells'] ?? 0, $after['spellcasting']['prepared_spells'] ?? 0],
                    'slots' => [(object) Srd5eRules::slots($before), (object) Srd5eRules::slots($after)],
                ] : null,
                'resources' => [(object) ($before['class_specific'] ?? []), (object) ($after['class_specific'] ?? [])],
            ],
            // Without magic items: a feat raises the character's own scores.
            'abilities' => $state['natural'],
            'skills' => $choices['feat'] === null ? [] : $this->skills($state),
        ];

        $keys = array_merge($this->keysIn($options), array_map(fn ($ability) => "ability.{$ability}", Srd5eRules::ABILITIES));
        $options['names'] = $this->names($state['system'], $keys, $locale);

        return $options;
    }

    /**
     * Check the player's choices for the next level and return the build with that level added,
     * and the hit points it gave. A roll is made here, once, as the level is taken.
     *
     * @return array{build: array, hit_points: array{method: string, value: int, gain: int}}
     */
    public function apply(Character $character, array $input): array
    {
        $state = $this->rules->state($character);
        $level = $character->level + 1;
        $step = ['level' => $level];

        $method = $input['hit_points'] ?? null;
        if (! in_array($method, ['fixed', 'roll'], true)) {
            $this->fail('hit_points', __('Take the fixed hit points or roll for them.'));
        }

        $choices = $this->choices($state, $level);
        if ($choices['subclass'] !== null) {
            $key = $input['subclass'] ?? null;
            if (! in_array($key, array_column($choices['subclass']['options'], 'key'), true)) {
                $this->fail('subclass', __('Choose a subclass.'));
            }
            $step['subclass'] = $key;
            // The subclass's own features at this level can ask for something too.
            $choices = $this->choices($state, $level, $this->entries($state['system'], [$key])->first());
        }

        $increase = [];
        if ($choices['feat'] !== null) {
            $option = collect($choices['feat']['options'])->firstWhere('key', $input['feat'] ?? null);
            if ($option === null) {
                $this->fail('feat', __('Choose a feat you qualify for.'));
            }
            $increase = $this->checkIncrease($option, $input['increase'] ?? [], $state['natural']);
            $step['feat'] = [
                'key' => $option['key'],
                'increase' => $increase,
                'skills' => $this->checkSkills($state, $option, $input['feat_skills'] ?? []),
            ];
        }

        if ($choices['fighting_style'] !== null) {
            $key = $input['fighting_style'] ?? null;
            if (! in_array($key, $choices['fighting_style']['options'], true) || $key === ($step['feat']['key'] ?? null)) {
                $this->fail('fighting_style', __('Choose a fighting style you don\'t have yet.'));
            }
            $step['fighting_style'] = $key;
        }

        $die = $state['class']->data['hit_die'] ?? 8;
        $value = $method === 'roll' ? random_int(1, $die) : self::fixedHitPoints($die);
        $step = ['level' => $level, 'hit_points' => ['method' => $method, 'value' => $value]] + $step;

        $build = $state['build'];
        $build['levels'] = [...($build['levels'] ?? []), $step];
        $after = $this->rules->state((clone $character)->forceFill(['build' => $build, 'level' => $level]));

        return [
            'build' => $build,
            'hit_points' => ['method' => $method, 'value' => $value, 'gain' => $this->rules->hitPoints($after)['gains'][$level]],
        ];
    }

    /**
     * The choices $level asks for: a subclass, a feat, a fighting style, each null when not
     * asked. $subclass is the one being chosen at this level, if any.
     *
     * @return array{subclass: ?array, feat: ?array, fighting_style: ?array}
     */
    private function choices(array $state, int $level, ?SystemEntry $subclass = null): array
    {
        $class = $state['class'];
        $subclass ??= $state['subclass'];
        $gained = array_merge(
            $this->rules->row($class, $level)['features'] ?? [],
            collect($subclass?->data['levels'] ?? [])->firstWhere('level', $level)['features'] ?? [],
        );
        $first = fn (callable $test) => collect($gained)->first($test);

        $subclassChoice = null;
        if ($state['subclass'] === null && $first(fn ($key) => str_ends_with($key, '-subclass'))) {
            $keys = $this->keys($class->data['subclasses'] ?? [], 'subclass.');
            $subclassChoice = [
                'options' => $this->entries($state['system'], $keys)->values()->map(fn (SystemEntry $entry) => [
                    'key' => $entry->key,
                    // What it gives up to this level, to choose by.
                    'features' => collect($entry->data['levels'] ?? [])->where('level', '<=', $level)->pluck('features')->flatten()->values()->all(),
                ])->all(),
            ];
        }

        $featFrom = $first(fn ($key) => str_ends_with($key, '-ability-score-improvement') || str_ends_with($key, '-epic-boon'));
        $styleFrom = $first(fn ($key) => str_ends_with($key, 'fighting-style'));
        $taken = array_column($state['feats'], 'key');
        $features = array_merge(array_column($state['features'], 'key'), $gained);

        $feats = $featFrom || $styleFrom ? $this->feats($state, $level, $features, $taken) : collect();

        return [
            'subclass' => $subclassChoice,
            'feat' => $featFrom ? ['from' => $featFrom, 'options' => $feats->values()->all()] : null,
            'fighting_style' => $styleFrom ? [
                'from' => $styleFrom,
                'options' => array_values(array_filter([
                    ...$feats->where('type', 'fighting-style')->pluck('key')->all(),
                    Srd5eSpells::styleOption($styleFrom),
                ])),
            ] : null,
        ];
    }

    /**
     * The feats the character qualifies for at $level, not already taken unless repeatable: each
     * with its type, the ability increase it gives and the skills it lets the player pick.
     */
    public function feats(array $state, int $level, array $features, array $taken)
    {
        $system = $state['system'];
        // "You can take this feat more than once": in data when short, in the text when longer.
        $repeatable = fn (SystemEntry $feat) => ! empty($feat->data['repeatable'])
            || ! empty($feat->textFor($system->source_locale, $system->source_locale)?->fields['repeatable']);

        return $system->entries()->where('kind', 'feat')->whereNull('parent_id')->with('translations')->get()
            ->filter(function (SystemEntry $feat) use ($state, $level, $features, $taken, $repeatable) {
                $data = $feat->data;
                if (in_array($feat->key, $taken, true) && ! $repeatable($feat)) {
                    return false;
                }
                if (($data['prerequisites']['minimum_level'] ?? 0) > $level) {
                    return false;
                }
                // "Fighting Style feature", "Spellcasting feature": a feature of that name.
                if (isset($data['prerequisites']['feature_named'])) {
                    $suffix = '-'.Str::slug($data['prerequisites']['feature_named']);
                    if (! collect($features)->contains(fn ($key) => str_ends_with($key, $suffix))) {
                        return false;
                    }
                }
                if (($data['prerequisite_options']['type'] ?? null) === 'ability-scores') {
                    return collect($data['prerequisite_options']['from']['options'] ?? [])
                        ->contains(fn ($option) => ($state['natural'][$option['ability_score']['index'] ?? ''] ?? 0) >= ($option['minimum_score'] ?? 0));
                }

                return true;
            })
            ->map(fn (SystemEntry $feat) => [
                'key' => $feat->key,
                'type' => $feat->data['type'] ?? 'general',
                'repeatable' => $repeatable($feat),
                'increase' => self::FEAT_INCREASES[$feat->key] ?? null,
                'skills' => self::FEAT_SKILLS[$feat->key] ?? 0,
            ])
            ->sortBy(fn ($feat) => sprintf('%d %s', array_search($feat['type'], self::FEAT_TYPES, true), $feat['key']))
            ->values();
    }

    /** @return array<string, int> the increase, by ability */
    private function checkIncrease(array $feat, mixed $input, array $scores): array
    {
        $rule = $feat['increase'];
        if ($rule === null) {
            return [];
        }

        $increase = array_filter(is_array($input) ? $input : [], fn ($value) => $value !== 0 && $value !== null);
        $values = array_values($increase);
        rsort($values);
        $valid = collect($values)->every(fn ($value) => is_int($value))
            && in_array($values, $rule['splits'], true)
            && array_diff(array_keys($increase), $rule['from']) === [];
        if (! $valid) {
            $this->fail('increase', in_array([1, 1], $rule['splits'], true)
                ? __('Raise one ability score by 2, or two by 1.')
                : __('Raise one of the abilities this feat names by 1.'));
        }
        foreach ($increase as $ability => $amount) {
            if ($rule['max'] < $scores[$ability] + $amount) {
                $this->fail('increase', __('This feat can\'t raise a score above :max.', ['max' => $rule['max']]));
            }
        }
        ksort($increase);

        return $increase;
    }

    /** @return list<string> the skills a feat like Skilled teaches, sorted */
    private function checkSkills(array $state, array $feat, mixed $input): array
    {
        if ($feat['skills'] === 0) {
            return [];
        }

        $picked = is_array($input) ? array_values(array_unique(array_filter($input, 'is_string'))) : [];
        $open = array_column(array_filter($this->skills($state), fn ($skill) => ! $skill['proficient']), 'key');
        if (count($picked) !== $feat['skills'] || array_diff($picked, $open) !== []) {
            $this->fail('feat_skills', __('Choose :count skills you aren\'t proficient in yet.', ['count' => $feat['skills']]));
        }
        sort($picked);

        return $picked;
    }

    /** @return list<array{key: string, proficient: bool}> every skill, and whether it's known */
    private function skills(array $state): array
    {
        return $state['system']->entries()->where('kind', 'skill')->orderBy('key')->pluck('key')
            ->map(fn ($key) => ['key' => $key, 'proficient' => in_array($key, $state['skills'], true)])
            ->all();
    }
}
