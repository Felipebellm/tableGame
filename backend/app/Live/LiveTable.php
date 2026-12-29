<?php

namespace App\Live;

use App\Models\Character;
use App\Models\GameTable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Laravel's side of the live service (the `live` folder, in Rust), which tells open pages the
 * moment something at their table changes. It gets no game data, only which character changed: the
 * pages then ask here for it, as always. Without LIVE_SECRET it is off, and when the service
 * doesn't answer nothing breaks: open pages also ask every few seconds.
 */
class LiveTable
{
    /** How long a page may listen before it has to ask again, and so prove it still sits at the table. */
    public const TICKET_SECONDS = 900;

    /**
     * Empty means off. It is during a deploy, while the new code still runs with the old cached config.
     *
     * @param  array{url?: string, secret?: ?string}  $config
     */
    public function __construct(private array $config) {}

    public function isOn(): bool
    {
        return filled($this->config['secret'] ?? null);
    }

    /** What lets a page listen to $table. Only for someone allowed to see it. */
    public function ticket(GameTable $table): string
    {
        $claim = $table->id.'.'.(now()->getTimestamp() + self::TICKET_SECONDS);

        return $claim.'.'.$this->sign('ticket', $claim);
    }

    public function characterChanged(Character $character): void
    {
        $this->report($character->game_table_id, ['character' => $character->id, 'revision' => $character->revision()]);
    }

    public function characterGone(Character $character): void
    {
        $this->report($character->game_table_id, ['character' => $character->id]);
    }

    /** Only pages showing the table's map need to ask. */
    public function mapsChanged(GameTable $table): void
    {
        $this->report($table->id, ['topic' => 'map']);
    }

    public function tableGone(GameTable $table): void
    {
        $this->report($table->id);
    }

    /** Sent once the answer is on its way, so whoever made the change never waits for this. */
    private function report(int $table, array $news = []): void
    {
        if (! $this->isOn()) {
            return;
        }

        $body = json_encode(['table' => $table, ...$news]);

        // Named, so a character saved twice in one request is reported once, as it ended up.
        defer(fn () => $this->send($body), 'live.'.$table.'.'.($news['character'] ?? $news['topic'] ?? 'all'), always: true);
    }

    private function send(string $body): void
    {
        try {
            Http::connectTimeout(0.5)->timeout(1)
                ->withHeaders(['X-Signature' => $this->sign('change', $body)])
                ->withBody($body, 'application/json')
                ->post($this->config['url'].'/changes')
                ->throw();
        } catch (Throwable $error) {
            Log::warning('The live service did not take a change; open pages see it at their next check.', ['error' => $error->getMessage()]);
        }
    }

    private function sign(string $purpose, string $content): string
    {
        return hash_hmac('sha256', $purpose.':'.$content, $this->config['secret']);
    }
}
