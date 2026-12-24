<?php

namespace App\Characters;

use App\Characters\Srd5e\Srd5eRules;
use App\Models\RuleSystem;

/** Finds the character rules for a rule system. */
class Rulebook
{
    /** @var list<class-string<CharacterRules>> */
    private const RULES = [Srd5eRules::class];

    /** The rules for $system, or null when it has none yet (characters can't be made there). */
    public static function for(RuleSystem $system): ?CharacterRules
    {
        foreach (self::RULES as $rules) {
            if ($rules::supports($system)) {
                return app($rules);
            }
        }

        return null;
    }
}
