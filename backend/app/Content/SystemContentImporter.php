<?php

namespace App\Content;

use App\Http\Middleware\SetLocaleFromHeader;
use App\Models\RuleSystem;
use App\Models\SystemEntry;
use App\Models\SystemEntryTranslation;
use Illuminate\Support\Facades\DB;
use JsonException;

/**
 * Loads a predefined system's content from JSON files (see database/content/README.md).
 *
 * Every file is checked before anything is written, and the whole import is one transaction: it
 * applies completely or not at all. Running it again with the same files changes nothing.
 * Entries that are no longer in the files are kept (characters may point at them) and reported.
 */
class SystemContentImporter
{
    private const KEY_PATTERN = '/^[a-z0-9][a-z0-9._-]*$/';

    private const ENTRY_FIELDS = ['key', 'kind', 'parent', 'sort', 'data'];

    private const TEXT_FIELDS = ['name', 'summary', 'body', 'fields', 'status'];

    /** @var list<string> */
    private array $problems = [];

    /**
     * @return array{entries: array{created: int, updated: int, unchanged: int, not_in_files: int}, texts: array<string, array{written: int, unchanged: int}>}
     */
    public function import(RuleSystem $system, string $path): array
    {
        $this->problems = [];

        $entries = $this->readEntries($path);
        $texts = $this->readTexts($path, $system->source_locale, $entries);

        if ($this->problems) {
            throw new ContentImportException($this->problems);
        }

        return DB::transaction(fn () => $this->write($system, $entries, $texts));
    }

    /** @return array<string, array{kind: string, parent: ?string, sort: int, data: ?array}> */
    private function readEntries(string $path): array
    {
        $files = glob($path.'/entries/*.json') ?: [];
        if (! $files) {
            $this->problems[] = "No entry files in {$path}/entries.";

            return [];
        }

        $entries = [];
        foreach ($files as $file) {
            $name = 'entries/'.basename($file);
            $items = $this->decode($file, $name);
            if ($items === null) {
                continue;
            }
            if (! array_is_list($items)) {
                $this->problems[] = "{$name}: must be a list of entries.";

                continue;
            }

            foreach ($items as $index => $item) {
                $where = "{$name} #".($index + 1);
                if (! is_array($item) || ($item && array_is_list($item))) {
                    $this->problems[] = "{$where}: must be an object.";

                    continue;
                }
                $this->rejectUnknown($item, self::ENTRY_FIELDS, $where);

                $key = $item['key'] ?? null;
                if (! $this->validKey($key)) {
                    $this->problems[] = "{$where}: \"key\" must be lowercase letters, digits, dots, dashes or underscores.";

                    continue;
                }
                $where = "{$name} \"{$key}\"";
                if (isset($entries[$key])) {
                    $this->problems[] = "{$where}: the key is used twice.";

                    continue;
                }
                if (! $this->validKey($item['kind'] ?? null) || strlen($item['kind']) > 40) {
                    $this->problems[] = "{$where}: \"kind\" must be a short lowercase word, e.g. \"spell\".";
                }
                $parent = $item['parent'] ?? null;
                if ($parent !== null && (! is_string($parent) || $parent === $key)) {
                    $this->problems[] = "{$where}: \"parent\" must be the key of another entry.";
                }
                $sort = $item['sort'] ?? 0;
                if (! is_int($sort) || $sort < 0) {
                    $this->problems[] = "{$where}: \"sort\" must be a whole number, 0 or more.";
                }
                $data = $item['data'] ?? null;
                if ($data !== null && (! is_array($data) || ($data && array_is_list($data)))) {
                    $this->problems[] = "{$where}: \"data\" must be an object.";
                }

                $entries[$key] = [
                    'kind' => (string) ($item['kind'] ?? ''),
                    'parent' => is_string($parent) ? $parent : null,
                    'sort' => is_int($sort) ? $sort : 0,
                    'data' => is_array($data) && $data ? $data : null,
                ];
            }
        }

        foreach ($entries as $key => $entry) {
            if ($entry['parent'] !== null && ! isset($entries[$entry['parent']])) {
                $this->problems[] = "\"{$key}\": its parent \"{$entry['parent']}\" is not an entry.";

                continue;
            }

            $seen = [$key => true];
            for ($parent = $entry['parent']; $parent !== null && isset($entries[$parent]); $parent = $entries[$parent]['parent']) {
                if (isset($seen[$parent])) {
                    $this->problems[] = "\"{$key}\": its parents loop back to it.";

                    break;
                }
                $seen[$parent] = true;
            }
        }

        return $entries;
    }

    /**
     * @param  array<string, mixed>  $entries
     * @return array<string, array<string, array{name: string, summary: ?string, body: ?string, fields: ?array, status: string}>>
     */
    private function readTexts(string $path, string $sourceLocale, array $entries): array
    {
        $texts = [];
        foreach (glob($path.'/text/*', GLOB_ONLYDIR) ?: [] as $dir) {
            $locale = basename($dir);
            if (! in_array($locale, SetLocaleFromHeader::SUPPORTED, true)) {
                $this->problems[] = "text/{$locale}: not a language the app supports (".implode(', ', SetLocaleFromHeader::SUPPORTED).').';

                continue;
            }

            $texts[$locale] = [];
            foreach (glob($dir.'/*.json') ?: [] as $file) {
                $name = "text/{$locale}/".basename($file);
                $items = $this->decode($file, $name);
                if ($items === null) {
                    continue;
                }
                if ($items && array_is_list($items)) {
                    $this->problems[] = "{$name}: must be an object keyed by entry key.";

                    continue;
                }

                foreach ($items as $key => $text) {
                    $where = "{$name} \"{$key}\"";
                    if (! isset($entries[$key])) {
                        $this->problems[] = "{$where}: no entry has this key.";

                        continue;
                    }
                    if (isset($texts[$locale][$key])) {
                        $this->problems[] = "{$where}: this entry already has {$locale} text in another file.";

                        continue;
                    }
                    if (! is_array($text) || ($text && array_is_list($text))) {
                        $this->problems[] = "{$where}: must be an object.";

                        continue;
                    }
                    $this->rejectUnknown($text, self::TEXT_FIELDS, $where);

                    $texts[$locale][$key] = $this->readText($text, $where, $locale === $sourceLocale);
                }
            }
        }

        foreach (array_keys($entries) as $key) {
            if (! isset($texts[$sourceLocale][$key])) {
                $this->problems[] = "\"{$key}\": has no {$sourceLocale} text, the system's own language.";
            }
        }

        return $texts;
    }

    /** @return array{name: string, summary: ?string, body: ?string, fields: ?array, status: string} */
    private function readText(array $text, string $where, bool $isSource): array
    {
        $name = is_string($text['name'] ?? null) ? trim($text['name']) : '';
        if ($name === '' || mb_strlen($name) > 255) {
            $this->problems[] = "{$where}: \"name\" is required (255 characters at most).";
        }

        foreach (['summary', 'body'] as $field) {
            if (isset($text[$field]) && ! is_string($text[$field])) {
                $this->problems[] = "{$where}: \"{$field}\" must be text.";
            }
        }

        $fields = $text['fields'] ?? null;
        if ($fields !== null) {
            $isObject = is_array($fields) && (! $fields || ! array_is_list($fields));
            if (! $isObject || array_filter($fields, fn ($value) => ! is_string($value))) {
                $this->problems[] = "{$where}: \"fields\" must be an object of short texts.";
                $fields = null;
            }
        }

        if ($isSource) {
            if (isset($text['status'])) {
                $this->problems[] = "{$where}: the system's own language has no \"status\"; it is the original.";
            }
            $status = SystemEntryTranslation::ORIGINAL;
        } else {
            $status = $text['status'] ?? SystemEntryTranslation::DRAFT;
            if (! in_array($status, SystemEntryTranslation::TRANSLATION_STATUSES, true)) {
                $this->problems[] = "{$where}: \"status\" must be \"draft\" or \"reviewed\".";
            }
        }

        return [
            'name' => $name,
            'summary' => $this->clean($text['summary'] ?? null),
            'body' => $this->clean($text['body'] ?? null),
            'fields' => $fields ?: null,
            'status' => (string) $status,
        ];
    }

    private function write(RuleSystem $system, array $entries, array $texts): array
    {
        $report = [
            'entries' => ['created' => 0, 'updated' => 0, 'unchanged' => 0, 'not_in_files' => 0],
            'texts' => [],
        ];

        $existing = $system->entries()->with('translations')->get()->keyBy('key');
        $report['entries']['not_in_files'] = $existing->keys()->diff(array_keys($entries))->count();

        /** @var array<string, SystemEntry> $saved */
        $saved = [];
        foreach ($entries as $key => $entry) {
            $model = $existing[$key] ?? new SystemEntry(['key' => $key]);
            $model->rule_system_id = $system->id;
            $model->fill(['kind' => $entry['kind'], 'sort_order' => $entry['sort'], 'data' => $entry['data']]);
            $saved[$key] = $model;
        }

        // Parents after every entry has an id. Counted once both passes are done.
        foreach ($saved as $model) {
            if (! $model->exists) {
                $model->save();
            }
        }
        foreach ($entries as $key => $entry) {
            $model = $saved[$key];
            $model->parent_id = $entry['parent'] !== null ? $saved[$entry['parent']]->id : null;
            $isNew = $model->wasRecentlyCreated;
            $isDirty = $model->isDirty();
            $model->save();
            $report['entries'][$isNew ? 'created' : ($isDirty ? 'updated' : 'unchanged')]++;
        }

        // The original first: translations record the hash of the original they were made from.
        $sourceLocale = $system->source_locale;
        $sourceHashes = [];
        foreach ($texts[$sourceLocale] ?? [] as $key => $text) {
            $sourceHashes[$key] = SystemEntryTranslation::hashOf($text);
        }

        $locales = array_unique([$sourceLocale, ...array_keys($texts)]);
        foreach ($locales as $locale) {
            $report['texts'][$locale] = ['written' => 0, 'unchanged' => 0];

            foreach ($texts[$locale] ?? [] as $key => $text) {
                $entry = $saved[$key];
                $row = $entry->translations->firstWhere('locale', $locale)
                    ?? $entry->translations()->make(['locale' => $locale]);

                $contentChanged = ! $row->exists || $row->contentHash() !== SystemEntryTranslation::hashOf($text);
                $row->fill($text);

                if ($locale === $sourceLocale) {
                    $row->source_hash = null;
                } elseif ($contentChanged) {
                    // A new or edited translation is taken to match the current original. If only
                    // the original changed, the old hash stays and the translation shows as stale.
                    $row->source_hash = $sourceHashes[$key];
                }

                if ($row->isDirty()) {
                    $row->save();
                    $report['texts'][$locale]['written']++;
                } else {
                    $report['texts'][$locale]['unchanged']++;
                }
            }
        }

        return $report;
    }

    private function decode(string $file, string $name): ?array
    {
        try {
            $decoded = json_decode((string) file_get_contents($file), true, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            $this->problems[] = "{$name}: not valid JSON ({$exception->getMessage()}).";

            return null;
        }

        if (! is_array($decoded)) {
            $this->problems[] = "{$name}: must hold a JSON list or object.";

            return null;
        }

        return $decoded;
    }

    private function rejectUnknown(array $item, array $allowed, string $where): void
    {
        foreach (array_diff(array_keys($item), $allowed) as $unknown) {
            $this->problems[] = "{$where}: unknown field \"{$unknown}\" (allowed: ".implode(', ', $allowed).').';
        }
    }

    private function validKey(mixed $key): bool
    {
        return is_string($key) && strlen($key) <= 120 && preg_match(self::KEY_PATTERN, $key) === 1;
    }

    private function clean(mixed $text): ?string
    {
        if (! is_string($text)) {
            return null;
        }
        $text = trim(str_replace("\r\n", "\n", $text));

        return $text === '' ? null : $text;
    }
}
