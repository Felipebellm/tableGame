<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Maps\TableMaps;
use App\Models\GameTable;
use App\Models\MapToken;
use App\Models\TableMap;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * The tokens on a map. The game master puts them there, changes and moves them all; a player only
 * moves their own character, on the map being shown. Every change answers with the whole Map page.
 */
class MapTokenController extends Controller
{
    /** Far enough for any map; TableMap::within brings a position back to the map itself. */
    private const POSITION = ['integer', 'between:-1,5000'];

    public function __construct(private TableMaps $maps) {}

    /**
     * Put the table's `characters` on the map, or something new with a `name`, on the free squares
     * nearest to `x` and `y`: the middle of what the game master is looking at.
     */
    public function store(Request $request, GameTable $table, TableMap $map)
    {
        Gate::authorize('update', $table);

        $data = $request->validate([
            'characters' => ['sometimes', 'required', 'array', 'max:'.MapToken::MOST_PER_MAP],
            'characters.*' => ['integer', Rule::exists('characters', 'id')->where('game_table_id', $table->id)],
            'name' => ['required_without:characters', 'string', 'max:40'],
            'color' => ['required_without:characters', Rule::in(MapToken::COLORS)],
            'size' => ['required_without:characters', Rule::in(array_keys(MapToken::SIZES))],
            'hidden' => ['sometimes', 'required', 'boolean'],
            'x' => ['required', ...self::POSITION],
            'y' => ['required', ...self::POSITION],
        ], [
            'name.required_without' => __('Give the token a name.'),
        ]);

        $this->maps->change($table, function () use ($map, $data) {
            $there = $map->tokens()->get();
            $new = isset($data['characters'])
                ? collect($data['characters'])->unique()->diff($there->pluck('character_id'))->map(fn (int $id) => ['character_id' => $id])->values()->all()
                : [['name' => $this->freeName(trim($data['name']), $there->pluck('name')->all()), 'color' => $data['color'], 'size' => $data['size'], 'hidden' => $data['hidden'] ?? false]];

            if ($there->count() + count($new) > MapToken::MOST_PER_MAP) {
                throw ValidationException::withMessages([
                    'name' => __('A map can have :max tokens. Remove some first.', ['max' => MapToken::MOST_PER_MAP]),
                ]);
            }
            foreach ($new as $attributes) {
                $token = new MapToken($attributes);
                [$token->x, $token->y] = $map->freeSquare($data['x'], $data['y'], $token->squares(), $there);
                $there->push($map->tokens()->save($token));
            }
        });

        return response()->json($this->maps->page($request, $table), 201);
    }

    /** Move a token (`x` and `y`), or, for the game master, change how it looks and who sees it. */
    public function update(Request $request, GameTable $table, TableMap $map, MapToken $token)
    {
        Gate::authorize('view', $table);

        $data = $request->validate([
            'x' => ['required_with:y', ...self::POSITION],
            'y' => ['required_with:x', ...self::POSITION],
            'name' => ['sometimes', 'required', 'string', 'max:40'],
            'color' => ['sometimes', 'required', Rule::in(MapToken::COLORS)],
            'size' => ['sometimes', 'required', Rule::in(array_keys(MapToken::SIZES))],
            'hidden' => ['sometimes', 'required', 'boolean'],
        ], [
            'name.required' => __('Give the token a name.'),
        ]);

        if (! $this->maps->isMaster($request->user(), $table)) {
            abort_if(! $map->shown || $token->hidden, 404);
            abort_if(! $token->isPlayedBy($request->user()) || array_diff_key($data, ['x' => 0, 'y' => 0]) !== [], 403, __('You can only move your own character.'));
        }
        if ($token->character_id !== null) {
            unset($data['name'], $data['color'], $data['hidden']); // A character brings its own, and is there for all to see.
        }
        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }

        $this->maps->change($table, function () use ($map, $token, $data) {
            $token = $map->tokens()->findOrFail($token->id)->fill($data);
            [$token->x, $token->y] = $map->within($token->x, $token->y, $token->squares());
            $token->save();
        });

        return response()->json($this->maps->page($request, $table));
    }

    /** Take a token off the map. A character itself stays as it is. */
    public function destroy(Request $request, GameTable $table, TableMap $map, MapToken $token)
    {
        Gate::authorize('update', $table);

        $this->maps->change($table, fn () => $token->delete());

        return response()->json($this->maps->page($request, $table));
    }

    /** The second Goblin is Goblin 2, so everyone knows which one is meant. */
    private function freeName(string $name, array $taken): string
    {
        $taken = array_map(Str::lower(...), array_filter($taken));
        for ($free = $name, $n = 2; in_array(Str::lower($free), $taken, true); $n++) {
            $free = Str::limit($name, 40 - strlen(" {$n}"), '')." {$n}";
        }

        return $free;
    }
}
