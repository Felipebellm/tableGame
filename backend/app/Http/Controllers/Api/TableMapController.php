<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Maps\ReadyMadeMaps;
use App\Maps\TableMaps;
use App\Models\GameTable;
use App\Models\TableMap;
use Illuminate\Http\File;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * A table's maps. The game master prepares them and picks the one players see; a player never
 * learns about the others. Every change answers with what the Map page shows, and tells the
 * table's open pages to ask for it.
 */
class TableMapController extends Controller
{
    /** The browser shrinks images to this before sending them, so nobody downloads more than a screen can use. */
    private const LONGEST_SIDE = 4096;

    private const SHORTEST_SIDE = 200;

    /** Also the most PHP accepts: backend/uploads.ini, read by the Dockerfile. */
    private const MOST_MEGABYTES = 10;

    private const NAME = ['required', 'string', 'max:80'];

    private const SQUARES_ACROSS = ['numeric', 'between:5,200'];

    public function __construct(private TableMaps $maps) {}

    /** The game master gets every map, a player only the one being shown, if any. */
    public function index(Request $request, GameTable $table)
    {
        Gate::authorize('view', $table);

        $page = $this->maps->page($request, $table);

        return $request->query('since') === $page['revision'] ? response()->noContent() : response()->json($page);
    }

    /** Add a map. Players don't see it until it is shown. */
    public function store(Request $request, GameTable $table)
    {
        Gate::authorize('update', $table);

        $data = $request->validate([
            'image' => [
                'bail', 'required', 'file', 'mimes:jpg,png,webp', 'max:'.(self::MOST_MEGABYTES * 1024),
                sprintf('dimensions:min_width=%1$d,min_height=%1$d,max_width=%2$d,max_height=%2$d', self::SHORTEST_SIDE, self::LONGEST_SIDE),
            ],
            'name' => self::NAME,
            'squares_across' => ['required', ...self::SQUARES_ACROSS],
        ], [
            'image.required' => __('Choose an image.'),
            'image.mimes' => __('Choose a JPEG, PNG or WebP image.'),
            'image.max' => __('The image can have at most :max MB.', ['max' => self::MOST_MEGABYTES]),
            'image.uploaded' => __('The image can have at most :max MB.', ['max' => self::MOST_MEGABYTES]),
            'image.dimensions' => __('Each side of the image must have :min to :max pixels.', ['min' => self::SHORTEST_SIDE, 'max' => self::LONGEST_SIDE]),
            ...$this->messages(),
        ]);

        $this->add($table, $data['name'], $data['image'], $data['squares_across']);

        return response()->json($this->maps->page($request, $table), 201);
    }

    /** Add a copy of a map that comes with the app, under the name it has in the game master's language. */
    public function storeReadyMade(Request $request, GameTable $table)
    {
        Gate::authorize('update', $table);

        $data = $request->validate([
            'ready_made' => ['required', 'string', Rule::in(array_keys(ReadyMadeMaps::SQUARES_ACROSS))],
            'name' => self::NAME,
        ], $this->messages());

        $this->add($table, $data['name'], new File(ReadyMadeMaps::image($data['ready_made'])), ReadyMadeMaps::SQUARES_ACROSS[$data['ready_made']]);

        return response()->json($this->maps->page($request, $table), 201);
    }

    /** Rename the map, fit its grid, or show it to the players in place of the one they see. */
    public function update(Request $request, GameTable $table, TableMap $map)
    {
        Gate::authorize('update', $table);

        $data = $request->validate([
            'name' => ['sometimes', ...self::NAME],
            'squares_across' => ['sometimes', 'required', ...self::SQUARES_ACROSS],
            'offset_x' => ['sometimes', 'required', 'numeric', 'between:0,1'],
            'offset_y' => ['sometimes', 'required', 'numeric', 'between:0,1'],
            'grid_visible' => ['sometimes', 'required', 'boolean'],
            'shown' => ['sometimes', 'required', 'boolean'],
        ], $this->messages());

        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }

        $this->maps->change($table, function () use ($table, $map, $data) {
            if ($data['shown'] ?? false) {
                $table->maps()->whereKeyNot($map->id)->update(['shown' => false]);
            }
            // As it is now: another window may have hidden it since this request read it.
            $table->maps()->findOrFail($map->id)->update($data);
        });

        return response()->json($this->maps->page($request, $table));
    }

    public function destroy(Request $request, GameTable $table, TableMap $map)
    {
        Gate::authorize('update', $table);

        $this->maps->change($table, fn () => $map->delete());

        return response()->json($this->maps->page($request, $table));
    }

    /** The picture itself. A map that isn't shown doesn't exist for players. */
    public function image(Request $request, GameTable $table, TableMap $map)
    {
        Gate::authorize('view', $table);

        $images = Storage::disk(TableMap::DISK);
        abort_unless(($map->shown || $this->maps->isMaster($request->user(), $table)) && $images->exists($map->image), 404);

        // A map's image never changes, so the browser keeps it; for this person only.
        return $images->response($map->image, headers: [
            'Cache-Control' => 'private, max-age=604800, immutable',
            'Vary' => 'Authorization',
        ]);
    }

    private function add(GameTable $table, string $name, File|UploadedFile $image, float $squaresAcross): void
    {
        $this->maps->change($table, function () use ($table, $name, $image, $squaresAcross) {
            if ($table->maps()->count() >= TableMap::MOST_PER_TABLE) {
                throw ValidationException::withMessages([
                    'image' => __('A table can have :max maps. Delete one first.', ['max' => TableMap::MOST_PER_TABLE]),
                ]);
            }

            [$width, $height] = getimagesize($image->getRealPath());
            $table->maps()->create([
                'name' => trim($name),
                'image' => $this->keep($image, $table),
                'width' => $width,
                'height' => $height,
                'squares_across' => $squaresAcross,
            ]);
        });
    }

    private function keep(File|UploadedFile $image, GameTable $table): string
    {
        return Storage::disk(TableMap::DISK)->putFile(TableMap::folder($table), $image)
            ?: throw new RuntimeException('The map image could not be saved. Can PHP write to storage/app/private?');
    }

    private function messages(): array
    {
        $across = __('Say how many squares fit across the map, from 5 to 200.');

        return [
            'name.required' => __('Give the map a name.'),
            'squares_across.required' => $across,
            'squares_across.numeric' => $across,
            'squares_across.between' => $across,
        ];
    }
}
