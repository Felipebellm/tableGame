<?php

namespace App\Http\Resources;

use App\Models\MapToken;
use App\Models\TableMap;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A token on $map. Load `character` first. `$vitals` is what the whole table may see of the
 * character's hit points, the same as in the party list.
 *
 * @mixin MapToken
 */
class MapTokenResource extends JsonResource
{
    public function __construct(MapToken $token, private TableMap $map, private bool $forMaster, private ?array $vitals)
    {
        parent::__construct($token);
    }

    public function toArray(Request $request): array
    {
        // The grid may have been fitted again since the token was put down.
        [$x, $y] = $this->map->within($this->x, $this->y, $this->squares());
        $mine = $this->isPlayedBy($request->user());

        return [
            'id' => $this->id,
            'name' => $this->character?->name ?? $this->name,
            'character_id' => $this->character_id,
            'color' => $this->color,
            'size' => $this->size,
            'squares' => $this->squares(),
            'x' => $x,
            'y' => $y,
            'hidden' => $this->hidden,
            'mine' => $mine,
            'can_move' => $mine || $this->forMaster,
            'hit_points' => $this->vitals['hit_points'] ?? null,
            'state' => $this->vitals['state'] ?? null,
        ];
    }
}
