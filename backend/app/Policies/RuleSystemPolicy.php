<?php

namespace App\Policies;

use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Someone who may not read a custom system gets a 404, so its existence isn't revealed. */
class RuleSystemPolicy
{
    public function view(User $user, RuleSystem $system): Response
    {
        return $system->isVisibleTo($user) ? Response::allow() : Response::denyAsNotFound();
    }
}
