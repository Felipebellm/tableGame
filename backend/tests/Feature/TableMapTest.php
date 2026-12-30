<?php

namespace Tests\Feature;

use App\Maps\ReadyMadeMaps;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\TableMap;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Preparing maps, showing one, and who gets to see what. */
class TableMapTest extends TestCase
{
    use RefreshDatabase;

    private User $master;

    private User $player;

    private GameTable $table;

    /** @var resource[] */
    private array $open = [];

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(TableMap::DISK);
        Http::preventStrayRequests();

        $this->master = User::factory()->create();
        $this->player = User::factory()->create();
        $this->table = GameTable::createWithMaster($this->master, RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(), ['name' => 'The Sunken Keep']);
        $this->table->addPlayer($this->player);
    }

    private function url(string $rest = ''): string
    {
        return "/api/tables/{$this->table->id}/maps{$rest}";
    }

    /** @param  array<string, mixed>  $with */
    private function upload(array $with = []): TestResponse
    {
        Sanctum::actingAs($this->master);

        return $this->post($this->url(), [
            'name' => 'Goblin Cave', 'squares_across' => 30, 'image' => UploadedFile::fake()->image('cave.jpg', 600, 400), ...$with,
        ], ['Accept' => 'application/json']);
    }

    private function map(string $name = 'Goblin Cave'): TableMap
    {
        $this->upload(['name' => $name])->assertCreated();

        return $this->table->maps()->latest('id')->firstOrFail();
    }

    /** A real upload, recognised by its content. Laravel's fake ones go by their name. */
    private function file(string $name, string $content): UploadedFile
    {
        $this->open[] = $file = tmpfile();
        fwrite($file, $content);

        return new UploadedFile(stream_get_meta_data($file)['uri'], $name, test: true);
    }

    /** The start of a WebP file, which is all that says its size. PHP's image library here can't draw one. */
    private function webp(int $width, int $height): UploadedFile
    {
        $side = fn (int $pixels) => substr(pack('V', $pixels - 1), 0, 3);
        $chunk = 'VP8X'.pack('V', 10)."\0\0\0\0".$side($width).$side($height);

        return $this->file('cave.webp', 'RIFF'.pack('V', 4 + strlen($chunk)).'WEBP'.$chunk);
    }

    public function test_the_game_master_adds_a_map_that_players_dont_see_yet(): void
    {
        $this->upload(['name' => ' Goblin Cave ', 'squares_across' => 30.5])
            ->assertCreated()
            ->assertJsonPath('table.name', 'The Sunken Keep')
            ->assertJsonPath('my_role', 'master')
            ->assertJsonCount(1, 'maps')
            ->assertJsonPath('maps.0.name', 'Goblin Cave')
            ->assertJsonPath('maps.0.width', 600)
            ->assertJsonPath('maps.0.height', 400)
            ->assertJsonPath('maps.0.squares_across', 30.5)
            ->assertJsonPath('maps.0.grid_visible', true)
            ->assertJsonPath('maps.0.shown', false)
            ->assertJsonMissingPath('maps.0.image');

        $map = $this->table->maps()->sole();
        $this->assertStringStartsWith("maps/{$this->table->id}/", $map->image);
        Storage::disk(TableMap::DISK)->assertExists($map->image);

        Sanctum::actingAs($this->player);
        $this->getJson($this->url())->assertOk()->assertJsonPath('my_role', 'player')->assertExactJsonStructure(['revision', 'table', 'my_role', 'maps'])->assertJsonCount(0, 'maps');
        $this->get($this->url("/{$map->id}/image"))->assertNotFound();
    }

    public function test_ready_made_maps_are_copied_to_the_table(): void
    {
        Sanctum::actingAs($this->master);
        $images = Storage::disk(TableMap::DISK);

        foreach (array_keys(ReadyMadeMaps::SQUARES_ACROSS) as $n => $key) {
            $across = ReadyMadeMaps::SQUARES_ACROSS[$key];
            $map = $this->postJson($this->url('/ready-made'), ['ready_made' => $key, 'name' => " Mapa {$n} "])
                ->assertCreated()->assertJsonCount($n + 1, 'maps')->json("maps.{$n}");

            $this->assertSame(["Mapa {$n}", $across, false], [$map['name'], (int) $map['squares_across'], $map['shown']]);
            // Whole squares, so the grid fits without the game master moving it.
            $this->assertSame([$across * 100, 0], [$map['width'], $map['height'] % 100], $key);

            $kept = $this->table->maps()->findOrFail($map['id'])->image;
            $this->assertStringStartsWith("maps/{$this->table->id}/", $kept);
            $this->assertStringEqualsFile(ReadyMadeMaps::image($key), $images->get($kept));
            $this->get($this->url("/{$map['id']}/image"))->assertOk()->assertHeader('Content-Type', 'image/webp');
        }

        // Deleting the table's copy leaves the original for the other tables.
        $this->deleteJson($this->url("/{$map['id']}"))->assertOk();
        $images->assertMissing($kept);
        $this->assertFileExists(ReadyMadeMaps::image($key));

        foreach ([['ready_made' => '../../.env'], ['ready_made' => ['cave']], ['ready_made' => null], ['name' => ' ']] as $wrong) {
            $this->postJson($this->url('/ready-made'), ['ready_made' => 'cave', 'name' => 'Cave', ...$wrong])
                ->assertUnprocessable()->assertJsonValidationErrors(array_keys($wrong));
        }
    }

    public function test_showing_a_map_replaces_the_one_players_saw(): void
    {
        [$cave, $keep] = [$this->map('Goblin Cave'), $this->map('Sunken Keep')];

        $this->patchJson($this->url("/{$cave->id}"), ['shown' => true])->assertOk()->assertJsonPath('maps.0.shown', true);
        $this->patchJson($this->url("/{$keep->id}"), ['shown' => true])->assertOk()->assertJsonPath('maps.0.shown', false)->assertJsonPath('maps.1.shown', true);
        // Again, and it stays shown.
        $this->patchJson($this->url("/{$keep->id}"), ['shown' => true])->assertOk()->assertJsonPath('maps.1.shown', true);

        Sanctum::actingAs($this->player);
        $this->getJson($this->url())->assertOk()->assertJsonCount(1, 'maps')->assertJsonPath('maps.0.name', 'Sunken Keep');
        $image = $this->get($this->url("/{$keep->id}/image"))->assertOk()->assertHeader('Content-Type', 'image/jpeg')->assertHeader('Vary', 'Authorization');
        $this->assertStringContainsString('private', $image->headers->get('Cache-Control'));
        $this->assertStringNotContainsString('public', $image->headers->get('Cache-Control'));
        $this->assertSame(Storage::disk(TableMap::DISK)->get($keep->image), $image->streamedContent());
        $this->get($this->url("/{$cave->id}/image"))->assertNotFound();

        Sanctum::actingAs($this->master);
        $this->get($this->url("/{$cave->id}/image"))->assertOk();
        $this->patchJson($this->url("/{$keep->id}"), ['shown' => false])->assertOk();
        Sanctum::actingAs($this->player);
        $this->getJson($this->url())->assertOk()->assertJsonCount(0, 'maps');
    }

    public function test_the_grid_and_name_can_be_changed(): void
    {
        $map = $this->map();

        $this->patchJson($this->url("/{$map->id}"), ['name' => ' Deep Cave ', 'squares_across' => 24.25, 'offset_x' => 0.5, 'offset_y' => 1, 'grid_visible' => false])
            ->assertOk()
            ->assertJsonPath('maps.0.name', 'Deep Cave')
            ->assertJsonPath('maps.0.squares_across', 24.25)
            ->assertJsonPath('maps.0.offset_x', 0.5)
            ->assertJsonPath('maps.0.grid_visible', false);

        foreach ([['name' => ' '], ['squares_across' => 4], ['squares_across' => 201], ['squares_across' => 'many'], ['offset_x' => -0.1], ['offset_y' => 1.1], ['shown' => 'perhaps']] as $wrong) {
            $this->patchJson($this->url("/{$map->id}"), $wrong)->assertUnprocessable()->assertJsonValidationErrors(array_keys($wrong));
        }
        $this->patchJson($this->url("/{$map->id}"), ['squares_across' => 4], ['Accept-Language' => 'pt-BR'])
            ->assertJsonPath('message', 'Informe quantos quadrados cabem na largura do mapa, de 5 a 200.');
    }

    public function test_only_images_of_a_sensible_size_are_accepted(): void
    {
        $image = fn (string $message, mixed $file) => $this->upload(['image' => $file])->assertUnprocessable()->assertJsonPath('errors.image.0', $message);

        $image('Choose an image.', null);
        $image('Choose a JPEG, PNG or WebP image.', $this->file('map.jpg', '<?php echo "not a picture";'));
        $image('Choose a JPEG, PNG or WebP image.', $this->file('map.png', '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"/>'));
        $image('Choose a JPEG, PNG or WebP image.', UploadedFile::fake()->image('map.gif', 600, 400));
        $image('Each side of the image must have 200 to 4096 pixels.', UploadedFile::fake()->image('map.png', 199, 400));
        $image('Each side of the image must have 200 to 4096 pixels.', $this->webp(5000, 400));
        $image('The image can have at most 10 MB.', UploadedFile::fake()->image('map.png', 300, 300)->size(10241));

        $this->assertSame([], Storage::disk(TableMap::DISK)->allFiles());
        $this->assertSame(0, TableMap::count());

        $this->upload(['image' => $this->webp(4096, 3000)])->assertCreated()->assertJsonPath('maps.0.width', 4096)->assertJsonPath('maps.0.height', 3000);
    }

    public function test_players_and_outsiders_cant_change_maps(): void
    {
        $map = $this->map();
        $try = fn () => [
            $this->postJson($this->url(), ['name' => 'Mine']),
            $this->postJson($this->url('/ready-made'), ['ready_made' => 'cave', 'name' => 'Mine']),
            $this->patchJson($this->url("/{$map->id}"), ['shown' => true]),
            $this->deleteJson($this->url("/{$map->id}")),
        ];

        Sanctum::actingAs($this->player);
        foreach ($try() as $response) {
            $response->assertForbidden();
        }

        Sanctum::actingAs(User::factory()->create());
        foreach ([...$try(), $this->getJson($this->url()), $this->getJson($this->url("/{$map->id}/image"))] as $response) {
            $response->assertNotFound();
        }
        $this->assertFalse($map->refresh()->shown);
    }

    public function test_a_map_of_another_table_is_not_found(): void
    {
        $map = $this->map();
        $other = GameTable::createWithMaster($this->master, $this->table->system, ['name' => 'Elsewhere']);

        $this->getJson("/api/tables/{$other->id}/maps/{$map->id}/image")->assertNotFound();
        $this->patchJson("/api/tables/{$other->id}/maps/{$map->id}", ['shown' => true])->assertNotFound();
        $this->deleteJson("/api/tables/{$other->id}/maps/{$map->id}")->assertNotFound();
    }

    public function test_a_table_keeps_at_most_twenty_maps(): void
    {
        $map = $this->map();
        foreach (range(2, TableMap::MOST_PER_TABLE) as $n) {
            $this->table->maps()->create([...$map->only('image', 'width', 'height', 'squares_across'), 'name' => "Map {$n}"]);
        }

        $this->upload()->assertUnprocessable()->assertJsonPath('errors.image.0', 'A table can have 20 maps. Delete one first.');
        $this->postJson($this->url('/ready-made'), ['ready_made' => 'cave', 'name' => 'Cave'])->assertUnprocessable()->assertJsonPath('message', 'A table can have 20 maps. Delete one first.');
        $this->assertCount(1, Storage::disk(TableMap::DISK)->allFiles());
    }

    public function test_deleting_a_map_or_the_table_deletes_the_images(): void
    {
        [$cave, $keep] = [$this->map('Goblin Cave'), $this->map('Sunken Keep')];
        $images = Storage::disk(TableMap::DISK);

        $this->deleteJson($this->url("/{$cave->id}"))->assertOk()->assertJsonCount(1, 'maps');
        $images->assertMissing($cave->image);
        $images->assertExists($keep->image);

        $this->deleteJson("/api/tables/{$this->table->id}")->assertNoContent();
        $this->assertSame([], $images->allFiles());
        $this->assertSame(0, TableMap::count());
    }

    public function test_open_pages_are_told_and_ask_cheaply(): void
    {
        config(['services.live' => ['url' => 'http://live.test', 'secret' => 'shared-test-secret']]);
        Http::fake(['live.test/*' => Http::response(status: 204)]);
        $told = fn () => Http::recorded()->map(fn (array $exchange) => $exchange[0])->map(fn (Request $request) => json_decode($request->body(), true))->all();

        $map = $this->map();
        Sanctum::actingAs($this->player);
        $before = $this->getJson($this->url())->json('revision');
        $this->getJson($this->url("?since={$before}"))->assertNoContent();

        // Preparing a map changes nothing for a player.
        Sanctum::actingAs($this->master);
        $this->patchJson($this->url("/{$map->id}"), ['name' => 'Deep Cave'])->assertOk();
        Sanctum::actingAs($this->player);
        $this->getJson($this->url("?since={$before}"))->assertNoContent();

        Sanctum::actingAs($this->master);
        $revision = $this->patchJson($this->url("/{$map->id}"), ['shown' => true])->assertOk()->json('revision');
        $this->getJson($this->url("?since={$revision}"))->assertNoContent();
        Sanctum::actingAs($this->player);
        $this->getJson($this->url("?since={$before}"))->assertOk()->assertJsonPath('maps.0.name', 'Deep Cave');

        Sanctum::actingAs($this->master);
        $this->patchJson($this->url("/{$map->id}"), ['squares_across' => 1])->assertUnprocessable();
        $this->deleteJson($this->url("/{$map->id}"))->assertOk();

        $this->assertSame(array_fill(0, 4, ['table' => $this->table->id, 'topic' => 'map']), $told());
    }
}
