<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The language a system's content was written in. Its text in that language is the original;
     * every other language is a translation of it, and the original is what readers fall back to
     * when a translation is missing. The SRD is English; a homebrew system may be Portuguese.
     */
    public function up(): void
    {
        Schema::table('rule_systems', function (Blueprint $table) {
            $table->string('source_locale', 10)->default('en');
        });
    }

    public function down(): void
    {
        Schema::table('rule_systems', function (Blueprint $table) {
            $table->dropColumn('source_locale');
        });
    }
};
