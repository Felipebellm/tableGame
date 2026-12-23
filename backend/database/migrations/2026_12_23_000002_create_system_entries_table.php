<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A rule system's content, kept as data so any system fits: classes, species, spells, items,
     * conditions, rules. Each entry splits in two:
     *
     * - system_entries: what is the same in every language (kind, place in the tree, mechanics
     *   such as levels, dice and ranges in `data`).
     * - system_entry_translations: the words, one row per language. Translations are written once,
     *   offline, and imported; nothing is translated while the app runs.
     */
    public function up(): void
    {
        Schema::create('system_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rule_system_id')->constrained()->cascadeOnDelete();
            // Nesting, e.g. a class feature under its class or a subclass under a class.
            $table->foreignId('parent_id')->nullable()->constrained('system_entries')->cascadeOnDelete();
            // Free-form so new systems need no code: "class", "spell", "condition", "rule", ...
            $table->string('kind', 40);
            // Stable id within the system, e.g. "spell.fireball". Imports and references use it.
            $table->string('key', 120);
            // Language-neutral mechanics. Never prose: words belong in the translations.
            $table->json('data')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['rule_system_id', 'key']);
            $table->index(['rule_system_id', 'kind']);
        });

        Schema::create('system_entry_translations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('system_entry_id')->constrained()->cascadeOnDelete();
            $table->string('locale', 10);
            $table->string('name');
            // One line for lists and search results.
            $table->text('summary')->nullable();
            // The full text, in Markdown.
            $table->text('body')->nullable();
            // Short translatable labels, e.g. {"casting_time": "1 action", "range": "150 feet"}.
            $table->json('fields')->nullable();
            // original (the source language), draft (translated, not reviewed) or reviewed.
            $table->string('status', 20);
            // For translations: hash of the original text they were made from. When the original
            // changes and this no longer matches, the translation is stale and needs a look.
            $table->string('source_hash', 40)->nullable();
            $table->timestamps();

            $table->unique(['system_entry_id', 'locale']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_entry_translations');
        Schema::dropIfExists('system_entries');
    }
};
