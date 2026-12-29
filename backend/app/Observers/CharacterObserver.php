<?php

namespace App\Observers;

use App\Live\LiveTable;
use App\Models\Character;
use Illuminate\Contracts\Events\ShouldHandleEventsAfterCommit;

/** Tells open pages about every change to a character, once it is really saved. */
class CharacterObserver implements ShouldHandleEventsAfterCommit
{
    public function __construct(private LiveTable $live) {}

    public function saved(Character $character): void
    {
        $this->live->characterChanged($character);
    }

    public function deleted(Character $character): void
    {
        $this->live->characterGone($character);
    }
}
