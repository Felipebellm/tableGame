<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One piece of a rule system's content: a class, a spell, a condition, a rule. Language-neutral;
 * its words are in `translations`, one row per language.
 */
class SystemEntry extends Model
{
    protected $fillable = ['kind', 'key', 'data', 'sort_order'];

    protected function casts(): array
    {
        return [
            'data' => 'array',
        ];
    }

    public function system(): BelongsTo
    {
        return $this->belongsTo(RuleSystem::class, 'rule_system_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id');
    }

    public function translations(): HasMany
    {
        return $this->hasMany(SystemEntryTranslation::class);
    }

    /**
     * The text to show for $locale: that language if it exists, else the system's original, so a
     * reader always gets words even before a translation is done. Load `translations` first.
     */
    public function textFor(string $locale, string $sourceLocale): ?SystemEntryTranslation
    {
        return $this->translations->firstWhere('locale', $locale)
            ?? $this->translations->firstWhere('locale', $sourceLocale);
    }
}
