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

    /**
     * What the character's next level brings and the choices it asks for, with the names of the
     * entries it points at in $locale.
     *
     * @return array<string, mixed>
     */
    public function levelUpOptions(Character $character, string $locale): array;

    /**
     * Check the choices for the next level and return the build with it added (`build`), and
     * the hit points it gave (`hit_points`: method, value, gain). Dice are rolled here, once.
     *
     * @param  array<string, mixed>  $input
     * @return array{build: array<string, mixed>, hit_points: array{method: string, value: int, gain: int}}
     *
     * @throws ValidationException
     */
    public function levelUp(Character $character, array $input): array;

    /**
     * What the Spells page needs: the limits, the spells that can be chosen, the choices so far
     * and the names of everything in $locale.
     *
     * @return array<string, mixed>
     */
    public function spellOptions(Character $character, string $locale): array;

    /**
     * Check the player's spells and return the build with them.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public function chooseSpells(Character $character, array $input): array;

    /**
     * What the Choices page needs: the choices inside the character's features and traits
     * (fighting style, Expertise, languages and the like), their options, what's chosen so far
     * and the names of everything in $locale.
     *
     * @return array<string, mixed>
     */
    public function choiceOptions(Character $character, string $locale): array;

    /**
     * Check those choices and return the build with them.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public function makeChoices(Character $character, array $input): array;

    /**
     * Add a spell found in play to the character's spellbook (the game master does), and return
     * the build. Throws when the character has no spellbook or can't hold that spell.
     *
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public function addFoundSpell(Character $character, mixed $key): array;

    /**
     * Take a found spell out of the spellbook again, and return the build.
     *
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public function removeFoundSpell(Character $character, string $key): array;

    /**
     * What everyone at the table sees of a character's state in play: hit points, whether it is
     * up, down, stable or dead, and its conditions. The sheet's `play` has the rest.
     *
     * @return array<string, mixed>
     */
    public function vitals(Character $character): array;

    /**
     * Do one thing in play (take damage, spend a slot, rest) and return the play state to store
     * (`play`), and any dice rolled for it (`result`).
     *
     * @param  array<string, mixed>  $input
     * @return array{play: array<string, mixed>, result: ?array<string, mixed>}
     *
     * @throws ValidationException
     */
    public function play(Character $character, array $input): array;

    /**
     * Do one thing with what the character carries (buy an item, equip it, spend coins) and return
     * the whole inventory to store.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public function inventory(Character $character, array $input): array;

    /** The system this set of rules is for. */
    public static function supports(RuleSystem $system): bool;
}
