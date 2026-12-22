<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A person's place at a table, with the role they have there. */
class TableMember extends Model
{
    public const MASTER = 'master';

    public const PLAYER = 'player';

    protected $fillable = ['game_table_id', 'user_id', 'role'];

    /** Joining or leaving counts as activity, so "my tables" sorts by it. */
    protected $touches = ['table'];

    public function table(): BelongsTo
    {
        return $this->belongsTo(GameTable::class, 'game_table_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isMaster(): bool
    {
        return $this->role === self::MASTER;
    }
}
