<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The maps a game master prepares for a table. `image` is a path on the private disk. The grid
     * is measured in squares, not pixels, so it stays right whatever size the image is drawn at.
     */
    public function up(): void
    {
        Schema::create('table_maps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('game_table_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->string('image');
            $table->unsignedSmallInteger('width');
            $table->unsignedSmallInteger('height');
            $table->decimal('squares_across', 5, 2);
            // Where the first full square starts, as a part of a square.
            $table->decimal('offset_x', 3, 2)->default(0);
            $table->decimal('offset_y', 3, 2)->default(0);
            $table->boolean('grid_visible')->default(true);
            // The one players see. At most one per table.
            $table->boolean('shown')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('table_maps');
    }
};
