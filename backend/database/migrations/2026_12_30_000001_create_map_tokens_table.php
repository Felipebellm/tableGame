<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * What stands on a map: a character, or something the game master made up, with its own name and
     * colour. The position is its top left square, counted from the grid's first full square, so it
     * stays right whatever size the map is drawn at.
     */
    public function up(): void
    {
        Schema::create('map_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('table_map_id')->constrained()->cascadeOnDelete();
            $table->foreignId('character_id')->nullable()->constrained()->cascadeOnDelete();
            // Both null for a character: it has its own name, and its colour is the theme's.
            $table->string('name', 40)->nullable();
            $table->string('color', 20)->nullable();
            $table->string('size', 20);
            $table->smallInteger('x');
            $table->smallInteger('y');
            $table->boolean('hidden')->default(false);
            $table->timestamps();

            $table->unique(['table_map_id', 'character_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('map_tokens');
    }
};
