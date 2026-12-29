<?php

namespace App\Policies;

use App\Models\Character;
use App\Models\TableMember;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * A sheet is its player's: they see and change it. The table's game master sees every sheet but
 * doesn't make its choices; they grant levels, and the player then levels up. What changes in play
 * (hit points, slots, conditions, what it carries) is for both. Other players see only the party list. People not at
 * the table get a 404.
 */
class CharacterPolicy
{
    public function view(User $user, Character $character): Response
    {
        $role = $character->table->roleOf($user);

        return match (true) {
            $role === null => Response::denyAsNotFound(),
            $this->owns($user, $character), $role === TableMember::MASTER => Response::allow(),
            default => Response::deny(__('Only its player and the game master can see this sheet.')),
        };
    }

    public function update(User $user, Character $character): Response
    {
        return $this->ownerOnly($user, $character);
    }

    public function delete(User $user, Character $character): Response
    {
        return $this->ownerOnly($user, $character);
    }

    /** Damage, spell slots, conditions, rests, items and coins: its player and the game master, whoever sees the sheet. */
    public function play(User $user, Character $character): Response
    {
        return $this->view($user, $character);
    }

    /** Granting a level (or taking an unused one back) is the game master's call. */
    public function grant(User $user, Character $character): Response
    {
        return match ($character->table->roleOf($user)) {
            null => Response::denyAsNotFound(),
            TableMember::MASTER => Response::allow(),
            default => Response::deny(__('Only the game master can grant a level.')),
        };
    }

    private function ownerOnly(User $user, Character $character): Response
    {
        return match (true) {
            $character->table->roleOf($user) === null => Response::denyAsNotFound(),
            $this->owns($user, $character) => Response::allow(),
            default => Response::deny(__('Only its player can change this character.')),
        };
    }

    private function owns(User $user, Character $character): bool
    {
        return (int) $character->user_id === (int) $user->id;
    }
}
