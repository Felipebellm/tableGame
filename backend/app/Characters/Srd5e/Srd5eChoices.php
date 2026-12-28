<?php

namespace App\Characters\Srd5e;

use App\Models\Character;
use App\Models\SystemEntry;
use Illuminate\Support\Collection;

/**
 * The choices inside class features and species traits, by the SRD 5.2.1 rules:
 *
 * - a Fighter's fighting style (a Paladin's and Ranger's come with their level 2, see Srd5eLevelUp);
 * - the weapons whose mastery property the character can use;
 * - Expertise: skills that add the proficiency bonus twice (Bard, Ranger, Rogue, a Wizard's Scholar);
 * - a Cleric's Divine Order and a Druid's Primal Order;
 * - a Human's skill and Origin feat, and an Elf's Keen Senses skill;
 * - a Warlock's Eldritch Invocations, some with a cantrip or an Origin feat of their own;
 * - a Sorcerer's Metamagic options;
 * - languages: Common and two standard ones for everyone, and one or two more from some classes;
 * - tools: a Bard's instruments, a Monk's tool or instrument, a Soldier's gaming set.
 *
 * How many there are follows from the class, level and species, so the sheet knows what's missing
 * for characters made before these choices existed and after each level. As with spells, there may
 * be fewer than allowed, and the player may change them at any time.
 *
 * Not yet: the two cantrips a Paladin or Ranger can take instead of a fighting style.
 */
class Srd5eChoices
{
    use ReadsEntries;

    private const FIGHTING_STYLE = 'feature.fighter-fighting-style';

    /** How many weapons, when the class table has no Weapon Mastery column. */
    private const MASTERY_DEFAULT = 2;

    /** Expertise by class: the feature that gives it, how many skills at each level, and from which. */
    private const EXPERTISE = [
        'class.bard' => ['from' => 'feature.bard-expertise', 'levels' => [2 => 2, 9 => 2]],
        'class.ranger' => ['from' => 'feature.ranger-deft-explorer', 'levels' => [2 => 1, 9 => 2]],
        'class.rogue' => ['from' => 'feature.rogue-expertise', 'levels' => [1 => 2, 6 => 2]],
        'class.wizard' => ['from' => 'feature.wizard-scholar', 'levels' => [2 => 1], 'only' => [
            'skill.arcana', 'skill.history', 'skill.investigation', 'skill.medicine', 'skill.nature', 'skill.religion',
        ]],
    ];

    /**
     * Divine Order and Primal Order: one role trains for battle, the other knows one more cantrip
     * and adds Wisdom (at least +1) to two kinds of Intelligence checks.
     */
    private const ORDERS = [
        'feature.cleric-divine-order' => [
            'protector' => ['proficiencies' => ['equipment-category.martial-weapons', 'equipment-category.heavy-armor']],
            'thaumaturge' => ['cantrips' => 1, 'checks' => ['skill.arcana', 'skill.religion']],
        ],
        'feature.druid-primal-order' => [
            'magician' => ['cantrips' => 1, 'checks' => ['skill.arcana', 'skill.nature']],
            'warden' => ['proficiencies' => ['equipment-category.martial-weapons', 'equipment-category.medium-armor']],
        ],
    ];

    /** Species traits that teach a skill: from which, or null for any. */
    private const SPECIES_SKILLS = [
        'trait.skillful' => null,
        'trait.keen-senses' => ['skill.insight', 'skill.perception', 'skill.survival'],
    ];

    /** A Human's Versatile: an Origin feat. */
    private const SPECIES_FEAT = 'trait.versatile';

    private const INVOCATIONS = 'feature.warlock-eldritch-invocations';

    /**
     * Cantrips that deal damage or use an attack roll though their data doesn't say so: True
     * Strike makes a weapon attack that deals extra damage, Sorcerous Burst deals several types.
     */
    private const DAMAGE_CANTRIPS = ['spell.true-strike', 'spell.sorcerous-burst'];

    private const ATTACK_CANTRIPS = ['spell.true-strike'];

    /** Eldritch Spear asks for a range of at least this many feet. */
    private const SPEAR_RANGE = 10;

    private const METAMAGIC = 'feature.sorcerer-metamagic';

    /** How many Metamagic options each level adds; the class table only names the feature again. */
    private const METAMAGIC_LEVELS = [2 => 2, 10 => 2, 17 => 2];

    /** Everyone knows Common and two standard languages. */
    private const LANGUAGES = 2;

    /** Languages a feature teaches outright. */
    private const FEATURE_LANGUAGES = [
        'feature.druid-druidic' => 'language.druidic',
        'feature.rogue-thieves-cant' => 'language.thieves-cant',
    ];

    /** Features that teach more languages of the player's choice, rare ones too, and how many. */
    private const EXTRA_LANGUAGES = [
        'feature.rogue-thieves-cant' => 1,
        'feature.ranger-deft-explorer' => 2,
    ];

    /** Tools of the player's choice: how many, and from which categories. */
    private const TOOLS = [
        'class.bard' => ['count' => 3, 'from' => ['musical-instruments']],
        'class.monk' => ['count' => 1, 'from' => ['artisans-tools', 'musical-instruments']],
        'background.soldier' => ['count' => 1, 'from' => ['gaming-sets']],
    ];

    public function __construct(private Srd5eRules $rules) {}

    /** The saved choices, with every field present. */
    public static function chosen(array $build): array
    {
        return ($build['choices'] ?? []) + [
            'fighting_style' => null,
            'mastery' => [],
            'expertise' => [],
            'order' => null,
            'species_skill' => null,
            'species_feat' => null,
            'invocations' => [],
            'metamagic' => [],
            'languages' => [],
            'extra_languages' => [],
            'tools' => ['class' => [], 'background' => []],
        ];
    }

    /** The chosen invocations' keys, each once. */
    public static function invocationKeys(array $build): array
    {
        return array_values(array_unique(array_column(self::chosen($build)['invocations'], 'key')));
    }

    /**
     * The Origin feats learned from invocations (Lessons of the First Ones), with their skills.
     *
     * @return list<array{key: string, skills: list<string>}>
     */
    public static function invocationFeats(array $build): array
    {
        return array_values(array_map(fn ($one) => ['key' => $one['target'], 'skills' => $one['skills'] ?? []],
            array_filter(self::chosen($build)['invocations'], fn ($one) => str_starts_with($one['target'] ?? '', 'feat.'))));
    }

    /** What the chosen Divine or Primal Order gives: proficiencies, cantrips, checks. */
    private static function role(array $build): array
    {
        $order = self::chosen($build)['order'];
        $gives = $order === null ? [] : (collect(self::ORDERS)->first(fn ($roles) => isset($roles[$order]))[$order] ?? []);

        return $gives + ['proficiencies' => [], 'cantrips' => 0, 'checks' => []];
    }

    /** Cantrips known on top of the class table's: a Thaumaturge's or Magician's. */
    public static function extraCantrips(array $build): int
    {
        return self::role($build)['cantrips'];
    }

    /** What the choices add to a skill check: a Thaumaturge's or Magician's Wisdom. */
    public static function checkBonus(array $build, string $skill, int $wisdom): int
    {
        return in_array($skill, self::role($build)['checks'], true) ? max(1, $wisdom) : 0;
    }

    /** Armor, weapon and tool proficiencies from the choices, by entry key. */
    public static function proficiencies(array $build): array
    {
        $tools = self::chosen($build)['tools'];

        return [...self::role($build)['proficiencies'], ...($tools['class'] ?? []), ...($tools['background'] ?? [])];
    }

    /**
     * How many of each choice the character has now, and the feature or trait that gives it.
     *
     * @return array<string, mixed>
     */
    private function open(array $state): array
    {
        $class = $state['class'];
        $features = array_column($state['features'], 'key');
        $traits = array_map(fn ($trait) => "trait.{$trait['index']}", $state['species']->data['traits'] ?? []);
        $having = fn (array $keys) => array_values(array_intersect($keys, [...$features, ...$traits]))[0] ?? null;

        $masteryFrom = collect($features)->first(fn ($key) => str_ends_with($key, '-weapon-mastery'));
        $expertise = self::EXPERTISE[$class->key] ?? null;
        $byNow = fn (array $levels) => collect($levels)->filter(fn ($count, $level) => $level <= $state['level'])->sum();
        $expertiseCount = $byNow($expertise['levels'] ?? []);
        $extraFrom = $having(array_keys(self::EXTRA_LANGUAGES));

        return [
            'fighting_style' => $having([self::FIGHTING_STYLE]),
            'mastery' => $masteryFrom === null ? null : [
                'from' => $masteryFrom,
                'count' => (int) ($this->rules->row($class, $state['level'])['class_specific']['weapon_mastery'] ?? self::MASTERY_DEFAULT),
            ],
            'expertise' => $expertiseCount === 0 ? null : ['from' => $expertise['from'], 'count' => $expertiseCount, 'only' => $expertise['only'] ?? null],
            'order' => $having(array_keys(self::ORDERS)),
            'species_skill' => $having(array_keys(self::SPECIES_SKILLS)),
            'species_feat' => $having([self::SPECIES_FEAT]),
            'invocations' => $having([self::INVOCATIONS]) === null ? null : [
                'from' => self::INVOCATIONS,
                'count' => (int) ($this->rules->row($class, $state['level'])['class_specific']['eldritch_invocations'] ?? 0),
            ],
            'metamagic' => $having([self::METAMAGIC]) === null ? null : ['from' => self::METAMAGIC, 'count' => $byNow(self::METAMAGIC_LEVELS)],
            'extra_languages' => $extraFrom === null ? null : ['from' => $extraFrom, 'count' => self::EXTRA_LANGUAGES[$extraFrom]],
            'tools' => array_filter([
                'class' => self::TOOLS[$class->key] ?? null,
                'background' => self::TOOLS[$state['background']->key] ?? null,
            ]),
        ];
    }

    /** Languages known without choosing: Common, and a Druid's or Rogue's own. */
    private function knownLanguages(array $state): array
    {
        return ['language.common', ...array_values(array_intersect_key(self::FEATURE_LANGUAGES, array_flip(array_column($state['features'], 'key'))))];
    }

    /** Skills known without the choices made here: the species' own and an invocation's feat. */
    private function skillsBefore(array $state): array
    {
        $sources = $state['skill_sources'];
        unset($sources['species_skill'], $sources['species_feat'], $sources['invocations']);

        return array_values(array_unique(array_merge(...array_values($sources))));
    }

    /** The skills a species trait can teach: those it names that aren't known otherwise. */
    private function speciesSkills(array $state, ?string $trait): array
    {
        if ($trait === null) {
            return [];
        }
        $from = self::SPECIES_SKILLS[$trait] ?? $state['system']->entries()->where('kind', 'skill')->orderBy('key')->pluck('key')->all();

        return array_values(array_diff($from, $this->skillsBefore($state)));
    }

    /** Feats open to the level 1 choices: qualified for, and not taken from anywhere else. */
    private function feats(array $state, string $type): Collection
    {
        // The background's and those taken at a level; not the ones being chosen here.
        $taken = array_column(array_filter($state['feats'], fn ($feat) => $feat['from'] === 'background' || $feat['level'] > 1), 'key');

        return (new Srd5eLevelUp($this->rules))->feats($state, 1, array_column($state['features'], 'key'), $taken)
            ->where('type', $type)->values();
    }

    /** Weapons with a mastery property the character can choose: proficient ones, melee for a Barbarian. */
    private function weapons(array $state): Collection
    {
        $proficient = array_column($state['class']->data['proficiencies'] ?? [], 'key');
        $meleeOnly = $state['class']->key === 'class.barbarian';

        return $state['system']->entries()->where('kind', 'equipment')->orderBy('key')->get()
            ->filter(function (SystemEntry $item) use ($proficient, $meleeOnly) {
                $categories = array_column($item->data['equipment_categories'] ?? [], 'key');

                return isset($item->data['mastery']['key'])
                    && array_intersect([$item->key, ...$categories], $proficient) !== []
                    && (! $meleeOnly || in_array('equipment-category.melee-weapons', $categories, true));
            })
            ->keyBy('key');
    }

    /** The tools of $categories the class and background don't give already. */
    private function tools(array $state, array $categories): array
    {
        $given = [...array_column($state['class']->data['proficiencies'] ?? [], 'key'), ...array_column($state['background']->data['proficiencies'] ?? [], 'key')];

        return $state['system']->entries()->where('kind', 'equipment')->orderBy('key')->get()
            ->filter(fn (SystemEntry $item) => array_intersect(array_column($item->data['equipment_categories'] ?? [], 'index'), $categories) !== [])
            ->pluck('key')->diff($given)->values()->all();
    }

    /** @return Collection<string, SystemEntry> every invocation of the system, by key */
    private function invocations(array $state): Collection
    {
        return $state['system']->entries()->where('kind', 'invocation')->orderBy('key')->get()->keyBy('key');
    }

    /**
     * The Warlock cantrips the character knows that an invocation can improve, with the kinds of
     * improvement each allows. A Book of Shadows' cantrips count as Warlock cantrips too, while
     * the character has Pact of the Tome.
     *
     * @return list<array{key: string, targets: list<string>, tome: bool}>
     */
    private function invocationCantrips(array $state): array
    {
        $spells = Srd5eSpells::chosen($state['build']);
        $tome = array_diff($spells['tome']['cantrips'], $spells['cantrips']);

        return $this->entries($state['system'], [...$spells['cantrips'], ...$tome])->sortKeys()
            ->map(function (SystemEntry $spell) use ($tome) {
                $damage = isset($spell->data['damage']) || in_array($spell->key, self::DAMAGE_CANTRIPS, true);
                $attack = isset($spell->data['attack_type']) || in_array($spell->key, self::ATTACK_CANTRIPS, true);
                // "120 feet" is 120; "Touch" and "Self" are 0.
                $range = (int) ($spell->data['range'] ?? 0);

                return ['key' => $spell->key, 'tome' => in_array($spell->key, $tome, true), 'targets' => ! $damage ? [] : array_values(array_filter([
                    'cantrip-damage',
                    $attack ? 'cantrip-attack' : null,
                    $range >= self::SPEAR_RANGE ? 'cantrip-range' : null,
                ]))];
            })
            ->filter(fn ($cantrip) => $cantrip['targets'] !== [])->values()->all();
    }

    /** Whether an invocation's own choice still stands: a cantrip the character knows, a feat with its skills. */
    private function targetSettled(array $chosen, SystemEntry $invocation, array $cantrips, bool $tome): bool
    {
        $target = $chosen['target'] ?? null;

        return match ($invocation->data['target'] ?? null) {
            null => true,
            'origin-feat' => $target !== null && count($chosen['skills'] ?? []) >= (Srd5eLevelUp::FEAT_SKILLS[$target] ?? 0),
            default => $target !== null && $this->allowsTarget($cantrips, $target, $invocation->data['target'], $tome),
        };
    }

    private function allowsTarget(array $cantrips, string $key, string $kind, bool $tome): bool
    {
        return collect($cantrips)->contains(fn ($cantrip) => $cantrip['key'] === $key && in_array($kind, $cantrip['targets'], true) && ($tome || ! $cantrip['tome']));
    }

    /** @return Collection<string, SystemEntry> every Metamagic option of the system, by key */
    private function metamagic(array $state): Collection
    {
        return $state['system']->entries()->where('kind', 'metamagic')->orderBy('key')->get()->keyBy('key');
    }

    /** Every language by key, and whether everyone can choose it. */
    private function languages(array $state): Collection
    {
        // The source doesn't mark Druidic as rare, but the rules' Rare Languages table lists it.
        return $state['system']->entries()->where('kind', 'language')->orderBy('key')->get()
            ->mapWithKeys(fn (SystemEntry $language) => [$language->key => empty($language->data['is_rare']) && $language->key !== 'language.druidic']);
    }

    /** What the Choices page needs: each choice open to the character, its options, and what's chosen. */
    public function options(Character $character, string $locale): array
    {
        $state = $this->rules->state($character);
        $open = $this->open($state);
        $known = $this->knownLanguages($state);
        $languages = $this->languages($state)->reject(fn ($standard, $key) => in_array($key, $known, true));
        $skillsBefore = $this->skillsBefore($state);
        $speciesSkills = $this->speciesSkills($state, $open['species_skill']);

        $options = [
            'class' => $state['class']->key,
            'fighting_style' => $open['fighting_style'] === null ? null : [
                'from' => $open['fighting_style'],
                'options' => $this->feats($state, 'fighting-style')->pluck('key')->all(),
            ],
            'mastery' => $open['mastery'] === null ? null : $open['mastery'] + [
                'options' => $this->weapons($state)->map(fn (SystemEntry $weapon) => ['key' => $weapon->key, 'mastery' => $weapon->data['mastery']['key']])->values()->all(),
            ],
            'expertise' => $open['expertise'],
            'order' => $open['order'] === null ? null : ['from' => $open['order'], 'options' => array_keys(self::ORDERS[$open['order']])],
            'species_skill' => $speciesSkills === [] ? null : ['from' => $open['species_skill'], 'options' => $speciesSkills],
            'species_feat' => $open['species_feat'] === null ? null : [
                'from' => $open['species_feat'],
                'options' => $this->feats($state, 'origin')->map(fn ($feat) => ['key' => $feat['key'], 'skills' => $feat['skills']])->all(),
            ],
            'invocations' => $open['invocations'] === null ? null : $open['invocations'] + $this->invocationOptions($state, $locale),
            'metamagic' => $open['metamagic'] === null ? null : $open['metamagic'] + [
                'options' => $this->metamagic($state)->load('translations')->map(fn (SystemEntry $one) => [
                    'key' => $one->key,
                    'cost' => $one->data['cost'],
                    'summary' => $one->textFor($locale, $state['system']->source_locale)?->summary,
                ])->values()->all(),
            ],
            'languages' => ['known' => $known, 'count' => self::LANGUAGES, 'options' => $languages->filter()->keys()->all()],
            'extra_languages' => $open['extra_languages'] === null ? null : $open['extra_languages'] + ['options' => $languages->keys()->all()],
            'tools' => array_map(fn ($tools) => [
                'count' => $tools['count'],
                'options' => $this->tools($state, $tools['from']),
            ], $open['tools']),
            // Every skill, and whether it's known apart from the species' choices.
            'skills' => $state['system']->entries()->where('kind', 'skill')->orderBy('key')->pluck('key')
                ->map(fn ($key) => ['key' => $key, 'known' => in_array($key, $skillsBefore, true)])->all(),
            'background' => $state['background']->key,
            'species' => $state['species']->key,
            'chosen' => self::chosen($state['build']),
        ];
        $options['names'] = $this->names($state['system'], $this->keysIn($options), $locale);
        // An object even when empty, so the page can always look a source up.
        $options['tools'] = (object) $options['tools'];

        return $options;
    }

    /**
     * The invocations open at this level (what each needs, asks for and does), those later levels
     * open, and what the ones that ask for a cantrip or feat can take.
     */
    private function invocationOptions(array $state, string $locale): array
    {
        $all = $this->invocations($state)->load('translations');
        $open = fn (SystemEntry $one) => ($one->data['level'] ?? 0) <= $state['level'];

        return [
            'options' => $all->filter($open)->map(fn (SystemEntry $one) => [
                'key' => $one->key,
                'requires' => $one->data['requires'] ?? null,
                'target' => $one->data['target'] ?? null,
                'summary' => $one->textFor($locale, $state['system']->source_locale)?->summary,
            ])->values()->all(),
            'later' => $all->reject($open)->map(fn (SystemEntry $one) => ['key' => $one->key, 'level' => $one->data['level']])
                ->sortBy([['level', 'asc'], ['key', 'asc']])->values()->all(),
            'cantrips' => $this->invocationCantrips($state),
            'feats' => $this->feats($state, 'origin')->map(fn ($feat) => ['key' => $feat['key'], 'skills' => $feat['skills'], 'repeatable' => $feat['repeatable']])->all(),
        ];
    }

    /**
     * Check the player's choices and return the build with them. Fewer than allowed is fine; more
     * is not, nor one from outside the options.
     */
    public function apply(Character $character, array $input): array
    {
        $state = $this->rules->state($character);
        $open = $this->open($state);
        $choices = self::chosen([]);

        $style = $input['fighting_style'] ?? null;
        if ($style !== null && ($open['fighting_style'] === null || ! $this->feats($state, 'fighting-style')->contains('key', $style))) {
            $this->fail('fighting_style', __('Choose a fighting style you don\'t have yet.'));
        }
        $choices['fighting_style'] = $style;

        $order = $input['order'] ?? null;
        if ($order !== null && ($open['order'] === null || ! array_key_exists($order, self::ORDERS[$open['order']]))) {
            $this->fail('order', __('Choose one of the two roles.'));
        }
        $choices['order'] = $order;

        $skill = $input['species_skill'] ?? null;
        if ($skill !== null && ! in_array($skill, $this->speciesSkills($state, $open['species_skill']), true)) {
            $this->fail('species_skill', __('Choose a skill this trait offers that you aren\'t proficient in yet.'));
        }
        $choices['species_skill'] = $skill;
        $choices['species_feat'] = $this->checkSpeciesFeat($state, $open, $input['species_feat'] ?? null, $skill);

        $choices['invocations'] = $this->checkInvocations($state, $open['invocations'], $input['invocations'] ?? [], $choices);

        $choices['metamagic'] = $this->pick($input['metamagic'] ?? [], $open['metamagic'] === null ? [] : $this->metamagic($state)->keys()->all(),
            $open['metamagic']['count'] ?? 0, [], 'metamagic', __('Choose up to :count Metamagic options.', ['count' => $open['metamagic']['count'] ?? 0]));

        $choices['mastery'] = $this->pick($input['mastery'] ?? [], $open['mastery'] === null ? [] : $this->weapons($state)->keys()->all(),
            $open['mastery']['count'] ?? 0, [], 'mastery', __('Choose up to :count weapons you are proficient with.', ['count' => $open['mastery']['count'] ?? 0]));

        $languages = $this->languages($state)->diffKeys(array_flip($this->knownLanguages($state)));
        $choices['languages'] = $this->pick($input['languages'] ?? [], $languages->filter()->keys()->all(), self::LANGUAGES, [], 'languages',
            __('Choose up to :count standard languages.', ['count' => self::LANGUAGES]));
        $choices['extra_languages'] = $this->pick($input['extra_languages'] ?? [], $languages->keys()->all(),
            $open['extra_languages']['count'] ?? 0, $choices['languages'], 'extra_languages', __('Choose up to :count more languages you don\'t know yet.', ['count' => $open['extra_languages']['count'] ?? 0]));

        foreach (['class', 'background'] as $source) {
            $tools = $open['tools'][$source] ?? ['count' => 0, 'from' => []];
            $choices['tools'][$source] = $this->pick($input['tools'][$source] ?? [], $tools['count'] === 0 ? [] : $this->tools($state, $tools['from']),
                $tools['count'], [], "tools.{$source}", __('Choose up to :count tools from this list.', ['count' => $tools['count']]));
        }

        // Expertise needs proficiency, which the species' skill and feat may just have given.
        $build = ['choices' => $choices] + $state['build'];
        $after = $this->rules->state((clone $character)->forceFill(['build' => $build]));
        $skills = $open['expertise'] === null ? [] : array_intersect($after['skills'], $open['expertise']['only'] ?? $after['skills']);
        $build['choices']['expertise'] = $this->pick($input['expertise'] ?? [], $skills, $open['expertise']['count'] ?? 0, [], 'expertise',
            __('Choose up to :count skills you are proficient in for Expertise.', ['count' => $open['expertise']['count'] ?? 0]));

        // Leaving Thaumaturge or Magician takes its extra cantrip along.
        if (isset($build['spells']['cantrips'])) {
            $build['spells']['cantrips'] = array_slice($build['spells']['cantrips'], 0, (new Srd5eSpells($this->rules))->limits($after)['cantrips']);
        }

        return $build;
    }

    /** @return array{key: string, skills: list<string>}|null */
    private function checkSpeciesFeat(array $state, array $open, mixed $input, ?string $speciesSkill): ?array
    {
        $key = is_array($input) ? ($input['key'] ?? null) : null;
        if ($key === null) {
            return null;
        }
        $feat = $open['species_feat'] === null ? null : $this->feats($state, 'origin')->firstWhere('key', $key);
        if ($feat === null) {
            $this->fail('species_feat', __('Choose an Origin feat you don\'t have yet.'));
        }

        $skills = $state['system']->entries()->where('kind', 'skill')->pluck('key')->diff([...$this->skillsBefore($state), $speciesSkill])->all();

        return ['key' => $key, 'skills' => $feat['skills'] === 0 ? [] : $this->pick($input['skills'] ?? [], $skills, $feat['skills'], [], 'species_feat',
            __('Choose :count skills you aren\'t proficient in yet.', ['count' => $feat['skills']]))];
    }

    /**
     * The invocations picked, each { key, target?, skills? }: ones this level opens, along with the
     * invocation they need, each once unless it's repeatable with another cantrip or feat.
     * $choices holds the species' choices already checked, which a feat learned here can't repeat.
     */
    private function checkInvocations(array $state, ?array $open, mixed $input, array $choices): array
    {
        $picked = array_values(array_filter(is_array($input) ? $input : [], fn ($one) => is_array($one) && is_string($one['key'] ?? null)));
        $count = $open['count'] ?? 0;
        if (count($picked) > $count) {
            $this->fail('invocations', __('Choose up to :count invocations.', ['count' => $count]));
        }
        if ($picked === []) {
            return [];
        }

        $all = $this->invocations($state);
        $keys = array_column($picked, 'key');
        $cantrips = $this->invocationCantrips($state);
        $feats = $this->feats($state, 'origin')->keyBy('key');
        $allSkills = $state['system']->entries()->where('kind', 'skill')->pluck('key');
        $knownSkills = [...$this->skillsBefore($state), $choices['species_skill'], ...($choices['species_feat']['skills'] ?? [])];

        $checked = [];
        foreach ($picked as $one) {
            $entry = $all[$one['key']] ?? null;
            $data = $entry->data ?? [];
            if ($entry === null || ($data['level'] ?? 0) > $state['level'] || (isset($data['requires']) && ! in_array($data['requires'], $keys, true))) {
                $this->fail('invocations', __('Choose invocations whose prerequisites you meet.'));
            }
            $kind = $data['target'] ?? null;
            $target = $kind !== null && is_string($one['target'] ?? null) ? $one['target'] : null;
            $result = ['key' => $one['key'], 'target' => $target];

            if ($kind === 'origin-feat' && $target !== null) {
                $feat = $feats[$target] ?? null;
                if ($feat === null || (! $feat['repeatable'] && $target === ($choices['species_feat']['key'] ?? null))) {
                    $this->fail('invocations', __('Choose an Origin feat you don\'t have yet.'));
                }
                $result['skills'] = $feat['skills'] === 0 ? [] : $this->pick($one['skills'] ?? [], $allSkills->diff($knownSkills)->all(), $feat['skills'], [], 'invocations',
                    __('Choose :count skills you aren\'t proficient in yet.', ['count' => $feat['skills']]));
            } elseif ($kind !== null && $kind !== 'origin-feat') {
                $tome = in_array(Srd5eSpells::TOME, $keys, true);
                $eligible = array_filter($cantrips, fn ($cantrip) => $this->allowsTarget($cantrips, $cantrip['key'], $kind, $tome));
                if ($eligible === [] || ($target !== null && ! $this->allowsTarget($cantrips, $target, $kind, $tome))) {
                    $this->fail('invocations', __('Choose a cantrip you know that this invocation can improve.'));
                }
            }
            // The same one again needs another cantrip or feat, so only repeatable ones can come back.
            if (in_array([$one['key'], $target], array_map(fn ($done) => [$done['key'], $done['target']], $checked), true)) {
                $this->fail('invocations', __('Choose each invocation once, or with a different cantrip or feat.'));
            }
            $checked[] = $result;
        }
        usort($checked, fn ($a, $b) => [$a['key'], $a['target']] <=> [$b['key'], $b['target']]);

        return $checked;
    }

    /** The choices part of the sheet: what's chosen (languages apart) and what's still missing. */
    public function sheet(array $state): array
    {
        $open = $this->open($state);
        $chosen = self::chosen($state['build']);
        $weapons = $this->entries($state['system'], $chosen['mastery']);
        $metamagic = $this->entries($state['system'], $chosen['metamagic']);
        $featSkills = Srd5eLevelUp::FEAT_SKILLS[$chosen['species_feat']['key'] ?? ''] ?? 0;
        // An invocation whose cantrip was swapped away on the Spells page asks for one again.
        $invocations = $this->entries($state['system'], self::invocationKeys($state['build']));
        $cantrips = $invocations->isEmpty() ? [] : $this->invocationCantrips($state);
        $tome = $invocations->has(Srd5eSpells::TOME);
        $unsettled = array_filter($chosen['invocations'], fn ($one) => isset($invocations[$one['key']]) && ! $this->targetSettled($one, $invocations[$one['key']], $cantrips, $tome));
        $left = fn (?int $count, array $picked) => max(0, ($count ?? 0) - count($picked));

        $missing = [
            'fighting_style' => $open['fighting_style'] !== null && $chosen['fighting_style'] === null,
            'mastery' => $left($open['mastery']['count'] ?? 0, $chosen['mastery']),
            'expertise' => $left($open['expertise']['count'] ?? 0, $state['expertise']),
            'order' => $open['order'] !== null && $chosen['order'] === null,
            'species_skill' => $chosen['species_skill'] === null && $this->speciesSkills($state, $open['species_skill']) !== [],
            'species_feat' => $open['species_feat'] !== null && ($chosen['species_feat'] === null || count($chosen['species_feat']['skills']) < $featSkills),
            'invocations' => $left($open['invocations']['count'] ?? 0, $chosen['invocations']),
            'invocation_targets' => array_values(array_unique(array_column($unsettled, 'key'))),
            'metamagic' => $left($open['metamagic']['count'] ?? 0, $chosen['metamagic']),
            'languages' => $left(self::LANGUAGES, $chosen['languages']) + $left($open['extra_languages']['count'] ?? 0, $chosen['extra_languages']),
            'tools' => $left($open['tools']['class']['count'] ?? 0, $chosen['tools']['class']) + $left($open['tools']['background']['count'] ?? 0, $chosen['tools']['background']),
        ];

        return [
            'fighting_style' => $chosen['fighting_style'],
            'mastery' => array_map(fn ($key) => ['key' => $key, 'mastery' => $weapons->get($key)?->data['mastery']['key'] ?? null], $chosen['mastery']),
            'expertise' => $state['expertise'],
            'order' => $chosen['order'],
            'species_skill' => $chosen['species_skill'],
            'species_feat' => $chosen['species_feat'],
            'invocations' => $chosen['invocations'],
            'metamagic' => array_map(fn ($key) => ['key' => $key, 'cost' => $metamagic->get($key)?->data['cost'] ?? null], $chosen['metamagic']),
            // The features and traits behind the choices, to name them by.
            'from' => [
                'order' => $open['order'],
                'species_skill' => $open['species_skill'],
                'species_feat' => $open['species_feat'],
                'invocations' => $open['invocations']['from'] ?? null,
                'metamagic' => $open['metamagic']['from'] ?? null,
            ],
            'missing' => $missing,
            'complete' => array_filter($missing) === [],
        ];
    }

    /** Every language the character knows. */
    public function knows(array $state): array
    {
        $chosen = self::chosen($state['build']);

        return array_values(array_unique([...$this->knownLanguages($state), ...$chosen['languages'], ...$chosen['extra_languages']]));
    }
}
