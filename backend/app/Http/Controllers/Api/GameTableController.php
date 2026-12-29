<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\GameTableResource;
use App\Live\LiveTable;
use App\Models\GameTable;
use App\Models\RuleSystem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class GameTableController extends Controller
{
    private const RELATIONS = ['system:id,name', 'members.user:id,name'];

    /** Every table the signed-in person sits at, most recently active first. */
    public function index(Request $request)
    {
        $tables = GameTable::query()
            ->withMember($request->user())
            ->with(self::RELATIONS)
            ->latest('updated_at')
            ->latest('id')
            ->get();

        return GameTableResource::collection($tables);
    }

    /** Start a table. Whoever creates it is its game master. */
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:2000'],
            'rule_system_id' => ['required', 'integer'],
        ], [
            'name.required' => __('Give the table a name.'),
            'rule_system_id.required' => __('Choose a rule system.'),
        ]);

        $system = RuleSystem::query()->usableBy($request->user())->find($data['rule_system_id']);

        if (! $system) {
            throw ValidationException::withMessages([
                'rule_system_id' => __('Choose one of the listed rule systems.'),
            ]);
        }

        $table = GameTable::createWithMaster($request->user(), $system, [
            'name' => trim($data['name']),
            'description' => $this->cleanDescription($data['description'] ?? null),
        ]);

        return (new GameTableResource($table->load(self::RELATIONS)))
            ->response()
            ->setStatusCode(201);
    }

    public function show(GameTable $table)
    {
        Gate::authorize('view', $table);

        return new GameTableResource($table->load(self::RELATIONS));
    }

    /** Rename the table or change its description. The rule system is fixed once chosen. */
    public function update(Request $request, GameTable $table)
    {
        Gate::authorize('update', $table);

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:80'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ], [
            'name.required' => __('Give the table a name.'),
        ]);

        if (array_key_exists('name', $data)) {
            $table->name = trim($data['name']);
        }
        if (array_key_exists('description', $data)) {
            $table->description = $this->cleanDescription($data['description']);
        }
        $table->save();

        return new GameTableResource($table->load(self::RELATIONS));
    }

    /** Delete the table, its seats and its pending invitations. */
    public function destroy(GameTable $table, LiveTable $live)
    {
        Gate::authorize('delete', $table);

        $table->delete();
        $live->tableGone($table);

        return response()->noContent();
    }

    private function cleanDescription(?string $description): ?string
    {
        $description = trim((string) $description);

        return $description === '' ? null : $description;
    }
}
