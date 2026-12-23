<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RuleSystem extends Model
{
    protected $fillable = ['slug', 'name', 'description', 'is_predefined', 'source', 'attribution', 'owner_id', 'source_locale'];

    protected $attributes = [
        'source_locale' => 'en',
    ];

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

    /**
     * Who may read the system's content: everyone for a predefined system; for a custom one, its
     * owner and anyone sitting at a table that plays it.
     */
    public function isVisibleTo(User $user): bool
    {
        return $this->is_predefined
            || ($this->owner_id !== null && (int) $this->owner_id === (int) $user->id)
            || $this->tables()->withMember($user)->exists();
    }

    public function entries(): HasMany
    {
        return $this->hasMany(SystemEntry::class);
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
