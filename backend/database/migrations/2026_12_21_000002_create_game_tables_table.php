<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A game table is a campaign. People belong to it through table_members, each with a role
     * that applies to that table only: roles are never global.
     */
    public function up(): void
    {
        Schema::create('game_tables', function (Blueprint $table) {
            $table->id();
            // A system in use can't be deleted out from under its tables.
            $table->foreignId('rule_system_id')->constrained()->restrictOnDelete();
            $table->string('name', 80);
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('table_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('game_table_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 16); // master | player
            $table->timestamps();

            $table->unique(['game_table_id', 'user_id']);
            $table->index('user_id');
        });

        // Exactly one game master per table. A partial index works on Postgres and SQLite alike.
        DB::statement("CREATE UNIQUE INDEX table_members_one_master ON table_members (game_table_id) WHERE role = 'master'");
    }

    public function down(): void
    {
        Schema::dropIfExists('table_members');
        Schema::dropIfExists('game_tables');
    }
};
