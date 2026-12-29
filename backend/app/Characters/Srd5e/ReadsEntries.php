<?php

namespace App\Characters\Srd5e;

use App\Models\RuleSystem;
use App\Models\SystemEntry;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/** Reading a rule system's entries: by key, their names, and the keys a result points at. */
trait ReadsEntries
{
    /** @return Collection<string, SystemEntry> */
    private function entries(RuleSystem $system, array $keys): Collection
    {
        return $keys === [] ? collect() : $system->entries()->whereIn('key', array_values($keys))->get()->keyBy('key');
    }

    /**
     * Names of the entries a result points at, in $locale (falling back to the original). An
     * ability also gets its short form ("STR") next to its full name, and a magic item who can
     * attune to it, when not everyone can ("Wizard").
     *
     * @return array<string, array{name: string, kind: string, short?: string, attunement?: string}>
     */
    private function names(RuleSystem $system, array $keys, string $locale): array
    {
        $names = [];
        foreach ($system->entries()->whereIn('key', $keys)->with('translations')->get() as $entry) {
            $text = $entry->textFor($locale, $system->source_locale);
            $name = ['name' => $text?->fields['full_name'] ?? $text?->name ?? $entry->key, 'kind' => $entry->kind];
            if ($entry->kind === 'ability') {
                $name['short'] = $text?->name;
            }
            if (isset($text?->fields['attunement'])) {
                $name['attunement'] = $text->fields['attunement'];
            }
            $names[$entry->key] = $name;
        }

        return $names;
    }

    /** Every entry key anywhere in $result, so their names can be sent along. Arrays only. */
    private function keysIn(array $result): array
    {
        $keys = [];
        array_walk_recursive($result, function ($value) use (&$keys) {
            if (is_string($value) && preg_match('/^[a-z-]+\.[a-z0-9._-]+$/', $value)) {
                $keys[$value] = true;
            }
        });

        return array_keys($keys);
    }

    /** Entry keys from a list of references, optionally only those starting with $prefix. */
    private function keys(array $references, string $prefix): array
    {
        return array_values(array_filter(
            array_map(fn ($reference) => is_array($reference) ? ($reference['key'] ?? null) : null, $references),
            fn ($key) => is_string($key) && str_starts_with($key, $prefix),
        ));
    }

    /** Distinct strings from $input, all in $allowed, none in $excluded, at most $max. */
    private function pick(mixed $input, array $allowed, int $max, array $excluded, string $field, string $message): array
    {
        $picked = is_array($input) ? array_values(array_unique(array_filter($input, 'is_string'))) : [];
        if (count($picked) > $max || array_diff($picked, $allowed) !== [] || array_intersect($picked, $excluded) !== []) {
            $this->fail($field, $message);
        }
        sort($picked);

        return $picked;
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
