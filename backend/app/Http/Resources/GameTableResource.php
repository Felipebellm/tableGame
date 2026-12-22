<?php

namespace App\Http\Resources;

use App\Models\GameTable;
use App\Models\TableMember;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A table as the signed-in person sees it. Load `system` and `members.user` first.
 *
 * @mixin GameTable
 */
class GameTableResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Game master first, then players in the order they joined.
        $members = $this->members
            ->sortBy(fn (TableMember $member) => [$member->isMaster() ? 0 : 1, $member->id])
            ->values();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'system' => [
                'id' => $this->system->id,
                'name' => $this->system->name,
            ],
            'my_role' => $members->firstWhere('user_id', $request->user()->id)?->role,
            'members' => $members->map(fn (TableMember $member) => [
                'id' => $member->user->id,
                'name' => $member->user->name,
                'role' => $member->role,
                'joined_at' => $member->created_at,
            ]),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
