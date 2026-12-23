<?php

namespace App\Http\Resources;

use App\Models\SystemEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\App;

/**
 * An entry in the reader's language, or in the system's original language until it is translated.
 * `locale` says which one the text is in, so the interface can mark untranslated text. The list
 * form carries the labels (`fields`, e.g. a spell's range), so a list can show them translated.
 * A list asked for with `?brief=1` carries only the key and the name: the names an entry's data
 * points to (a spell's school, a class's saving throws), without every class's level table.
 *
 * Load `translations` (and, for the full form, `parent.translations` and `children.translations`)
 * and set `system` first.
 *
 * @mixin SystemEntry
 */
class SystemEntryResource extends JsonResource
{
    /**
     * Keep numeric keys in `data`: a spell's damage by slot level is {"3": "8d6", "4": "9d6"}, and
     * without this Laravel renumbers it into a list, so slot 3 would read "11d6".
     */
    public bool $preserveKeys = true;

    /** Include the body, the translation status, the parent and the children: the form for one entry. */
    private bool $full = false;

    public function full(): static
    {
        $this->full = true;

        return $this;
    }

    public function toArray(Request $request): array
    {
        $sourceLocale = $this->system->source_locale;
        $text = $this->textFor(App::getLocale(), $sourceLocale);

        if (! $this->full && $request->boolean('brief')) {
            return ['key' => $this->key, 'kind' => $this->kind, 'name' => $text?->name, 'locale' => $text?->locale];
        }

        $entry = [
            'id' => $this->id,
            'key' => $this->key,
            'kind' => $this->kind,
            'name' => $text?->name,
            'summary' => $text?->summary,
            'locale' => $text?->locale,
            'data' => $this->data,
            'fields' => $text?->fields ?: (object) [],
        ];

        if (! $this->full) {
            return $entry;
        }

        $brief = fn (SystemEntry $other) => [
            'id' => $other->id,
            'key' => $other->key,
            'kind' => $other->kind,
            'name' => $other->textFor(App::getLocale(), $sourceLocale)?->name,
        ];

        return [
            ...$entry,
            'body' => $text?->body,
            // original, draft (machine or first pass) or reviewed: drafts are marked for readers.
            'status' => $text?->status,
            'parent' => $this->parent ? $brief($this->parent) : null,
            'children' => $this->children
                ->sortBy(fn (SystemEntry $child) => [$child->sort_order, $child->id])
                ->values()
                ->map(fn (SystemEntry $child) => [
                    ...$brief($child),
                    'summary' => $child->textFor(App::getLocale(), $sourceLocale)?->summary,
                ]),
        ];
    }
}
