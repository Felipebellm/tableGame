<?php

namespace App\Characters\Srd5e;

use App\Models\Character;
use App\Models\SystemEntry;
use Illuminate\Support\Collection;

/**
 * Spells by the SRD 5.2.1 rules. The class table sets how many cantrips and prepared spells a
 * character has and the highest spell level it has slots for; the class's spell list says which
 * spells. On top of those:
 *
 * - a Wizard prepares from a spellbook: six level 1 spells at level 1 and two more each level,
 *   each of a level it had slots for when gained, plus spells the game master adds as found;
 * - a subclass's spell table (Life Domain, Oath of Devotion, Draconic, Fiend, Circle of the Land)
 *   gives spells always prepared, which don't count against the limit, and so do some class
 *   features (a Ranger's Hunter's Mark, a Paladin's Divine Smite and Find Steed);
 * - a Bard from level 10 (Magical Secrets) also prepares from the Cleric, Druid and Wizard lists;
 * - each Magic Initiate gives two cantrips and one level 1 spell from one list, with its own
 *   spellcasting ability;
 * - a species' lineage (Elf, Gnome, Tiefling) gives cantrips and, at levels 3 and 5, spells always
 *   prepared, cast with one ability the player picks; a High Elf may trade its cantrip for another
 *   Wizard cantrip. These don't count against the class's limits either;
 * - a Warlock's invocations: some cast one spell without a slot, and Pact of the Tome adds three
 *   cantrips and two level 1 rituals from any class's list;
 * - some features let the player pick a few spells more (PICKS): a Warlock's Mystic Arcanum, a
 *   Wizard's Spell Mastery and Signature Spells, a Lore Bard's Magical Discoveries, and the two
 *   cantrips a Paladin or Ranger can take instead of a fighting style feat.
 *
 * Choices are kept whenever the player saves them; there may be fewer than the limits allow, and
 * the sheet says what's missing. Rests aren't tracked, so changing is allowed at any time.
 */
class Srd5eSpells
{
    use ReadsEntries;

    /** Subclass spell tables: always prepared from the class level given. Written in the features' text only. */
    public const SUBCLASS_SPELLS = [
        'feature.life-domain-spells' => [
            3 => ['spell.aid', 'spell.bless', 'spell.cure-wounds', 'spell.lesser-restoration'],
            5 => ['spell.mass-healing-word', 'spell.revivify'],
            7 => ['spell.aura-of-life', 'spell.death-ward'],
            9 => ['spell.greater-restoration', 'spell.mass-cure-wounds'],
        ],
        'feature.devotion-oath-of-devotion-spells' => [
            3 => ['spell.protection-from-evil-and-good', 'spell.shield-of-faith'],
            5 => ['spell.aid', 'spell.zone-of-truth'],
            9 => ['spell.beacon-of-hope', 'spell.dispel-magic'],
            13 => ['spell.freedom-of-movement', 'spell.guardian-of-faith'],
            17 => ['spell.commune', 'spell.flame-strike'],
        ],
        'feature.draconic-sorcery-draconic-spells' => [
            3 => ['spell.alter-self', 'spell.chromatic-orb', 'spell.command', 'spell.dragons-breath'],
            5 => ['spell.fear', 'spell.fly'],
            7 => ['spell.arcane-eye', 'spell.charm-monster'],
            9 => ['spell.legend-lore', 'spell.summon-dragon'],
        ],
        'feature.fiend-patron-fiend-spells' => [
            3 => ['spell.burning-hands', 'spell.command', 'spell.scorching-ray', 'spell.suggestion'],
            5 => ['spell.fireball', 'spell.stinking-cloud'],
            7 => ['spell.fire-shield', 'spell.wall-of-fire'],
            9 => ['spell.geas', 'spell.insect-plague'],
        ],
    ];

    /** The same, from a class feature. */
    public const CLASS_SPELLS = [
        'feature.bard-words-of-creation' => [20 => ['spell.power-word-heal', 'spell.power-word-kill']],
        'feature.druid-druidic' => [1 => ['spell.speak-with-animals']],
        'feature.paladin-paladins-smite' => [2 => ['spell.divine-smite']],
        'feature.paladin-faithful-steed' => [5 => ['spell.find-steed']],
        'feature.ranger-favored-enemy' => [1 => ['spell.hunters-mark']],
        'feature.warlock-contact-patron' => [9 => ['spell.contact-other-plane']],
    ];

    /** Circle of the Land: the land chosen (at each Long Rest) picks the table. */
    public const LAND_FEATURE = 'feature.land-circle-of-the-land-spells';

    public const LAND_SPELLS = [
        'arid' => [3 => ['spell.blur', 'spell.burning-hands', 'spell.fire-bolt'], 5 => ['spell.fireball'], 7 => ['spell.blight'], 9 => ['spell.wall-of-stone']],
        'polar' => [3 => ['spell.fog-cloud', 'spell.hold-person', 'spell.ray-of-frost'], 5 => ['spell.sleet-storm'], 7 => ['spell.ice-storm'], 9 => ['spell.cone-of-cold']],
        'temperate' => [3 => ['spell.misty-step', 'spell.shocking-grasp', 'spell.sleep'], 5 => ['spell.lightning-bolt'], 7 => ['spell.freedom-of-movement'], 9 => ['spell.tree-stride']],
        'tropical' => [3 => ['spell.acid-splash', 'spell.ray-of-sickness', 'spell.web'], 5 => ['spell.stinking-cloud'], 7 => ['spell.polymorph'], 9 => ['spell.insect-plague']],
    ];

    /**
     * Spells the player picks for a feature, on top of the class's limits.
     * - from, at: the feature, and the class level that opens the pick when it isn't the feature's;
     * - style: only for a character who chose this instead of a fighting style feat;
     * - count, levels: how many, and from which spell level to which (null: the highest slot);
     * - lists: the class lists to pick from, or null for the Wizard's own spellbook;
     * - action: only spells cast with an action;
     * - cast: how it's cast without a slot, if it is: 'once' per Long Rest, once per 'rest', short
     *   ones too, or 'at-will', always at the spell's lowest level;
     * - prepared: whether the spells also count as prepared, so slots cast them.
     */
    private const PICKS = [
        'arcanum-6' => ['from' => 'feature.warlock-mystic-arcanum', 'at' => 11, 'count' => 1, 'levels' => [6, 6], 'lists' => ['warlock'], 'cast' => 'once', 'prepared' => false],
        'arcanum-7' => ['from' => 'feature.warlock-mystic-arcanum', 'at' => 13, 'count' => 1, 'levels' => [7, 7], 'lists' => ['warlock'], 'cast' => 'once', 'prepared' => false],
        'arcanum-8' => ['from' => 'feature.warlock-mystic-arcanum', 'at' => 15, 'count' => 1, 'levels' => [8, 8], 'lists' => ['warlock'], 'cast' => 'once', 'prepared' => false],
        'arcanum-9' => ['from' => 'feature.warlock-mystic-arcanum', 'at' => 17, 'count' => 1, 'levels' => [9, 9], 'lists' => ['warlock'], 'cast' => 'once', 'prepared' => false],
        'mastery-1' => ['from' => 'feature.wizard-spell-mastery', 'count' => 1, 'levels' => [1, 1], 'action' => true, 'cast' => 'at-will'],
        'mastery-2' => ['from' => 'feature.wizard-spell-mastery', 'count' => 1, 'levels' => [2, 2], 'action' => true, 'cast' => 'at-will'],
        'signature' => ['from' => 'feature.wizard-signature-spells', 'count' => 2, 'levels' => [3, 3], 'cast' => 'rest'],
        'discoveries' => ['from' => 'feature.lore-magical-discoveries', 'count' => 2, 'levels' => [0, null], 'lists' => ['cleric', 'druid', 'wizard']],
        'blessed-warrior' => ['from' => 'feature.paladin-fighting-style', 'style' => 'blessed-warrior', 'count' => 2, 'levels' => [0, 0], 'lists' => ['cleric']],
        'druidic-warrior' => ['from' => 'feature.ranger-fighting-style', 'style' => 'druidic-warrior', 'count' => 2, 'levels' => [0, 0], 'lists' => ['druid']],
    ];

    /** Classes that prepare from a spellbook, and how it grows. */
    private const SPELLBOOK_CLASSES = ['class.wizard'];

    private const SPELLBOOK_START = 6;

    private const SPELLBOOK_PER_LEVEL = 2;

    /** Magical Secrets: the Bard's lists open up. */
    private const MAGICAL_SECRETS = 'feature.bard-magical-secrets';

    private const SECRET_LISTS = ['bard', 'cleric', 'druid', 'wizard'];

    public const INITIATE_FEAT = 'feat.magic-initiate';

    public const INITIATE_LISTS = ['cleric', 'druid', 'wizard'];

    public const INITIATE_ABILITIES = ['int', 'wis', 'cha'];

    private const INITIATE_CANTRIPS = 2;

    /** Species traits whose spells are cast with one ability, chosen with the lineage. */
    public const SPECIES_ABILITY_TRAITS = ['trait.elven-lineage', 'trait.gnomish-lineage', 'trait.fiendish-legacy'];

    /** Intelligence, Wisdom or Charisma, as for Magic Initiate. */
    public const SPECIES_ABILITIES = self::INITIATE_ABILITIES;

    /** Species spells written only in a trait's text: a Tiefling's Thaumaturgy. */
    private const TRAIT_SPELLS = ['trait.otherworldly-presence' => ['spell.thaumaturgy']];

    /** A High Elf may trade the lineage's cantrip for another from this class's list. */
    private const SWAP_CANTRIP = ['trait.high-elf-cantrip-versatility' => 'wizard'];

    /** The invocation whose Book of Shadows holds cantrips and rituals of any class. */
    public const TOME = 'invocation.pact-of-the-tome';

    public function __construct(private Srd5eRules $rules) {}

    /**
     * How many spells of each kind the character has, the highest level it can prepare, which
     * class lists it draws from and, for a Wizard, how big the spellbook is and how many spells of
     * each level and higher it can hold.
     */
    public function limits(array $state): array
    {
        $class = $state['class'];
        $row = $this->rules->row($class, $state['level']);
        $caster = isset($class->data['spellcasting']) && isset($row['spellcasting']);
        $maxLevel = $caster ? (int) max([0, ...array_map('intval', array_keys(Srd5eRules::slots($row)))]) : 0;
        $lists = in_array(self::MAGICAL_SECRETS, array_column($state['features'], 'key'), true)
            ? self::SECRET_LISTS
            : [isset($class->data['spellcasting']) ? str_replace('class.', '', $class->key) : null];

        $spellbook = null;
        if ($caster && in_array($class->key, self::SPELLBOOK_CLASSES, true)) {
            // A spell gained at a level must be of a level the character had slots for then: so
            // spells of level s and up can come only from the levels gained since s opened.
            $capacity = [];
            foreach (range(1, $maxLevel) as $spellLevel) {
                $opened = collect($class->data['levels'] ?? [])
                    ->first(fn ($levelRow) => ($levelRow['spellcasting']["spell_slots_level_{$spellLevel}"] ?? 0) > 0)['level'] ?? 1;
                $capacity[(string) $spellLevel] = $spellLevel === 1
                    ? self::SPELLBOOK_START + self::SPELLBOOK_PER_LEVEL * ($state['level'] - 1)
                    : self::SPELLBOOK_PER_LEVEL * ($state['level'] - $opened + 1);
            }
            $spellbook = ['size' => $capacity['1'], 'capacity' => (object) $capacity];
        }

        return [
            'caster' => $caster,
            'cantrips' => $caster ? (int) ($row['spellcasting']['cantrips_known'] ?? 0) + Srd5eChoices::extraCantrips($state['build']) : 0,
            'prepared' => $caster ? (int) ($row['spellcasting']['prepared_spells'] ?? 0) : 0,
            'max_level' => $maxLevel,
            'lists' => array_values(array_filter($lists)),
            'spellbook' => $spellbook,
        ];
    }

    /** The saved choices, with every field present. */
    public static function chosen(array $build): array
    {
        return ($build['spells'] ?? []) + [
            'cantrips' => [],
            'prepared' => [],
            'spellbook' => [],
            'found' => [],
            'land' => null,
            'initiate' => [],
            'species' => ['ability' => null, 'cantrip' => null],
            'tome' => ['cantrips' => [], 'rituals' => []],
            'picks' => [],
        ];
    }

    /**
     * The spells the character's features let the player pick now, by id (see PICKS).
     *
     * @return array<string, array{id: string, from: string, style: ?string, count: int, levels: array{0: int, 1: int}, lists: ?list<string>, action: bool, cast: ?string, prepared: bool}>
     */
    private function picks(array $state, int $maxLevel): array
    {
        $features = array_column($state['features'], 'key');
        $styles = array_column($state['build']['levels'] ?? [], 'fighting_style');

        $open = [];
        foreach (self::PICKS as $id => $rule) {
            if (in_array($rule['from'], $features, true) && ($rule['at'] ?? 1) <= $state['level'] && (! isset($rule['style']) || in_array($rule['style'], $styles, true))) {
                $open[$id] = ['id' => $id, 'from' => $rule['from'], 'style' => $rule['style'] ?? null, 'count' => $rule['count'],
                    'levels' => [$rule['levels'][0], $rule['levels'][1] ?? $maxLevel], 'lists' => $rule['lists'] ?? null,
                    'action' => $rule['action'] ?? false, 'cast' => $rule['cast'] ?? null, 'prepared' => $rule['prepared'] ?? true];
            }
        }

        return $open;
    }

    /** The spells a pick can be: of its lists, or of the spellbook's class, for which $book narrows them down. */
    private function pickable(Collection $spells, array $pick, array $classLists, ?array $book = null): array
    {
        $keys = $this->ofLists($spells, $pick['lists'] ?? $classLists, ...$pick['levels']);

        return array_values(array_filter($keys, fn ($key) => (! $pick['action'] || ($spells[$key]->data['casting_time'] ?? null) === 'Action')
            && ($pick['lists'] !== null || $book === null || in_array($key, $book, true))));
    }

    /** The option a Fighting Style feature gives next to the feats, by the feature's key. */
    public static function styleOption(string $feature): ?string
    {
        return collect(self::PICKS)->first(fn ($rule) => isset($rule['style']) && $rule['from'] === $feature)['style'] ?? null;
    }

    /**
     * What the chosen invocations bring: spells cast without a slot (at will, or once per Long
     * Rest) and how many cantrips and rituals a Book of Shadows holds, null without one.
     *
     * @return array{spells: list<array{key: string, uses: string, from: string}>, tome: ?array{cantrips: int, rituals: int}}
     */
    private function invocations(array $state): array
    {
        $entries = $this->entries($state['system'], Srd5eChoices::invocationKeys($state['build']))->sortKeys();

        return [
            'spells' => $entries->flatMap(fn (SystemEntry $one) => array_map(fn ($spell) => $spell + ['from' => $one->key], $one->data['spells'] ?? []))->values()->all(),
            'tome' => ($entries[self::TOME] ?? null)?->data['tome'],
        ];
    }

    /** Every spell of $level any class has, rituals only when asked: what a Book of Shadows can hold. */
    private function tomeSpells(Collection $spells, int $level, bool $rituals): array
    {
        return $spells->filter(fn (SystemEntry $spell) => ($spell->data['level'] ?? 0) === $level && ! empty($spell->data['classes']) && (! $rituals || ! empty($spell->data['ritual'])))
            ->keys()->sort()->values()->all();
    }

    /**
     * What the species and its lineage give: cantrips known and spells always prepared up to the
     * character's level (each cast once per Long Rest without a slot, or Proficiency Bonus times
     * for a Forest Gnome), the spells later levels bring, the trait that sets their ability, and
     * the cantrip a High Elf may trade, with $swap as the one traded for. Null without any.
     *
     * Each spell names the entry it comes from: the lineage, or the species itself (Thaumaturgy).
     *
     * @return ?array{lineage: string, trait: string, cantrips: list<array>, spells: list<array>, upcoming: list<array>, swap: ?array}
     */
    public function species(array $state, ?string $swap = null): ?array
    {
        $traits = [];
        foreach (array_filter([$state['species'], $state['subspecies']]) as $entry) {
            foreach ($entry->data['traits'] ?? [] as $trait) {
                $traits["trait.{$trait['index']}"] = ['from' => $entry->key, 'level' => (int) ($trait['level'] ?? 1)];
            }
        }
        $abilityTrait = array_values(array_intersect(self::SPECIES_ABILITY_TRAITS, array_keys($traits)))[0] ?? null;
        if ($abilityTrait === null) {
            return null;
        }

        $entries = $this->entries($state['system'], array_keys($traits));
        $given = [];
        $swapping = null;
        foreach ($traits as $key => $trait) {
            $spells = array_map(fn ($spell) => [
                'key' => "spell.{$spell['spell']['index']}",
                'uses' => ($spell['uses'] ?? null) === 'Proficiency Bonus' ? 'proficiency' : 'once',
            ], ($entries[$key] ?? null)?->data['spells'] ?? []);
            foreach (self::TRAIT_SPELLS[$key] ?? [] as $spellKey) {
                $spells[] = ['key' => $spellKey, 'uses' => 'once'];
            }
            foreach ($spells as $spell) {
                if (isset(self::SWAP_CANTRIP[$key])) {
                    $swapping = ['trait' => $key, 'default' => $spell['key'], 'list' => self::SWAP_CANTRIP[$key]];
                    $spell['key'] = $swap ?? $spell['key'];
                }
                $given[] = $spell + ['from' => $trait['from'], 'trait' => $key, 'level' => $trait['level']];
            }
        }
        if ($given === []) {
            return null;
        }

        $levels = $this->entries($state['system'], array_column($given, 'key'))->map(fn (SystemEntry $spell) => (int) ($spell->data['level'] ?? 0));
        $now = array_filter($given, fn ($spell) => $spell['level'] <= $state['level']);
        $only = fn (array $spell, array $fields) => array_intersect_key($spell, array_flip($fields));

        return [
            'lineage' => $state['subspecies']->key ?? $state['species']->key,
            'trait' => $abilityTrait,
            'cantrips' => array_values(array_map(fn ($spell) => $only($spell, ['key', 'from', 'trait']),
                array_filter($now, fn ($spell) => ($levels[$spell['key']] ?? 0) === 0))),
            'spells' => array_values(array_map(fn ($spell) => $only($spell, ['key', 'from', 'trait', 'uses']),
                array_filter($now, fn ($spell) => ($levels[$spell['key']] ?? 0) > 0))),
            'upcoming' => array_values(array_map(fn ($spell) => $only($spell, ['key', 'from', 'level']),
                array_filter($given, fn ($spell) => $spell['level'] > $state['level']))),
            'swap' => $swapping,
        ];
    }

    /**
     * The character's Magic Initiate feats, by where each came from ("background", "species" for
     * a Human's Versatile, "invocation" for a Warlock's Lessons of the First Ones, or the level it
     * was taken at), with the list a background fixes ("Magic Initiate (Wizard)").
     *
     * @return array<string, array{source: string, list: ?string}>
     */
    public function initiates(array $state): array
    {
        $found = [];
        foreach ($state['feats'] as $feat) {
            if ($feat['key'] !== self::INITIATE_FEAT) {
                continue;
            }
            $source = in_array($feat['from'], ['background', 'species', 'invocation'], true) ? $feat['from'] : (string) $feat['level'];
            $note = $feat['from'] === 'background' ? strtolower($state['background']->data['feat']['note'] ?? '') : '';
            $found[$source] = ['source' => $source, 'list' => in_array($note, self::INITIATE_LISTS, true) ? $note : null];
        }

        return $found;
    }

    /** Spells always prepared from the class's and subclass's tables (and the land, for Circle of the Land). */
    public function always(array $state, ?string $land): array
    {
        $features = array_column($state['features'], 'key');
        $tables = array_intersect_key(self::CLASS_SPELLS + self::SUBCLASS_SPELLS, array_flip($features));
        if ($land !== null && in_array(self::LAND_FEATURE, $features, true)) {
            $tables[self::LAND_FEATURE] = self::LAND_SPELLS[$land] ?? [];
        }

        $always = [];
        foreach ($tables as $feature => $table) {
            foreach ($table as $level => $keys) {
                if ($level <= $state['level']) {
                    foreach ($keys as $key) {
                        $always[$key] ??= ['key' => $key, 'from' => $feature];
                    }
                }
            }
        }

        return array_values($always);
    }

    /** What the Spells page needs: the limits, every spell that can be chosen, and the choices so far. */
    public function options(Character $character, string $locale): array
    {
        $state = $this->rules->state($character);
        $limits = $this->limits($state);
        $chosen = self::chosen($state['build']);
        $spells = $this->spells($state);
        $initiates = $this->initiates($state);
        $hasLand = in_array(self::LAND_FEATURE, array_column($state['features'], 'key'), true);
        $species = $this->species($state, $chosen['species']['cantrip'] ?? null);
        if ($species['swap'] ?? null) {
            $species['swap']['options'] = $this->ofLists($spells, [$species['swap']['list']], 0, 0);
        }

        $invocations = $this->invocations($state);
        $picks = array_map(fn ($pick) => $pick + ['options' => $this->pickable($spells, $pick, $limits['lists'])], $this->picks($state, $limits['max_level']));

        $options = [
            'class' => $state['class']->key,
            'limits' => $limits,
            'chosen' => $chosen,
            'cantrips' => $limits['cantrips'] > 0 ? $this->ofLists($spells, $limits['lists'], 0, 0) : [],
            'spells' => $limits['max_level'] > 0 ? $this->ofLists($spells, $limits['lists'], 1, $limits['max_level']) : [],
            'always' => $this->always($state, $chosen['land']),
            'land' => $hasLand ? [
                'feature' => self::LAND_FEATURE,
                'options' => collect(self::LAND_SPELLS)->map(fn ($table) => collect($table)
                    ->filter(fn ($keys, $level) => $level <= $state['level'])->flatten()->values()->all())->all(),
            ] : null,
            'initiate' => array_values($initiates),
            'initiate_lists' => $initiates === [] ? (object) [] : collect(self::INITIATE_LISTS)->mapWithKeys(fn ($list) => [$list => [
                'cantrips' => $this->ofLists($spells, [$list], 0, 0),
                'spells' => $this->ofLists($spells, [$list], 1, 1),
            ]])->all(),
            'species' => $species,
            'invocations' => $invocations['spells'],
            'tome' => $invocations['tome'] === null ? null : [
                'from' => self::TOME,
                'limits' => $invocations['tome'],
                'cantrips' => $this->tomeSpells($spells, 0, false),
                'rituals' => $this->tomeSpells($spells, 1, true),
            ],
            // Without lists, only the ones in the spellbook, which the page has at hand.
            'picks' => array_values($picks),
            'scores' => $state['scores'],
        ];

        $keys = array_merge(
            $this->keysIn($options),
            array_map(fn ($list) => "class.{$list}", self::INITIATE_LISTS),
            array_map(fn ($ability) => "ability.{$ability}", self::INITIATE_ABILITIES),
            [self::INITIATE_FEAT],
        );
        $options['names'] = $this->names($state['system'], $keys, $locale);
        // By key: only() would read the dots in "spell.fire-bolt" as a path.
        $options['spell_info'] = $spells->intersectByKeys(array_flip($this->keysIn([$options['cantrips'], $options['spells'], $options['always'], $options['initiate_lists'], $options['invocations'], $options['tome'] ?? [], $options['picks'], $species ?? [], $chosen])))
            ->map(fn (SystemEntry $spell) => [
                'level' => (int) ($spell->data['level'] ?? 0),
                'school' => $spell->data['school']['index'] ?? null,
                'ritual' => (bool) ($spell->data['ritual'] ?? false),
                'concentration' => (bool) ($spell->data['concentration'] ?? false),
            ]);

        return $options;
    }

    /**
     * Check the player's spells and return the build with them. Fewer than the limits is fine;
     * more is not, nor a spell from outside the lists.
     */
    public function apply(Character $character, array $input): array
    {
        $state = $this->rules->state($character);
        $limits = $this->limits($state);
        $chosen = self::chosen($state['build']);
        $spells = $this->spells($state);
        $hasLand = in_array(self::LAND_FEATURE, array_column($state['features'], 'key'), true);

        $land = $input['land'] ?? null;
        if ($land !== null && (! $hasLand || ! array_key_exists($land, self::LAND_SPELLS))) {
            $this->fail('land', __('Choose one of the lands.'));
        }
        $always = array_column($this->always($state, $land), 'key');

        // The species' spells first: a class choice can't repeat one.
        $speciesChoice = ['ability' => null, 'cantrip' => null];
        $species = $this->species($state);
        if ($species !== null) {
            $given = is_array($input['species'] ?? null) ? $input['species'] : [];
            $ability = $given['ability'] ?? null;
            if ($ability !== null && ! in_array($ability, self::SPECIES_ABILITIES, true)) {
                $this->fail('species', __('Species spells use Intelligence, Wisdom or Charisma.'));
            }
            $cantrip = $given['cantrip'] ?? null;
            if ($cantrip !== null && ($species['swap'] === null || ! in_array($cantrip, $this->ofLists($spells, [$species['swap']['list']], 0, 0), true))) {
                $this->fail('species', __('Choose a cantrip from the Wizard spell list.'));
            }
            // Keeping the lineage's own cantrip is no trade.
            $cantrip = $cantrip === ($species['swap']['default'] ?? null) ? null : $cantrip;
            $speciesChoice = ['ability' => $ability, 'cantrip' => $cantrip];
            $species = $this->species($state, $cantrip);
        }
        $speciesCantrips = array_column($species['cantrips'] ?? [], 'key');
        $speciesSpells = array_column($species['spells'] ?? [], 'key');

        $spellbook = [];
        $prepareFrom = $this->ofLists($spells, $limits['lists'], 1, $limits['max_level']);
        if ($limits['spellbook'] !== null) {
            $spellbook = $this->pick($input['spellbook'] ?? [], $prepareFrom, $limits['spellbook']['size'], $chosen['found'], 'spellbook',
                __('Your spellbook holds up to :count spells from the Wizard list.', ['count' => $limits['spellbook']['size']]));
            foreach ((array) $limits['spellbook']['capacity'] as $spellLevel => $capacity) {
                $atOrAbove = count(array_filter($spellbook, fn ($key) => $spells[$key]->data['level'] >= (int) $spellLevel));
                if ($atOrAbove > $capacity) {
                    $this->fail('spellbook', __('Your spellbook can hold :count spells of level :level or higher so far.', ['count' => $capacity, 'level' => $spellLevel]));
                }
            }
            $prepareFrom = array_values(array_unique([...$spellbook, ...$chosen['found']]));
        }

        // Then the ones picked for a feature, for the same reason.
        $picks = [];
        $picked = [];
        foreach ($this->picks($state, $limits['max_level']) as $id => $pick) {
            $picks[$id] = $this->pick($input['picks'][$id] ?? [], $this->pickable($spells, $pick, $limits['lists'], $prepareFrom), $pick['count'],
                [...$always, ...$speciesCantrips, ...$speciesSpells, ...$picked], "picks.{$id}", $pick['lists'] === null
                    ? __('Choose up to :count spells from your spellbook that this feature allows.', ['count' => $pick['count']])
                    : __('Choose up to :count spells this feature allows that you don\'t have yet.', ['count' => $pick['count']]));
            $picked = [...$picked, ...$picks[$id]];
        }

        $cantrips = $this->pick($input['cantrips'] ?? [], $this->ofLists($spells, $limits['lists'], 0, 0), $limits['cantrips'], [...$always, ...$speciesCantrips, ...$picked], 'cantrips',
            __('Choose up to :count cantrips from your class\'s list.', ['count' => $limits['cantrips']]));

        $prepared = $this->pick($input['prepared'] ?? [], $prepareFrom, $limits['prepared'], [...$always, ...$speciesSpells, ...$picked], 'prepared', $limits['spellbook'] !== null
            ? __('Prepare up to :count spells from your spellbook.', ['count' => $limits['prepared']])
            : __('Prepare up to :count spells from your class\'s list, of levels you have slots for.', ['count' => $limits['prepared']]));

        $initiate = [];
        $usedLists = [];
        foreach ($this->initiates($state) as $source => $feat) {
            $given = is_array($input['initiate'][$source] ?? null) ? $input['initiate'][$source] : [];
            $field = "initiate.{$source}";
            $list = $feat['list'] ?? ($given['list'] ?? null);
            if ($list === null) {
                continue;
            }
            if (! in_array($list, self::INITIATE_LISTS, true) || in_array($list, $usedLists, true)) {
                $this->fail($field, __('Choose a different spell list for each Magic Initiate.'));
            }
            $usedLists[] = $list;
            $ability = $given['ability'] ?? null;
            if ($ability !== null && ! in_array($ability, self::INITIATE_ABILITIES, true)) {
                $this->fail($field, __('Magic Initiate uses Intelligence, Wisdom or Charisma.'));
            }
            $initiateCantrips = $this->pick($given['cantrips'] ?? [], $this->ofLists($spells, [$list], 0, 0), self::INITIATE_CANTRIPS, [], $field,
                __('Choose up to two cantrips from that list.'));
            $spell = $given['spell'] ?? null;
            if ($spell !== null && ! in_array($spell, $this->ofLists($spells, [$list], 1, 1), true)) {
                $this->fail($field, __('Choose a level 1 spell from that list.'));
            }
            $initiate[$source] = ['list' => $list, 'ability' => $ability, 'cantrips' => $initiateCantrips, 'spell' => $spell];
        }

        // A Book of Shadows holds spells the character doesn't have already.
        $tome = ['cantrips' => [], 'rituals' => []];
        $tomeLimits = $this->invocations($state)['tome'];
        if ($tomeLimits !== null) {
            $given = is_array($input['tome'] ?? null) ? $input['tome'] : [];
            $has = [...$always, ...$speciesCantrips, ...$speciesSpells, ...$picked, ...$cantrips, ...$prepared,
                ...array_merge([], ...array_column($initiate, 'cantrips')), ...array_filter(array_column($initiate, 'spell'))];
            $tome = [
                'cantrips' => $this->pick($given['cantrips'] ?? [], $this->tomeSpells($spells, 0, false), $tomeLimits['cantrips'], $has, 'tome.cantrips',
                    __('Choose up to :count cantrips you don\'t know yet.', ['count' => $tomeLimits['cantrips']])),
                'rituals' => $this->pick($given['rituals'] ?? [], $this->tomeSpells($spells, 1, true), $tomeLimits['rituals'], $has, 'tome.rituals',
                    __('Choose up to :count level 1 rituals you don\'t have prepared.', ['count' => $tomeLimits['rituals']])),
            ];
        }

        $build = $state['build'];
        $build['spells'] = [
            'cantrips' => $cantrips,
            'prepared' => $prepared,
            'spellbook' => $spellbook,
            'found' => $chosen['found'],
            'land' => $hasLand ? $land : null,
            'initiate' => $initiate,
            'species' => $speciesChoice,
            'tome' => $tome,
            'picks' => $picks,
        ];

        return $build;
    }

    /** The game master adds a spell found in play to a Wizard's spellbook. */
    public function addFound(Character $character, mixed $key): array
    {
        $state = $this->rules->state($character);
        $limits = $this->limits($state);
        $chosen = self::chosen($state['build']);
        if ($limits['spellbook'] === null) {
            $this->fail('spell', __('Only a character with a spellbook can copy spells into it.'));
        }
        $from = $this->ofLists($this->spells($state), $limits['lists'], 1, $limits['max_level']);
        if (! in_array($key, $from, true) || in_array($key, [...$chosen['spellbook'], ...$chosen['found']], true)) {
            $this->fail('spell', __('Choose a Wizard spell of a level they have slots for, not already in the spellbook.'));
        }

        $build = $state['build'];
        $build['spells'] = ['found' => [...$chosen['found'], $key]] + $chosen;

        return $build;
    }

    /** The game master takes a found spell out of the spellbook (and so out of the prepared list; the sheet leaves it out of the picks). */
    public function removeFound(Character $character, string $key): array
    {
        $chosen = self::chosen($character->build);
        if (! in_array($key, $chosen['found'], true)) {
            $this->fail('spell', __('That spell wasn\'t added as found.'));
        }

        $build = $character->build;
        $build['spells'] = [
            'found' => array_values(array_diff($chosen['found'], [$key])),
            'prepared' => array_values(array_diff($chosen['prepared'], [$key])),
        ] + $chosen;

        return $build;
    }

    /**
     * The spells part of the sheet: what's chosen, always prepared, from invocations, from Magic
     * Initiate and from the species (each with its save DC and attack bonus), the limits and what's still missing.
     * Null without any spell.
     *
     * @param  array<string, int>  $modifiers
     */
    public function sheet(array $state, array $modifiers, int $proficiency): ?array
    {
        $limits = $this->limits($state);
        $initiates = $this->initiates($state);
        $chosen = self::chosen($state['build']);
        $species = $this->species($state, $chosen['species']['cantrip'] ?? null);
        if (! $limits['caster'] && $initiates === [] && $species === null) {
            return null;
        }

        $always = $this->always($state, $chosen['land']);
        $alwaysKeys = array_column($always, 'key');
        $speciesCantrips = array_column($species['cantrips'] ?? [], 'key');
        $speciesSpells = array_column($species['spells'] ?? [], 'key');
        $spellbook = $limits['spellbook'] !== null ? array_values(array_unique([...$chosen['spellbook'], ...$chosen['found']])) : null;

        // Spells that came to be always prepared or known otherwise (a new subclass table row, a
        // lineage spell at level 3) stop counting, and so do mastered ones no longer in the book.
        $picks = [];
        foreach ($this->picks($state, $limits['max_level']) as $id => $pick) {
            $kept = array_diff($chosen['picks'][$id] ?? [], $alwaysKeys, $speciesCantrips, $speciesSpells);
            $picks[] = ['spells' => array_values($pick['lists'] === null ? array_intersect($kept, $spellbook ?? []) : $kept)] + $pick;
        }
        $picked = array_merge([], ...array_column($picks, 'spells'));
        $prepared = array_values(array_diff($chosen['prepared'], $alwaysKeys, $speciesSpells, $picked));
        $cantrips = array_values(array_diff($chosen['cantrips'], $alwaysKeys, $speciesCantrips, $picked));

        // Without the ability's modifier; magic items can add to both.
        $saveDc = 8 + $proficiency + Srd5eMagicItems::total($state['magic'], 'spell_dc');
        $attackBonus = $proficiency + Srd5eMagicItems::total($state['magic'], 'spell_attack');

        $initiate = [];
        foreach ($initiates as $source => $feat) {
            $choice = $chosen['initiate'][$source] ?? [];
            $ability = $choice['ability'] ?? null;
            $initiate[] = [
                'source' => $source,
                'list' => $choice['list'] ?? $feat['list'],
                'ability' => $ability,
                'save_dc' => $ability ? $saveDc + $modifiers[$ability] : null,
                'attack_bonus' => $ability ? $attackBonus + $modifiers[$ability] : null,
                'cantrips' => $choice['cantrips'] ?? [],
                'spell' => $choice['spell'] ?? null,
                'complete' => $ability !== null && count($choice['cantrips'] ?? []) === self::INITIATE_CANTRIPS && ($choice['spell'] ?? null) !== null,
            ];
        }

        $speciesSheet = null;
        if ($species !== null) {
            $ability = $chosen['species']['ability'] ?? null;
            $speciesSheet = [
                'lineage' => $species['lineage'],
                'trait' => $species['trait'],
                'ability' => $ability,
                'save_dc' => $ability ? $saveDc + $modifiers[$ability] : null,
                'attack_bonus' => $ability ? $attackBonus + $modifiers[$ability] : null,
                'cantrips' => $speciesCantrips,
                // How many times each can be cast per Long Rest without a slot.
                'spells' => array_map(fn ($spell) => ['key' => $spell['key'], 'uses' => $spell['uses'] === 'proficiency' ? $proficiency : 1], $species['spells']),
                'upcoming' => $species['upcoming'],
                'complete' => $ability !== null,
            ];
        }

        $invocations = $this->invocations($state);
        $tome = null;
        if ($invocations['tome'] !== null) {
            // A spell that came to be known otherwise since leaves its place in the book open.
            $has = [...$alwaysKeys, ...$speciesCantrips, ...$speciesSpells, ...$picked, ...$cantrips, ...$prepared];
            $tome = [
                'from' => self::TOME,
                'cantrips' => array_values(array_diff($chosen['tome']['cantrips'], $has)),
                'rituals' => array_values(array_diff($chosen['tome']['rituals'], $has)),
            ];
            $tome['complete'] = count($tome['cantrips']) >= $invocations['tome']['cantrips'] && count($tome['rituals']) >= $invocations['tome']['rituals'];
        }

        $missing = [
            'cantrips' => max(0, $limits['cantrips'] - count($cantrips)),
            'prepared' => max(0, $limits['prepared'] - count($prepared)),
            'spellbook' => $limits['spellbook'] !== null ? max(0, $limits['spellbook']['size'] - count($chosen['spellbook'])) : 0,
            'land' => in_array(self::LAND_FEATURE, array_column($state['features'], 'key'), true) && $chosen['land'] === null,
            'initiate' => collect($initiate)->contains('complete', false),
            'species' => $speciesSheet !== null && ! $speciesSheet['complete'],
            'tome' => $tome !== null && ! $tome['complete'],
            // The ids of the picks still open.
            'picks' => array_values(array_column(array_filter($picks, fn ($pick) => count($pick['spells']) < $pick['count']), 'id')),
        ];

        $all = array_merge($cantrips, $prepared, $spellbook ?? [], $alwaysKeys, $picked, $speciesCantrips, $speciesSpells, array_column($species['upcoming'] ?? [], 'key'),
            array_column($invocations['spells'], 'key'), $tome['cantrips'] ?? [], $tome['rituals'] ?? [],
            ...array_map(fn ($one) => [...$one['cantrips'], $one['spell']], $initiate));
        $levels = $this->entries($state['system'], array_values(array_unique(array_filter($all))))
            ->map(fn (SystemEntry $spell) => (int) ($spell->data['level'] ?? 0))->all();

        return [
            'cantrips' => $cantrips,
            'prepared' => $prepared,
            'spellbook' => $spellbook,
            'found' => $chosen['found'],
            'always' => $always,
            'land' => $chosen['land'],
            'initiate' => $initiate,
            'species' => $speciesSheet,
            // Cast without a slot thanks to an invocation, and a Book of Shadows' spells.
            'invocations' => $invocations['spells'],
            'tome' => $tome,
            // Picked for a feature: Mystic Arcanum, Spell Mastery and the like.
            'picks' => array_map(fn ($pick) => array_intersect_key($pick, array_flip(['id', 'from', 'style', 'count', 'levels', 'cast', 'prepared', 'spells'])), $picks),
            'limits' => [
                'cantrips' => $limits['cantrips'],
                'prepared' => $limits['prepared'],
                'spellbook' => $limits['spellbook']['size'] ?? null,
                'max_level' => $limits['max_level'],
            ],
            'missing' => $missing,
            'complete' => array_filter($missing) === [],
            'levels' => (object) $levels,
        ];
    }

    /** @return Collection<string, SystemEntry> every spell of the system, by key */
    private function spells(array $state): Collection
    {
        return $state['system']->entries()->where('kind', 'spell')->get()->keyBy('key');
    }

    /** Keys of the spells on any of $lists, of level $from to $to, sorted by level then key. */
    private function ofLists(Collection $spells, array $lists, int $from, int $to): array
    {
        return $spells
            ->filter(fn (SystemEntry $spell) => ($spell->data['level'] ?? 0) >= $from && ($spell->data['level'] ?? 0) <= $to
                && array_intersect(array_column($spell->data['classes'] ?? [], 'index'), $lists) !== [])
            ->sortBy(fn (SystemEntry $spell) => sprintf('%d %s', $spell->data['level'] ?? 0, $spell->key))
            ->keys()
            ->values()
            ->all();
    }
}
