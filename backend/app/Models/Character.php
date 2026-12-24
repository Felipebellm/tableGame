<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A player's character at one table. `build` is what the player chose; the sheet's numbers are
 * worked out from it by the table's rule system (see App\Characters). `granted_level` is the
 * level the game master has allowed; the player levels up to it one level at a time.
 */
class Character extends Model
{
    protected $fillable = ['game_table_id', 'user_id', 'name', 'level', 'granted_level', 'build'];

    protected function casts(): array
    {
        return [
            'build' => 'array',
            'level' => 'integer',
            'granted_level' => 'integer',
        ];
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
