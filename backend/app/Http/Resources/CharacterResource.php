<?php

namespace App\Http\Resources;

use App\Models\Character;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A character. In the party list: who plays it and what it is. With the sheet (`withSheet`):
 * every number worked out by the table's rules. `withVitals` adds what the party list shows of its
 * state in play. Load `user` first.
 *
 * @mixin Character
 */
class CharacterResource extends JsonResource
{
    // Spell slot levels are numeric keys ({"1": 2}); keep them as an object.
    public bool $preserveKeys = true;

    private ?array $sheet = null;

    private ?array $vitals = null;

    public function withSheet(array $sheet): static
    {
        $this->sheet = $sheet;

        return $this;
    }

    public function withVitals(?array $vitals): static
    {
        $this->vitals = $vitals;

        return $this;
    }

    public function toArray(Request $request): array
    {
        $user = $request->user();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'level' => $this->level,
            // For links into the compendium of the table's rule system.
            'system_id' => $this->relationLoaded('table') ? $this->table->rule_system_id : null,
            'class' => $this->build['class'] ?? null,
            'species' => $this->build['species'] ?? null,
            'subspecies' => $this->build['subspecies'] ?? null,
            'background' => $this->build['background'] ?? null,
            'player' => ['id' => $this->user->id, 'name' => $this->user->name],
            'mine' => (int) $this->user_id === (int) $user->id,
            'can_edit' => $canEdit = $user->can('update', $this->resource),
            'can_view' => $user->can('view', $this->resource),
            // The level the game master has granted; above `level`, one is waiting to be taken.
            'granted_level' => $this->granted_level,
            'can_level_up' => $canEdit && $this->granted_level > $this->level,
            'can_grant' => ($canGrant = $user->can('grant', $this->resource)) && $this->granted_level < 20,
            'can_take_back' => $canGrant && $this->granted_level > $this->level,
            // The table's game master: grants levels and adds spells found in play.
            'is_game_master' => $canGrant,
            'sheet' => $this->when($this->sheet !== null, fn () => $this->sheet),
            'vitals' => $this->when($this->vitals !== null, fn () => $this->vitals),
            // Sent back as `since` to ask whether anything changed.
            'revision' => $this->resource->revision(),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
