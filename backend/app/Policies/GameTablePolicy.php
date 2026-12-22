<?php

namespace App\Policies;

use App\Models\GameTable;
use App\Models\TableMember;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * People who are not at a table get a 404, so a table's existence isn't revealed to outsiders.
 * Players can see the table; only its game master can change it.
 */
class GameTablePolicy
{
    public function view(User $user, GameTable $table): Response
    {
        return $table->membershipOf($user) ? Response::allow() : Response::denyAsNotFound();
    }

    public function update(User $user, GameTable $table): Response
    {
        return $this->masterOnly($user, $table);
    }

    public function delete(User $user, GameTable $table): Response
    {
        return $this->masterOnly($user, $table);
    }

    /** Invite people, see pending invites and remove players. */
    public function manageMembers(User $user, GameTable $table): Response
    {
        return $this->masterOnly($user, $table);
    }

    private function masterOnly(User $user, GameTable $table): Response
    {
        return match ($table->roleOf($user)) {
            TableMember::MASTER => Response::allow(),
            null => Response::denyAsNotFound(),
            default => Response::deny(__('Only the game master can do this.')),
        };
    }
}
