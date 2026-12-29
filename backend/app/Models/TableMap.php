<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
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
}
