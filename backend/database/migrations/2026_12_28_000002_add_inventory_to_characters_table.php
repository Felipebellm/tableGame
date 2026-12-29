<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * What the character carries: items, coins and the starting gear still to choose. Null until
     * something changes; until then it is the starting gear in `build`.
     */
    public function up(): void
    {
        Schema::table('characters', function (Blueprint $table) {
            $table->json('inventory')->nullable()->after('play');
        });
    }

    public function down(): void
    {
        Schema::table('characters', function (Blueprint $table) {
            $table->dropColumn('inventory');
        });
    }
};
