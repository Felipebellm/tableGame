<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\SystemEntryResource;
use App\Models\RuleSystem;
use App\Models\SystemEntry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/** Read a rule system's content (the compendium) in the reader's language. */
class SystemEntryController extends Controller
{
    /**
     * Top-level entries, or the children of `parent` (an entry key), optionally of some kinds:
     * `kind=spell`, or several at once, `kind=ability,skill` (the compendium's name lookups).
     * Not paginated: a whole kind is a few hundred short rows at most, and the list is sorted by
     * the name in the reader's language, which the database can't do across the fallback.
     */
    public function index(Request $request, RuleSystem $system)
    {
        Gate::authorize('view', $system);

        $filters = $request->validate([
            'kind' => ['sometimes', 'string', 'max:200'],
            'parent' => ['sometimes', 'string', 'max:120'],
            'brief' => ['sometimes', 'boolean'],
        ]);

        $query = $system->entries()->with('translations');

        if (isset($filters['parent'])) {
            $parent = $system->entries()->where('key', $filters['parent'])->firstOrFail();
            $query->where('parent_id', $parent->id);
        } else {
            $query->whereNull('parent_id');
        }

        if (isset($filters['kind'])) {
            $query->whereIn('kind', explode(',', $filters['kind']));
        }

        $locale = App::getLocale();
        $sortName = fn (SystemEntry $entry) => Str::lower(Str::ascii(
            (string) $entry->textFor($locale, $system->source_locale)?->name,
        ));
        $entries = $query->get()
            ->each(fn (SystemEntry $entry) => $entry->setRelation('system', $system))
            ->sortBy([
                fn (SystemEntry $a, SystemEntry $b) => $a->sort_order <=> $b->sort_order,
                // Accent- and case-insensitive, so "Ácido" sorts with the A's, not after Z.
                fn (SystemEntry $a, SystemEntry $b) => $sortName($a) <=> $sortName($b),
            ])
            ->values();

        return SystemEntryResource::collection($entries);
    }

    /** One entry with its full text, its parent and its children. */
    public function show(RuleSystem $system, SystemEntry $entry)
    {
        Gate::authorize('view', $system);

        $entry->load(['translations', 'parent.translations', 'children.translations'])
            ->setRelation('system', $system);

        return (new SystemEntryResource($entry))->full();
    }
}
