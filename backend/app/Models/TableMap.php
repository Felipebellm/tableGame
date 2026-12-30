<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

/**
 * A map the game master prepared for a table: an image and the square grid laid over it. Players
 * only ever get the one being shown. Images are private files, sent by TableMapController::image.
 */
class TableMap extends Model
{
    public const DISK = 'local';

    public const MOST_PER_TABLE = 20;

    protected $fillable = ['name', 'image', 'width', 'height', 'squares_across', 'offset_x', 'offset_y', 'grid_visible', 'shown'];

    protected $attributes = ['offset_x' => 0, 'offset_y' => 0, 'grid_visible' => true, 'shown' => false];

    protected function casts(): array
    {
        return [
            'width' => 'integer',
            'height' => 'integer',
            'squares_across' => 'float',
            'offset_x' => 'float',
            'offset_y' => 'float',
            'grid_visible' => 'boolean',
            'shown' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::deleted(fn (self $map) => Storage::disk(self::DISK)->delete($map->image));
    }

    /** Where a table's images are kept. */
    public static function folder(GameTable $table): string
    {
        return "maps/{$table->id}";
    }

    public function table(): BelongsTo
    {
        return $this->belongsTo(GameTable::class, 'game_table_id');
    }

    public function tokens(): HasMany
    {
        return $this->hasMany(MapToken::class);
    }

    /**
     * The position nearest to $x, $y where something $size squares wide is on the map. The squares
     * cut off by the map's edge count when their middle is still on it.
     *
     * @return array{int, int}
     */
    public function within(int $x, int $y, int $size): array
    {
        $fit = function (int $at, float $squares, float $offset) use ($size): int {
            $first = $offset > 0.5 ? -1 : 0;
            $last = (int) ceil($squares - $offset - 0.5) - 1;

            return max($first, min($at, $last - $size + 1));
        };

        return [
            $fit($x, $this->squares_across, $this->offset_x),
            $fit($y, $this->squares_across * $this->height / $this->width, $this->offset_y),
        ];
    }

    /**
     * The position nearest to $x, $y where nothing in $tokens stands. On a map that full, $x, $y.
     *
     * @param  iterable<MapToken>  $tokens
     * @return array{int, int}
     */
    public function freeSquare(int $x, int $y, int $size, iterable $tokens): array
    {
        $around = range(-12, 12);
        $places = collect($around)->crossJoin($around)
            ->sortBy(fn (array $step) => $step[0] ** 2 + $step[1] ** 2)
            ->map(fn (array $step) => $this->within($x + $step[0], $y + $step[1], $size));

        $free = $places->first(function (array $place) use ($size, $tokens) {
            foreach ($tokens as $token) {
                if ($place[0] < $token->x + $token->squares() && $token->x < $place[0] + $size
                    && $place[1] < $token->y + $token->squares() && $token->y < $place[1] + $size) {
                    return false;
                }
            }

            return true;
        });

        return $free ?? $this->within($x, $y, $size);
    }
}
