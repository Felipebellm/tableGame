<?php

namespace Tests\Feature;

use App\Live\LiveTable;
use App\Models\Character;
use App\Models\GameTable;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

/** Telling the live service what changed, and who gets a ticket to listen. */
class LiveTableTest extends TestCase
{
    use RefreshDatabase;

    private const SECRET = 'shared-test-secret';

    private User $master;

    private User $player;

    private GameTable $table;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        Http::fake(['live.test/*' => Http::response(status: 204)]);

        Artisan::call('system:import', ['slug' => 'fantasia-5e']);
        $this->master = User::factory()->create();
        $this->player = User::factory()->create();
        $this->table = GameTable::createWithMaster($this->master, RuleSystem::where('slug', 'fantasia-5e')->firstOrFail(), ['name' => 'The Sunken Keep']);
        $this->table->addPlayer($this->player);
    }

    private function turnOn(): void
    {
        config(['services.live' => ['url' => 'http://live.test', 'secret' => self::SECRET]]);
    }

    private function character(): Character
    {
        Sanctum::actingAs($this->player);
        $id = $this->postJson($this->url(), [
            'name' => 'Morrigan', 'class' => 'class.fighter', 'species' => 'species.dwarf', 'background' => 'background.soldier',
            'ability_method' => 'standard', 'abilities' => ['str' => 15, 'dex' => 13, 'con' => 14, 'int' => 8, 'wis' => 12, 'cha' => 10],
            'background_bonus' => ['str' => 2, 'con' => 1], 'skills' => ['skill.perception', 'skill.survival'],
            'class_equipment' => 0, 'background_equipment' => 0,
        ])->assertCreated()->json('id');

        return Character::findOrFail($id);
    }

    /** What the service was told, in order, after checking each signature. */
    private function told(): array
    {
        return Http::recorded()->map(function (array $exchange) {
            /** @var Request $request */
            [$request] = $exchange;
            $this->assertSame('http://live.test/changes', $request->url());
            $this->assertSame([hash_hmac('sha256', 'change:'.$request->body(), self::SECRET)], $request->header('X-Signature'));

            return json_decode($request->body(), true);
        })->values()->all();
    }

    private function url(string $rest = ''): string
    {
        return "/api/tables/{$this->table->id}/characters{$rest}";
    }

    public function test_people_at_the_table_get_a_ticket_and_others_dont(): void
    {
        $this->turnOn();
        $this->freezeSecond();

        foreach ([$this->master, $this->player] as $someone) {
            Sanctum::actingAs($someone);
            $ticket = $this->getJson("/api/tables/{$this->table->id}/live")->assertOk()->assertJsonPath('expires_in', 900)->json('ticket');
            $claim = $this->table->id.'.'.(now()->getTimestamp() + 900);
            $this->assertSame($claim.'.'.hash_hmac('sha256', 'ticket:'.$claim, self::SECRET), $ticket);
        }

        Sanctum::actingAs(User::factory()->create());
        $this->getJson("/api/tables/{$this->table->id}/live")->assertNotFound();
    }

    /** The same numbers are in live/src/signature.rs: both sides must agree. */
    public function test_it_signs_the_way_the_service_does(): void
    {
        $this->travelTo(now()->setTimestamp(2_000_000_000));
        $table = (new GameTable)->forceFill(['id' => 5]);

        $ticket = (new LiveTable(['url' => 'http://live.test', 'secret' => self::SECRET]))->ticket($table);

        $this->assertSame('5.2000000900.63e7140d8147b1fbd1719c84a43388e33adb52833bea91ba3bef19ba346a35e3', $ticket);
    }

    public function test_every_change_to_a_character_is_told_once_with_its_new_revision(): void
    {
        $character = $this->character();
        $this->turnOn();
        $at = "/{$character->id}";
        $changed = fn (string $revision) => ['table' => $this->table->id, 'character' => $character->id, 'revision' => $revision];
        $expected = [];

        Sanctum::actingAs($this->player);
        $expected[] = $changed($this->postJson($this->url("{$at}/play"), ['action' => 'damage', 'amount' => 3])->assertOk()->json('revision'));
        $expected[] = $changed($this->postJson($this->url("{$at}/inventory"), ['action' => 'coins', 'coin' => 'gp', 'change' => 5])->assertOk()->json('revision'));
        $expected[] = $changed($this->patchJson($this->url($at), ['name' => 'Morrigan the Bold'])->assertOk()->json('revision'));
        Sanctum::actingAs($this->master);
        $expected[] = $changed($this->postJson($this->url("{$at}/grant"))->assertOk()->json('revision'));
        $expected[] = $changed($this->deleteJson($this->url("{$at}/grant"))->assertOk()->json('revision'));

        $this->assertSame($expected, $this->told());
        // Taking back a level leaves the character as it was before it was granted.
        $this->assertCount(4, array_unique(array_column($expected, 'revision')));
    }

    public function test_deleting_a_character_or_the_table_is_told(): void
    {
        $character = $this->character();
        $this->turnOn();

        Sanctum::actingAs($this->player);
        $this->deleteJson($this->url("/{$character->id}"))->assertNoContent();
        Sanctum::actingAs($this->master);
        $this->deleteJson("/api/tables/{$this->table->id}")->assertNoContent();

        $this->assertSame([['table' => $this->table->id, 'character' => $character->id], ['table' => $this->table->id]], $this->told());
    }

    public function test_what_was_refused_or_undone_or_only_read_is_not_told(): void
    {
        $character = $this->character();
        $this->turnOn();

        Sanctum::actingAs($this->player);
        $this->getJson($this->url())->assertOk();
        $this->getJson($this->url("/{$character->id}"))->assertOk();
        $this->postJson($this->url("/{$character->id}/play"), ['action' => 'no such thing'])->assertUnprocessable();
        $this->postJson($this->url("/{$character->id}/grant"))->assertForbidden();
        try {
            DB::transaction(function () use ($character) {
                $character->update(['name' => 'Never']);
                throw new RuntimeException('undone');
            });
        } catch (RuntimeException) {
        }
        $this->getJson($this->url())->assertOk();

        $this->assertSame([], $this->told());
    }

    public function test_changes_still_work_when_the_service_is_down_or_off(): void
    {
        $character = $this->character();
        Sanctum::actingAs($this->player);
        $full = $this->getJson($this->url("/{$character->id}"))->json('sheet.play.hit_points.max');
        $hurt = fn () => $this->postJson($this->url("/{$character->id}/play"), ['action' => 'damage', 'amount' => 1])->assertOk();

        // Off: no ticket, nothing sent.
        $this->getJson("/api/tables/{$this->table->id}/live")->assertNoContent();
        $hurt();
        $this->assertSame([], $this->told());

        // The same with no settings at all: a config cached before the live service existed.
        config(['services' => []]);
        $this->getJson("/api/tables/{$this->table->id}/live")->assertNoContent();
        $hurt();

        // On, but nobody answers.
        $this->turnOn();
        Http::swap(new HttpFactory);
        Http::fake(['live.test/*' => Http::failedConnection()]);
        $hurt();
        $this->assertCount(1, $this->told());
        $this->getJson($this->url("/{$character->id}"))->assertOk()->assertJsonPath('sheet.play.hit_points.current', $full - 3);
    }
}
