<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** The words of one entry in one language. */
class SystemEntryTranslation extends Model
{
    /** Text in the system's own language. */
    public const ORIGINAL = 'original';

    /** Translated but not yet reviewed by a person. */
    public const DRAFT = 'draft';

    /** Translated and checked. */
    public const REVIEWED = 'reviewed';

    public const TRANSLATION_STATUSES = [self::DRAFT, self::REVIEWED];

    protected $fillable = ['locale', 'name', 'summary', 'body', 'fields', 'status', 'source_hash'];

    protected function casts(): array
    {
        return [
            'fields' => 'array',
        ];
    }

    public function entry(): BelongsTo
    {
        return $this->belongsTo(SystemEntry::class, 'system_entry_id');
    }

    /**
     * Fingerprint of the words, used to notice when an original changes after it was translated.
     *
     * @param  array{name: string, summary: ?string, body: ?string, fields: ?array}  $content
     */
    public static function hashOf(array $content): string
    {
        $fields = $content['fields'] ?? null;
        if (is_array($fields)) {
            ksort($fields);
        }

        return sha1(json_encode([
            $content['name'],
            $content['summary'] ?? null,
            $content['body'] ?? null,
            $fields ?: null,
        ], JSON_UNESCAPED_UNICODE));
    }

    public function contentHash(): string
    {
        return self::hashOf($this->only(['name', 'summary', 'body', 'fields']));
    }
}
