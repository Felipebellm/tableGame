<?php

namespace App\Characters;

use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * How a rule system makes characters: which choices a new character needs, whether a set of
 * choices is allowed, and the sheet's numbers that follow from them. The content (classes,
 * species, items) comes from the system's entries; the arithmetic lives here.
 */
interface CharacterRules
{
    /**
     * Check a new character's choices against the rules and the table's content and return the
     * build to store. Throws a ValidationException naming the field that is wrong.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public function build(GameTable $table, User $user, array $input): array;

    /**
     * Roll ability scores for $user's next character at $table and remember them, so creation
     * can check the scores came from this roll. Returns the sets and how many times they rolled.
     *
     * @return array{sets: list<array{dice: list<int>, total: int}>, count: int}
     */
    public function rollAbilities(GameTable $table, User $user): array;

    /**
     * The character sheet: every number worked out, every entry it points at by key, and the
     * names of those entries in $locale.
     *
     * @return array<string, mixed>
     */
    public function sheet(Character $character, string $locale): array;

    /** The system this set of rules is for. */
    public static function supports(RuleSystem $system): bool;
}
