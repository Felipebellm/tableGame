<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * What changes during play: hit points lost, spell slots and features used, conditions. Null
     * until something happens. It holds what is spent, not what is left, so a new level's hit
     * points and slots come on top by themselves.
     */
    public function up(): void
    {
        Schema::table('characters', function (Blueprint $table) {
            $table->json('play')->nullable()->after('build');
        });
    }

    public function down(): void
    {
        Schema::table('characters', function (Blueprint $table) {
            $table->dropColumn('play');
        });
    }
};
