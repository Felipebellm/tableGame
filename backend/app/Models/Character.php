<?php

namespace App\Models;

use App\Observers\CharacterObserver;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A player's character at one table. `build` is what the player chose; the sheet's numbers are
 * worked out from it by the table's rule system (see App\Characters). `granted_level` is the
 * level the game master has allowed; the player levels up to it one level at a time. `play` is what
 * changes during a session: hit points lost, slots spent, conditions, the spell held. `inventory` is
 * what the character carries, null while that is still the starting gear.
 */
#[ObservedBy(CharacterObserver::class)]
class Character extends Model
{
    protected $fillable = ['game_table_id', 'user_id', 'name', 'level', 'granted_level', 'build', 'play', 'inventory'];

    protected function casts(): array
    {
        return [
            'build' => 'array',
            'play' => 'array',
            'inventory' => 'array',
            'level' => 'integer',
            'granted_level' => 'integer',
        ];
    }

    /**
     * A short stamp that changes whenever the character does, so an open page can ask cheaply
     * whether what it shows is still current.
     */
    public function revision(): string
    {
        return md5(json_encode([
            $this->id, $this->name, $this->level, $this->granted_level ?? 1, $this->attributes['build'] ?? null, $this->attributes['play'] ?? null, $this->attributes['inventory'] ?? null,
        ]));
    }

    public function table(): BelongsTo
    {
        return $this->belongsTo(GameTable::class, 'game_table_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
