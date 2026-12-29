<?php

namespace App\Characters\Srd5e;

use App\Models\SystemEntry;
use Illuminate\Support\Facades\App;

/**
 * Concentration by the SRD 5.2.1 rules: one spell at a time, kept until the character lets go,
 * starts another, fails a Constitution save after taking damage, or is Incapacitated or dead.
 *
 * It is part of the play state (see Srd5ePlay): `concentration` is null, or the spell held, the
 * level it was cast at, whether it was cast with Extended Spell, and the DC of every save still to
 * make, one for each time the character took damage. Those saves wait until someone rolls them here
 * or says how they went at the table.
 *
 * Casting a spell from the sheet starts it (see Srd5eCasting). Any spell that needs Concentration
 * can also be started by hand, not only the character's own: scrolls and magic items cast them too.
 * The level isn't known then. The app doesn't track time, so a spell whose duration runs out is
 * ended by hand, except by a rest.
 */
class Srd5eConcentration
{
    use ReadsEntries;

    /** The conditions that are, or include, Incapacitated. */
    public const INCAPACITATING = [
        'condition.incapacitated', 'condition.paralyzed', 'condition.petrified', 'condition.stunned', 'condition.unconscious',
    ];

    private const LOWEST_DC = 10;

    private const HIGHEST_DC = 30;

    /** Advantage on these saves: always, or for a spell cast with it. */
    public const ELDRITCH_MIND = 'invocation.eldritch-mind';

    public const EXTENDED_SPELL = 'metamagic.extended-spell';

    /** With this feature, damage can't break Concentration on that spell. */
    public const RELENTLESS_HUNTER = 'feature.ranger-relentless-hunter';

    public const HUNTERS_MARK = 'spell.hunters-mark';

    /** Nobody concentrates while raging. */
    public const RAGE = 'feature.barbarian-rage';

    /** Spells held for longer when cast with a slot of that level or higher; written in their text only. */
    public const LONGER = [
        'spell.bestow-curse' => [4 => [10, 'minute']],
        'spell.dominate-beast' => [5 => [10, 'minute'], 6 => [1, 'hour'], 7 => [8, 'hour']],
        'spell.dominate-monster' => [9 => [8, 'hour']],
        'spell.dominate-person' => [6 => [10, 'minute'], 7 => [1, 'hour'], 8 => [8, 'hour']],
        'spell.hex' => [2 => [4, 'hour'], 3 => [8, 'hour'], 5 => [1, 'day']],
        'spell.hunters-mark' => [3 => [8, 'hour'], 5 => [1, 'day']],
    ];

    /** Spells that need no Concentration when cast with a slot of that level or higher. */
    public const WITHOUT_FROM = ['spell.bestow-curse' => 5, 'spell.major-image' => 4];

    public function __construct(private Srd5eRules $rules) {}

    /**
     * The sheet's part: the spell held and how long it can last, the saves waiting, what the
     * character adds to them, the spells of its own it could hold, and what keeps it from
     * concentrating now, if anything. Null for a character without spells that holds none.
     *
     * @param  array|null  $known  the spells the character can cast (see Srd5eCasting), null without any
     */
    public function sheet(array $state, array $play, int $max, ?array $known): ?array
    {
        $held = $play['concentration'];
        if ($known === null && $held === null) {
            return null;
        }

        $spell = null;
        if ($held !== null) {
            $duration = $this->heldFor($state, $held);
            $spell = [
                'key' => $held['spell'],
                'level' => $held['level'] ?? null,
                'duration' => $duration,
                'extended' => $held['extended'],
                'saves' => $held['saves'],
                'ends_on_short_rest' => $this->overInAnHour($held, $duration),
            ];
        }

        return [
            'spell' => $spell,
            'save' => ['modifier' => $this->saveModifier($state, $play), 'advantage' => $this->advantage($state, $held)],
            'options' => array_keys(array_filter($known ?? [], fn (array $one) => ! empty($one['entry']->data['concentration']))),
            'can_extend' => $this->canExtend($state),
            // down, dead or incapacitated
            'blocked' => $this->broken($play, $max),
        ];
    }

    /** Whether a spell cast at $level needs Concentration. */
    public function needed(SystemEntry $spell, int $level): bool
    {
        return ! empty($spell->data['concentration']) && $level < (self::WITHOUT_FROM[$spell->key] ?? PHP_INT_MAX);
    }

    /** Hold a spell, cast at $level when that is known. The one held before ends, and its saves with it. */
    public function start(array $state, array $play, int $max, mixed $key, bool $extended, ?int $level = null): array
    {
        if ($this->broken($play, $max) !== null) {
            $this->fail('action', __('This character can\'t concentrate right now.'));
        }
        $spell = is_string($key) ? $this->concentrating($state, [$key])[$key] ?? null : null;
        if ($spell === null) {
            $this->fail('spell', __('Choose a spell that needs Concentration.'));
        }
        // Extended Spell works on spells of a minute or longer.
        $extended = $extended && $this->canExtend($state) && (self::duration($spell, false, $level)['unit'] ?? 'round') !== 'round';
        $play['concentration'] = ['spell' => $key, 'level' => $level, 'extended' => $extended, 'saves' => []];

        return $play;
    }

    /** Let the spell go, which can be done at any time. */
    public function end(array $play): array
    {
        $this->ensureHolding($play);
        $play['concentration'] = null;

        return $play;
    }

    /** Taking damage, even when Temporary Hit Points soak it all up, asks for a save. */
    public function damaged(array $state, array $play, int $amount): array
    {
        $held = $play['concentration'];
        if ($held === null || $amount === 0) {
            return $play;
        }
        if ($held['spell'] === self::HUNTERS_MARK && in_array(self::RELENTLESS_HUNTER, array_column($state['features'], 'key'), true)) {
            return $play;
        }
        $play['concentration']['saves'][] = min(self::HIGHEST_DC, max(self::LOWEST_DC, intdiv($amount, 2)));

        return $play;
    }

    /**
     * Make the first save waiting: rolled here, or as it went at the table.
     *
     * @return array{0: array, 1: ?array} the play after it, and the dice when rolled here
     */
    public function save(array $state, array $play, mixed $outcome, bool $advantage): array
    {
        $this->ensureHolding($play);
        $held = $play['concentration'];
        if ($held['saves'] === []) {
            $this->fail('action', __('No Concentration save is waiting.'));
        }

        $dc = array_shift($held['saves']);
        $result = null;
        if ($outcome === 'roll') {
            ['rolls' => $rolls, 'rerolled' => $rerolled] = $this->rules->d20($state, $advantage);
            $modifier = $this->saveModifier($state, $play);
            $total = max($rolls) + $modifier;
            $kept = $total >= $dc;
            $result = ['kind' => 'concentration-save', ...$this->named($state, $held['spell']), 'dc' => $dc, 'rolls' => $rolls, 'rerolled' => $rerolled, 'modifier' => $modifier, 'total' => $total, 'kept' => $kept];
        } elseif (in_array($outcome, ['success', 'failure'], true)) {
            $kept = $outcome === 'success';
        } else {
            $this->fail('outcome', __('The save succeeds or fails.'));
        }
        $play['concentration'] = $kept ? $held : null;

        return [$play, $result];
    }

    /**
     * After any other action: whether the character still holds the spell. What ends it is a rest,
     * a Rage, or being down, dead or Incapacitated.
     *
     * @return array{0: array, 1: ?array} the play after it, and why the spell ended, when it did
     */
    public function settle(array $state, array $play, array $input, int $max): array
    {
        $held = $play['concentration'];
        if ($held === null) {
            return [$play, null];
        }
        $reason = $this->broken($play, $max) ?? match (true) {
            // Asleep is Unconscious.
            $input['action'] === 'long-rest' => 'rest',
            $input['action'] === 'short-rest' && $this->overInAnHour($held, $this->heldFor($state, $held)) => 'rest',
            $input['action'] === 'use' && ($input['use'] ?? null) === self::RAGE && ($input['change'] ?? 0) < 0 => 'rage',
            default => null,
        };
        if ($reason === null) {
            return [$play, null];
        }
        $play['concentration'] = null;

        return [$play, ['kind' => 'concentration-ended', ...$this->named($state, $held['spell']), 'reason' => $reason]];
    }

    /** Why the character can't concentrate, or cast a spell, as it is now, if it can't: down, dead or incapacitated. */
    public function broken(array $play, int $max): ?string
    {
        return match (true) {
            $play['dead'] => 'dead',
            $play['lost'] >= $max => 'down',
            array_intersect(self::INCAPACITATING, $play['conditions']) !== [] => 'incapacitated',
            default => null,
        };
    }

    /** The Constitution save, less what Exhaustion takes from every d20 roll. */
    private function saveModifier(array $state, array $play): int
    {
        return $this->rules->saves($state)['con']['modifier'] + Srd5ePlay::exhaustionPenalty($play);
    }

    /** What gives Advantage on the saves: an entry's key, or null. */
    private function advantage(array $state, ?array $held): ?string
    {
        return match (true) {
            in_array(self::ELDRITCH_MIND, Srd5eChoices::invocationKeys($state['build']), true) => self::ELDRITCH_MIND,
            $held !== null && $held['extended'] => self::EXTENDED_SPELL,
            default => null,
        };
    }

    private function canExtend(array $state): bool
    {
        return in_array(self::EXTENDED_SPELL, Srd5eChoices::chosen($state['build'])['metamagic'], true);
    }

    /** @return array<string, SystemEntry> the ones among $keys that are spells needing Concentration */
    private function concentrating(array $state, array $keys): array
    {
        return $this->entries($state['system'], $keys)
            ->filter(fn (SystemEntry $entry) => $entry->kind === 'spell' && ! empty($entry->data['concentration']))
            ->sortKeys()
            ->all();
    }

    /** How long the spell held can last. */
    private function heldFor(array $state, array $held): ?array
    {
        return self::duration($this->entries($state['system'], [$held['spell']])->first(), $held['extended'], $held['level'] ?? null);
    }

    /**
     * How long a spell can be held, from "up to 10 minutes" or the slot it was cast with; Extended
     * Spell doubles it, to a day at most.
     *
     * @return ?array{count: int, unit: string} unit: round, minute, hour or day
     */
    private static function duration(?SystemEntry $spell, bool $extended, ?int $level): ?array
    {
        if (! preg_match('/(\d+) (round|minute|hour|day)s?$/', $spell?->data['duration'] ?? '', $found)) {
            return null;
        }
        [$count, $unit] = [(int) $found[1], $found[2]];
        foreach (self::LONGER[$spell->key] ?? [] as $from => $longer) {
            if ($level !== null && $level >= $from) {
                [$count, $unit] = $longer;
            }
        }

        return ['count' => $extended && $unit !== 'day' ? $count * 2 : $count, 'unit' => $unit];
    }

    /**
     * Whether the spell is surely over after a Short Rest's hour. One of an hour may have been cast
     * late, and one started by hand may have been cast with a slot that makes it last for hours.
     */
    private function overInAnHour(array $held, ?array $duration): bool
    {
        $maybeLonger = ($held['level'] ?? null) === null
            && collect(self::LONGER[$held['spell']] ?? [])->contains(fn (array $longer) => $longer[1] !== 'minute');

        return in_array($duration['unit'] ?? null, ['round', 'minute'], true) && ! $maybeLonger;
    }

    /** The spell and its name, for a result: by then it may be off the sheet. */
    private function named(array $state, string $key): array
    {
        return ['spell' => $key, 'name' => $this->names($state['system'], [$key], App::getLocale())[$key]['name'] ?? $key];
    }

    private function ensureHolding(array $play): void
    {
        if ($play['concentration'] === null) {
            $this->fail('action', __('This character isn\'t concentrating on a spell.'));
        }
    }
}
