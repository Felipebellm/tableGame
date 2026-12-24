<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A player's character at one table. `build` holds the choices made by the rules (class,
     * species, background, ability scores, skills, starting gear) as entry keys and numbers; the
     * sheet is worked out from it and the rule system's content, never stored.
     */
    public function up(): void
    {
        Schema::create('characters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('game_table_id')->constrained()->cascadeOnDelete();
            // Leaving or being removed from a table doesn't delete the character; deleting the
            // account does.
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->unsignedTinyInteger('level')->default(1);
            $table->json('build');
            $table->timestamps();

            $table->index(['game_table_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('characters');
    }
};
