<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const SRD = 'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.';

    /**
     * Fantasia 5E's content and its Portuguese translation come from the 5e-bits data (MIT), which
     * asks for its copyright notice to travel with copies. Shown next to the SRD credit.
     */
    public function up(): void
    {
        DB::table('rule_systems')->where('slug', 'fantasia-5e')->update([
            'attribution' => self::SRD.' Data and Portuguese translation adapted from the 5e-bits 5e-database (https://github.com/5e-bits/5e-srd-api), Copyright (c) 2018-2020 Adrian Padua, Christopher Ward, MIT License.',
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('rule_systems')->where('slug', 'fantasia-5e')->update(['attribution' => self::SRD]);
    }
};
