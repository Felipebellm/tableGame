<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RuleSystem extends Model
{
    protected $fillable = ['slug', 'name', 'description', 'is_predefined', 'source', 'attribution', 'owner_id'];

    protected function casts(): array
    {
        return [
            'is_predefined' => 'boolean',
        ];
    }

    /** Systems $user may pick for a new table: every predefined one, plus their own. */
    public function scopeUsableBy(Builder $query, User $user): void
    {
        $query->where(function (Builder $query) use ($user) {
            $query->where('is_predefined', true)->orWhere('owner_id', $user->id);
        });
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function tables(): HasMany
    {
        return $this->hasMany(GameTable::class);
    }
}
