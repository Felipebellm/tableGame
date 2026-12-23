<?php

namespace App\Content;

use App\Http\Middleware\SetLocaleFromHeader;
use App\Models\RuleSystem;
use App\Models\SystemEntry;
use App\Models\SystemEntryTranslation;

/** How far each language's translation of a system has come, kind by kind. */
class TranslationProgress
{
    /**
     * One row per kind and translated language: how many entries are reviewed, still a draft,
     * stale (the original changed since it was translated) or not translated at all.
     *
     * @return list<array{kind: string, locale: string, entries: int, reviewed: int, draft: int, stale: int, missing: int}>
     */
    public static function of(RuleSystem $system): array
    {
        $sourceLocale = $system->source_locale;
        $locales = array_values(array_diff(SetLocaleFromHeader::SUPPORTED, [$sourceLocale]));
        $rows = [];

        foreach ($system->entries()->with('translations')->get()->groupBy('kind')->sortKeys() as $kind => $entries) {
            foreach ($locales as $locale) {
                $row = ['kind' => $kind, 'locale' => $locale, 'entries' => $entries->count(), 'reviewed' => 0, 'draft' => 0, 'stale' => 0, 'missing' => 0];

                /** @var SystemEntry $entry */
                foreach ($entries as $entry) {
                    $translation = $entry->translations->firstWhere('locale', $locale);
                    $original = $entry->translations->firstWhere('locale', $sourceLocale);

                    if (! $translation) {
                        $row['missing']++;
                    } elseif ($original && $translation->source_hash !== $original->contentHash()) {
                        $row['stale']++;
                    } elseif ($translation->status === SystemEntryTranslation::REVIEWED) {
                        $row['reviewed']++;
                    } else {
                        $row['draft']++;
                    }
                }

                $rows[] = $row;
            }
        }

        return $rows;
    }
}
