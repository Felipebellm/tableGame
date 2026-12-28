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
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * The characters at a table. Anyone at the table sees who plays whom; a sheet is seen by its
 * player and the game master, and changed by its player only. The game master grants levels; the
 * player takes them, one at a time, with the choices each asks for.
 */
class CharacterController extends Controller
{
    private const MAX_LEVEL = 20;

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

    /** The game master grants the character its next level; its player then takes it. */
    public function grant(GameTable $table, Character $character)
    {
        Gate::authorize('grant', $character);
        // In one statement, so pressing twice can't go past 20.
        $granted = Character::query()->whereKey($character->id)->where('granted_level', '<', self::MAX_LEVEL)->increment('granted_level');
        abort_if($granted === 0, 422, __('Characters stop at level 20.'));
        $character->refresh();

        return $this->sheet($character, $this->rulesFor($table));
    }

    /** The game master takes back a level the player hasn't taken yet. */
    public function takeBack(GameTable $table, Character $character)
    {
        Gate::authorize('grant', $character);
        $taken = Character::query()->whereKey($character->id)->whereColumn('granted_level', '>', 'level')->decrement('granted_level');
        abort_if($taken === 0, 409, __('There is no level waiting to take back.'));
        $character->refresh();

        return $this->sheet($character, $this->rulesFor($table));
    }

    /** What the next level brings and asks for, for the player taking it. */
    public function levelUpOptions(GameTable $table, Character $character)
    {
        Gate::authorize('update', $character);
        $this->ensureLevelWaiting($character);

        $character->load('table.system');

        return response()->json([
            'name' => $character->name,
            ...$this->rulesFor($table)->levelUpOptions($character, App::getLocale()),
            // For links into the compendium.
            'system_id' => $table->rule_system_id,
        ]);
    }

    /** Take the next level with the player's choices. */
    public function levelUp(Request $request, GameTable $table, Character $character)
    {
        Gate::authorize('update', $character);
        $rules = $this->rulesFor($table);

        $input = $request->validate([
            'hit_points' => ['required', 'string'],
            'subclass' => ['nullable', 'string', 'max:120'],
            'feat' => ['nullable', 'string', 'max:120'],
            'increase' => ['nullable', 'array'],
            'increase.*' => ['nullable', 'integer'],
            'feat_skills' => ['nullable', 'array'],
            'feat_skills.*' => ['string', 'max:120'],
            'fighting_style' => ['nullable', 'string', 'max:120'],
        ], [
            'hit_points.required' => __('Take the fixed hit points or roll for them.'),
        ]);

        // One level at a time, even when the button is pressed twice.
        [$character, $result] = DB::transaction(function () use ($character, $rules, $input) {
            $locked = Character::query()->lockForUpdate()->findOrFail($character->id);
            $this->ensureLevelWaiting($locked);
            $locked->setRelation('table', $character->table);

            $result = $rules->levelUp($locked, $input);
            $locked->update(['level' => $locked->level + 1, 'build' => $result['build']]);

            return [$locked, $result];
        });

        // The sheet as usual (not wrapped in "data"), and what this level gave.
        return response()->json([
            ...$this->sheet($character, $rules)->resolve($request),
            'level_up' => ['level' => $character->level, 'hit_points' => $result['hit_points']],
        ]);
    }

    /** The spells the player can choose, and the choices so far. */
    public function spellOptions(GameTable $table, Character $character)
    {
        Gate::authorize('update', $character);
        $character->load('table.system');

        return response()->json([
            'name' => $character->name,
            ...$this->rulesFor($table)->spellOptions($character, App::getLocale()),
            'system_id' => $table->rule_system_id,
        ]);
    }

    /** Save the player's cantrips, spellbook, prepared spells and Magic Initiate choices. */
    public function chooseSpells(Request $request, GameTable $table, Character $character)
    {
        Gate::authorize('update', $character);
        $rules = $this->rulesFor($table);

        $input = $request->validate([
            'cantrips' => ['present', 'array'],
            'cantrips.*' => ['string', 'max:120'],
            'prepared' => ['present', 'array'],
            'prepared.*' => ['string', 'max:120'],
            'spellbook' => ['nullable', 'array'],
            'spellbook.*' => ['string', 'max:120'],
            'land' => ['nullable', 'string', 'max:40'],
            'initiate' => ['nullable', 'array'],
            'species' => ['nullable', 'array'],
            'tome' => ['nullable', 'array'],
        ]);

        $character->load('table.system');
        $character->update(['build' => $rules->chooseSpells($character, $input)]);

        return $this->sheet($character, $rules);
    }

    /** The choices inside the character's features and traits, and what's chosen so far. */
    public function choiceOptions(GameTable $table, Character $character)
    {
        Gate::authorize('update', $character);
        $character->load('table.system');

        return response()->json([
            'name' => $character->name,
            ...$this->rulesFor($table)->choiceOptions($character, App::getLocale()),
            'system_id' => $table->rule_system_id,
        ]);
    }

    /** Save the player's fighting style, weapon mastery, invocations, Metamagic, Expertise, species choices, languages and tools. */
    public function makeChoices(Request $request, GameTable $table, Character $character)
    {
        Gate::authorize('update', $character);
        $rules = $this->rulesFor($table);

        $input = $request->validate([
            'fighting_style' => ['nullable', 'string', 'max:120'],
            'mastery' => ['nullable', 'array'],
            'expertise' => ['nullable', 'array'],
            'order' => ['nullable', 'string', 'max:40'],
            'species_skill' => ['nullable', 'string', 'max:120'],
            'species_feat' => ['nullable', 'array'],
            'species_feat.key' => ['nullable', 'string', 'max:120'],
            'species_feat.skills' => ['nullable', 'array'],
            'invocations' => ['nullable', 'array'],
            'invocations.*.key' => ['required', 'string', 'max:120'],
            'invocations.*.target' => ['nullable', 'string', 'max:120'],
            'invocations.*.skills' => ['nullable', 'array'],
            'metamagic' => ['nullable', 'array'],
            'languages' => ['nullable', 'array'],
            'extra_languages' => ['nullable', 'array'],
            'tools' => ['nullable', 'array'],
        ]);

        $character->load('table.system');
        $character->update(['build' => $rules->makeChoices($character, $input)]);

        return $this->sheet($character, $rules);
    }

    /** The game master adds a spell the character found in play to its spellbook. */
    public function addFoundSpell(Request $request, GameTable $table, Character $character)
    {
        Gate::authorize('grant', $character);
        $rules = $this->rulesFor($table);
        $key = $request->validate(['spell' => ['required', 'string', 'max:120']])['spell'];

        $character->load('table.system');
        $character->update(['build' => $rules->addFoundSpell($character, $key)]);

        return $this->sheet($character, $rules);
    }

    /** The game master takes a found spell back out of the spellbook. */
    public function removeFoundSpell(GameTable $table, Character $character, string $spell)
    {
        Gate::authorize('grant', $character);
        $rules = $this->rulesFor($table);

        $character->load('table.system');
        $character->update(['build' => $rules->removeFoundSpell($character, $spell)]);

        return $this->sheet($character, $rules);
    }

    public function destroy(GameTable $table, Character $character)
    {
        Gate::authorize('delete', $character);

        $character->delete();

        return response()->noContent();
    }

    private function ensureLevelWaiting(Character $character): void
    {
        abort_if($character->granted_level <= $character->level, 409, __('No level is waiting: the game master grants the next one.'));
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
