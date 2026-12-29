<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** A campaign: one rule system, one game master, any number of players. */
class GameTable extends Model
{
    protected $fillable = ['rule_system_id', 'name', 'description'];

    protected static function booted(): void
    {
        // The database takes the maps with the table, but not their images.
        static::deleted(fn (self $table) => Storage::disk(TableMap::DISK)->deleteDirectory(TableMap::folder($table)));
    }

    /** Create a table with $master as its game master. */
    public static function createWithMaster(User $master, RuleSystem $system, array $attributes): self
    {
        return DB::transaction(function () use ($master, $system, $attributes) {
            $table = static::create([...$attributes, 'rule_system_id' => $system->id]);

            $table->members()->create([
                'user_id' => $master->id,
                'role' => TableMember::MASTER,
            ]);

            return $table;
        });
    }

    public function scopeWithMember(Builder $query, User $user): void
    {
        $query->whereHas('members', fn (Builder $members) => $members->where('user_id', $user->id));
    }

    public function system(): BelongsTo
    {
        return $this->belongsTo(RuleSystem::class, 'rule_system_id');
    }

    public function members(): HasMany
    {
        return $this->hasMany(TableMember::class);
    }

    public function invitations(): HasMany
    {
        return $this->hasMany(Invitation::class);
    }

    public function characters(): HasMany
    {
        return $this->hasMany(Character::class);
    }

    public function maps(): HasMany
    {
        return $this->hasMany(TableMap::class);
    }

    public function membershipOf(User $user): ?TableMember
    {
        if ($this->relationLoaded('members')) {
            return $this->members->firstWhere('user_id', $user->id);
        }

        return $this->members()->where('user_id', $user->id)->first();
    }

    public function roleOf(User $user): ?string
    {
        return $this->membershipOf($user)?->role;
    }

    /** Add $user as a player. Someone already at the table keeps the role they have. */
    public function addPlayer(User $user): TableMember
    {
        return $this->members()->firstOrCreate(
            ['user_id' => $user->id],
            ['role' => TableMember::PLAYER],
        );
    }
}
