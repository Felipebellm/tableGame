<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A character, or a creature of the game master's, standing on a map. Its player moves a character;
 * the game master moves everything. A hidden one doesn't exist for players.
 */
class MapToken extends Model
{
    public const MOST_PER_MAP = 100;

    /** How many squares each creature size takes along a side. A tiny one is drawn smaller in its square. */
    public const SIZES = ['tiny' => 1, 'medium' => 1, 'large' => 2, 'huge' => 3, 'gargantuan' => 4];

    /** The colours themselves are in frontend/src/index.css, readable on every map and in every theme. */
    public const COLORS = ['red', 'orange', 'amber', 'green', 'teal', 'blue', 'purple', 'gray'];

    protected $fillable = ['character_id', 'name', 'color', 'size', 'x', 'y', 'hidden'];

    protected $attributes = ['size' => 'medium', 'hidden' => false];

    protected function casts(): array
    {
        return ['x' => 'integer', 'y' => 'integer', 'hidden' => 'boolean'];
    }

    public function squares(): int
    {
        return self::SIZES[$this->size];
    }

    public function map(): BelongsTo
    {
        return $this->belongsTo(TableMap::class, 'table_map_id');
    }

    public function character(): BelongsTo
    {
        return $this->belongsTo(Character::class);
    }

    public function isPlayedBy(User $user): bool
    {
        return $this->character !== null && (int) $this->character->user_id === (int) $user->id;
    }
}
