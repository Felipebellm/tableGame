<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Rule systems are shared: many tables can point at the same system. Predefined systems ship
     * with the app and are read-only; customising one means duplicating it (Phase 2).
     */
    public function up(): void
    {
        Schema::create('rule_systems', function (Blueprint $table) {
            $table->id();
            // Stable key for predefined systems (e.g. "fantasia-5e"); null for custom ones.
            $table->string('slug')->nullable()->unique();
            $table->string('name');
            $table->text('description')->nullable();
            $table->boolean('is_predefined')->default(false);
            // Where predefined content came from, e.g. "srd-5.2.1".
            $table->string('source')->nullable();
            // Licence credit shown wherever the system is presented (CC-BY needs it).
            $table->text('attribution')->nullable();
            // The administrator of a custom system. Null for predefined systems.
            $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // Inserted here rather than in a seeder: production deploys run migrations, not seeders,
        // and every table needs a system to point at. Its rules data is imported in Phase 2.
        DB::table('rule_systems')->insert([
            'slug' => 'fantasia-5e',
            'name' => 'Fantasia 5E (SRD 5.2.1)',
            'description' => 'Fantasy rules compatible with the fifth edition, built from the System Reference Document 5.2.1.',
            'is_predefined' => true,
            'source' => 'srd-5.2.1',
            'attribution' => 'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('rule_systems');
    }
};
