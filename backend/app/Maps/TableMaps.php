<?php

namespace App\Maps;

use App\Characters\Rulebook;
use App\Http\Resources\MapTokenResource;
use App\Http\Resources\TableMapResource;
use App\Live\LiveTable;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\MapToken;
use App\Models\TableMap;
use App\Models\TableMember;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** What the controllers of the maps and of their tokens share: the Map page's data, and changing it. */
class TableMaps
{
    public function __construct(private LiveTable $live) {}

    /**
     * What the Map page shows this person: every map for the game master, for a player only the one
     * being shown, without its hidden tokens. `revision` changes whenever any of it does.
     */
    public function page(Request $request, GameTable $table): array
    {
        $isMaster = $this->isMaster($request->user(), $table);
        $maps = $table->maps()
            ->when(! $isMaster, fn ($maps) => $maps->where('shown', true))
            ->with(['tokens' => fn ($tokens) => $tokens->when(! $isMaster, fn ($tokens) => $tokens->where('hidden', false))->orderBy('id'), 'tokens.character'])
            ->orderBy('id')->get();

        $vitals = $this->vitals($table, $maps->flatMap(fn (TableMap $map) => $map->tokens->pluck('character'))->filter()->unique('id'));

        $page = [
            'table' => ['id' => $table->id, 'name' => $table->name],
            'my_role' => $isMaster ? TableMember::MASTER : TableMember::PLAYER,
            'maps' => $maps->map(fn (TableMap $map) => [
                ...(new TableMapResource($map))->resolve($request),
                'tokens' => $map->tokens->map(fn (MapToken $token) => (new MapTokenResource($token, $map, $isMaster, $vitals[$token->character_id] ?? null))->resolve($request))->all(),
            ])->all(),
            // For the game master to put on a map.
            ...($isMaster ? ['characters' => $table->characters()->orderBy('id')->get(['id', 'name'])->map->only('id', 'name')->all()] : []),
        ];

        return ['revision' => md5(json_encode($page)), ...$page];
    }

    /** Change the table's maps, one request at a time, and tell its open pages. */
    public function change(GameTable $table, callable $change): void
    {
        DB::transaction(function () use ($table, $change) {
            GameTable::whereKey($table->id)->lockForUpdate()->firstOrFail();
            $change();
        });

        $this->live->mapsChanged($table);
    }

    public function isMaster(User $user, GameTable $table): bool
    {
        return $table->roleOf($user) === TableMember::MASTER;
    }

    /**
     * @param  iterable<Character>  $characters
     * @return array<int, array<string, mixed>> by character id
     */
    private function vitals(GameTable $table, iterable $characters): array
    {
        $rules = Rulebook::for($table->system);
        $vitals = [];
        foreach ($rules ? $characters : [] as $character) {
            $vitals[$character->id] = $rules->vitals($character->setRelation('table', $table));
        }

        return $vitals;
    }
}
