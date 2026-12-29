<?php

namespace App\Characters\Srd5e;

use App\Models\SystemEntry;
use Illuminate\Support\Facades\App;

/**
 * Casting a spell from the sheet, by the SRD 5.2.1 rules: it spends what the casting takes and
 * starts the Concentration it needs, in one action.
 *
 * A spell can be cast in one or more ways:
 * - slot: with a spell slot of its level or higher, when it is prepared;
 * - use: without a slot, spending a use a species, feat, invocation or class feature gives (each
 *   of a Warlock's arcana and a Wizard's signature spells has its own);
 * - ritual: without a slot and ten minutes longer, when it has the Ritual tag and is prepared, or
 *   is in a Wizard's spellbook;
 * - free: a cantrip, or a spell an invocation or Spell Mastery casts at will. This is listed only
 *   when casting it changes something on the sheet, or when a slot could be spent on it instead.
 *
 * What the spell does is up to the table. Left to the counters: casting a spell without a slot by
 * Divine Intervention or Natural Recovery, and Metamagic other than Extended Spell.
 */
class Srd5eCasting
{
    use ReadsEntries;

    /** Class features whose uses each cast one spell without a slot. */
    public const FEATURE_SPELLS = [
        'feature.ranger-favored-enemy' => 'spell.hunters-mark',
        'feature.paladin-paladins-smite' => 'spell.divine-smite',
        'feature.paladin-faithful-steed' => 'spell.find-steed',
        'feature.warlock-contact-patron' => 'spell.contact-other-plane',
        'feature.draconic-sorcery-dragon-companion' => 'spell.summon-dragon',
    ];

    /** Extended Spell costs one of these. */
    public const SORCERY_POINTS = 'feature.sorcerer-font-of-magic';

    public function __construct(private Srd5eConcentration $concentration) {}

    /**
     * Every spell the character can cast, by key: whether it is prepared (so slots cast it), whether
     * it is cast at will, and whether it can be cast as a Ritual when it is one.
     *
     * @param  array|null  $spells  the sheet's spells
     * @return array<string, array{entry: SystemEntry, prepared: bool, at_will: bool, ritual: bool}>
     */
    public function known(array $state, ?array $spells): array
    {
        if ($spells === null) {
            return [];
        }
        $picks = fn (callable $test) => array_merge([], ...array_column(array_filter($spells['picks'], $test), 'spells'));
        $prepared = array_filter([
            ...$spells['prepared'],
            ...$picks(fn ($pick) => $pick['prepared']),
            ...array_column($spells['always'], 'key'),
            ...array_column($spells['initiate'], 'spell'),
            ...array_column($spells['species']['spells'] ?? [], 'key'),
            ...($spells['tome']['rituals'] ?? []),
        ]);
        $cantrips = [
            ...$spells['cantrips'],
            ...array_merge([], ...array_column($spells['initiate'], 'cantrips')),
            ...($spells['species']['cantrips'] ?? []),
            ...($spells['tome']['cantrips'] ?? []),
        ];
        $atWill = [
            ...array_column(array_filter($spells['invocations'], fn ($spell) => $spell['uses'] !== 'once'), 'key'),
            ...$picks(fn ($pick) => $pick['cast'] === 'at-will'),
        ];
        $ready = [...$prepared, ...$cantrips, ...array_column($spells['invocations'], 'key'), ...$picks(fn ($pick) => ! $pick['prepared'])];
        $book = $spells['spellbook'] ?? [];

        return $this->entries($state['system'], array_values(array_unique([...$ready, ...$book])))
            // Of the ones only in the book, a Wizard casts the rituals.
            ->filter(fn (SystemEntry $spell) => in_array($spell->key, $ready, true) || ! empty($spell->data['ritual']))
            ->map(fn (SystemEntry $spell) => [
                'entry' => $spell,
                'prepared' => in_array($spell->key, $prepared, true),
                'at_will' => in_array($spell->key, $atWill, true),
                // Prepared, or in a spellbook: one known only from an invocation or as an arcanum isn't.
                'ritual' => in_array($spell->key, [...$prepared, ...$book], true),
            ])
            ->sortKeys()
            ->all();
    }

    /**
     * The sheet's part: for every spell, its marks and the ways to cast it, the ones that spend
     * least first, each with how many are left.
     *
     * @return array<string, array{level: int, concentration: bool, ritual: bool, ways: list<array<string, mixed>>}>
     */
    public function sheet(array $known, array $slots, array $uses): array
    {
        return array_map(fn (array $spell) => [
            'level' => (int) ($spell['entry']->data['level'] ?? 0),
            'concentration' => (bool) ($spell['entry']->data['concentration'] ?? false),
            'ritual' => (bool) ($spell['entry']->data['ritual'] ?? false),
            'ways' => $this->ways($spell, $slots, $uses),
        ], $known);
    }

    /**
     * Cast a spell one of its ways: `way`, with the slot's `level` or the `use` spent, and
     * `extended` for a Sorcerer's Extended Spell.
     *
     * @return array{0: array, 1: array} the play after it, and what happened
     */
    public function cast(array $state, array $play, int $max, array $known, array $slots, array $uses, array $input): array
    {
        $key = $input['spell'] ?? null;
        $spell = is_string($key) ? $known[$key] ?? null : null;
        if ($spell === null) {
            $this->fail('spell', __('Choose one of this character\'s spells.'));
        }
        if ($this->concentration->broken($play, $max) !== null) {
            $this->fail('action', __('This character can\'t cast spells right now.'));
        }
        $asked = $input['way'] ?? null;
        $way = collect($this->ways($spell, $slots, $uses))->first(fn (array $way) => $way['way'] === $asked
            && ($asked !== 'slot' || $way['level'] === ($input['level'] ?? null))
            && ($asked !== 'use' || $way['use'] === ($input['use'] ?? null)));
        if ($way === null) {
            $this->fail('way', __('This spell can\'t be cast that way.'));
        }
        if (($way['left'] ?? 1) < 1) {
            $this->fail('way', $asked === 'slot' ? __('No level :level spell slots are left.', ['level' => $way['level']]) : __('No uses of that are left.'));
        }

        $held = $play['concentration'];
        $level = $way['level'] ?? (int) ($spell['entry']->data['level'] ?? 0);
        if ($way['concentration']) {
            $play = $this->concentration->start($state, $play, $max, $key, (bool) ($input['extended'] ?? false), $level);
            $play = $play['concentration']['extended'] ? $this->payForExtendedSpell($play, $uses) : $play;
        } elseif ($way['breaks']) {
            $play['concentration'] = null;
        }
        if ($asked === 'slot') {
            $play['slots'][$level] = ($play['slots'][$level] ?? 0) + 1;
        }
        if ($asked === 'use') {
            $play['uses'][$way['use']] = ($play['uses'][$way['use']] ?? 0) + 1;
        }

        $ended = $held !== null && $way['breaks'] && $held['spell'] !== $key ? $held['spell'] : null;
        $names = $this->names($state['system'], array_filter([$key, $ended]), App::getLocale());

        return [$play, [
            'kind' => 'cast',
            'spell' => $key,
            'name' => $names[$key]['name'],
            'way' => $asked,
            'level' => $level,
            'concentration' => $way['concentration'],
            'ended' => $ended === null ? null : $names[$ended]['name'] ?? $ended,
        ]];
    }

    /**
     * @param  array{entry: SystemEntry, prepared: bool, at_will: bool, ritual: bool}  $spell
     * @return list<array<string, mixed>> each with `concentration`, whether the spell cast that way
     *                                    needs it, and `breaks`, whether the casting ends a spell held
     */
    private function ways(array $spell, array $slots, array $uses): array
    {
        $entry = $spell['entry'];
        $level = (int) ($entry->data['level'] ?? 0);
        // Casting for a minute or more takes Concentration all the while.
        $slow = (bool) preg_match('/\d (minute|hour)/', $entry->data['casting_time'] ?? '');
        $make = function (string $way, int $at, array $more = []) use ($entry, $slow) {
            $concentration = $this->concentration->needed($entry, $at);

            return ['way' => $way] + $more + ['concentration' => $concentration, 'breaks' => $concentration || $slow || $way === 'ritual'];
        };

        $ways = [];
        if ($level === 0 || $spell['at_will']) {
            $free = $make('free', $level);
            $ways = $free['breaks'] || ($level > 0 && $spell['prepared']) ? [$free] : [];
        }
        if ($level === 0) {
            return $ways;
        }
        foreach ($uses as $use) {
            $feature = (self::FEATURE_SPELLS[$use['key']] ?? null) === $entry->key;
            if ($feature || ($use['kind'] === 'spell' && $use['key'] === $entry->key)) {
                $ways[] = $make('use', $level, ['use' => $use['id'], 'feature' => $feature ? $use['key'] : null, 'left' => $use['left'], 'max' => $use['max']]);
            }
        }
        if ($spell['prepared']) {
            foreach ($slots as $slot) {
                if ($slot['level'] >= $level) {
                    $ways[] = $make('slot', $slot['level'], ['level' => $slot['level'], 'left' => $slot['left'], 'max' => $slot['max']]);
                }
            }
        }
        if (! empty($entry->data['ritual']) && $spell['ritual']) {
            $ways[] = $make('ritual', $level);
        }

        return $ways;
    }

    private function payForExtendedSpell(array $play, array $uses): array
    {
        if ((collect($uses)->firstWhere('id', self::SORCERY_POINTS)['left'] ?? 0) < 1) {
            $this->fail('extended', __('No Sorcery Points are left.'));
        }
        $play['uses'][self::SORCERY_POINTS] = ($play['uses'][self::SORCERY_POINTS] ?? 0) + 1;

        return $play;
    }
}
