<?php

namespace App\Maps;

/**
 * The maps that come with the app, for any table. A game master adds a copy, so what a table does
 * with its map stays at that table. scripts/maps draws the images; the browser has their names and
 * previews (READY_MADE in frontend/src/lib/maps.js).
 */
class ReadyMadeMaps
{
    /** How many squares fit across each one. Their grids start at the top left corner. */
    public const SQUARES_ACROSS = ['tavern' => 24, 'forest-road' => 30, 'cave' => 30, 'crypt' => 28];

    public static function image(string $key): string
    {
        return resource_path("maps/{$key}.webp");
    }
}
