<?php

namespace App\Http\Controllers\Api;

use App\Characters\CharacterRules;
use App\Characters\Rulebook;
use App\Http\Controllers\Controller;
use App\Http\Resources\CharacterResource;
use App\Models\Character;
use App\Models\GameTable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Gate;

/**
 * The characters at a table. Anyone at the table sees who plays whom; a sheet is seen by its
 * player and the game master, and changed by its player only.
 */
class CharacterController extends Controller
{
    /** The table's party: names, classes and players, not the sheets. */
    public function index(GameTable $table)
    {
        Gate::authorize('view', $table);

        // Every character here sits at this table: share it (and its members) for the permission checks.
        $table->loadMissing('members');
        $characters = $table->characters()->with('user:id,name')->orderBy('id')->get()
            ->each(fn (Character $character) => $character->setRelation('table', $table));

        return CharacterResource::collection($characters)->additional([
            'names' => $this->names($table, $characters),
        ]);
    }

    /** Make a level 1 character by the table's rules. Anyone at the table may make their own. */
    public function store(Request $request, GameTable $table)
    {
        Gate::authorize('view', $table);
        $rules = $this->rulesFor($table);

        $input = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'class' => ['required', 'string', 'max:120'],
            'species' => ['required', 'string', 'max:120'],
            'subspecies' => ['nullable', 'string', 'max:120'],
            'size' => ['nullable', 'string', 'max:40'],
            'background' => ['required', 'string', 'max:120'],
            'ability_method' => ['required', 'string'],
            'abilities' => ['required', 'array'],
            'abilities.*' => ['integer'],
            'background_bonus' => ['present', 'array'],
            'background_bonus.*' => ['integer'],
            'skills' => ['present', 'array'],
            'skills.*' => ['string', 'max:120'],
            'class_equipment' => ['nullable', 'integer'],
            'background_equipment' => ['nullable', 'integer'],
        ], [
            'name.required' => __('Give the character a name.'),
        ]);

        $build = $rules->build($table, $request->user(), $input);

        $character = $table->characters()->create([
            'user_id' => $request->user()->id,
            'name' => trim($input['name']),
            'level' => 1,
            'build' => $build,
        ]);

        return $this->sheet($character, $rules)->response()->setStatusCode(201);
    }

    /** Roll 4d6, drop the lowest, six times, for the next character the player makes here. */
    public function roll(Request $request, GameTable $table)
    {
        Gate::authorize('view', $table);

        return response()->json($this->rulesFor($table)->rollAbilities($table, $request->user()));
    }

    public function show(GameTable $table, Character $character)
    {
        Gate::authorize('view', $character);

        return $this->sheet($character, $this->rulesFor($table));
    }

    /** Rename the character. Its build changes through levelling up, not here. */
    public function update(Request $request, GameTable $table, Character $character)
    {
        Gate::authorize('update', $character);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
        ], [
            'name.required' => __('Give the character a name.'),
        ]);

        $character->update(['name' => trim($data['name'])]);

        return $this->sheet($character, $this->rulesFor($table));
    }

    public function destroy(GameTable $table, Character $character)
    {
        Gate::authorize('delete', $character);

        $character->delete();

        return response()->noContent();
    }

    private function rulesFor(GameTable $table): CharacterRules
    {
        $rules = Rulebook::for($table->system);
        abort_if($rules === null, 422, __('This rule system has no character rules yet.'));

        return $rules;
    }

    private function sheet(Character $character, CharacterRules $rules): CharacterResource
    {
        $character->load(['user:id,name', 'table.system']);

        return (new CharacterResource($character))->withSheet($rules->sheet($character, App::getLocale()));
    }

    /** Names of the classes and species in the party list, in the reader's language. */
    private function names(GameTable $table, $characters): array
    {
        $keys = $characters->flatMap(fn (Character $character) => array_filter([
            $character->build['class'] ?? null,
            $character->build['species'] ?? null,
            $character->build['subspecies'] ?? null,
            $character->build['background'] ?? null,
        ]))->unique()->values()->all();
        $system = $table->system;
        $locale = App::getLocale();

        return $system->entries()->whereIn('key', $keys)->with('translations')->get()
            ->mapWithKeys(fn ($entry) => [$entry->key => $entry->textFor($locale, $system->source_locale)?->name ?? $entry->key])
            ->all();
    }
}
