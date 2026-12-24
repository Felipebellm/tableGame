<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A player's character at one table. `build` is what the player chose; the sheet's numbers are
 * worked out from it by the table's rule system (see App\Characters).
 */
class Character extends Model
{
    protected $fillable = ['game_table_id', 'user_id', 'name', 'level', 'build'];

    protected function casts(): array
    {
        return [
            'build' => 'array',
            'level' => 'integer',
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
