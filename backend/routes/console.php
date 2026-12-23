<?php

use App\Content\ContentImportException;
use App\Content\SystemContentImporter;
use App\Content\TranslationProgress;
use App\Models\Invitation;
use App\Models\RuleSystem;
use App\Models\User;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('invite:create {email}', function (string $email) {
    $validator = Validator::make(['email' => $email], [
        'email' => ['required', 'email', 'max:255'],
    ]);

    if ($validator->fails()) {
        $this->error($validator->errors()->first('email'));

        return 1;
    }

    if (User::where('email', strtolower(trim($email)))->exists()) {
        $this->error("{$email} already has an account.");

        return 1;
    }

    [$invitation, $token] = Invitation::issue($email);

    $this->info("Invitation for {$invitation->email} (expires {$invitation->expires_at->toDayDateTimeString()}):");
    $this->line(Invitation::urlFor($token));

    return 0;
})->purpose('Create a one-time invitation link (use this to create the first account)');

Artisan::command('password:reset-link {email}', function (string $email) {
    $user = User::where('email', strtolower(trim($email)))->first();

    if (! $user) {
        $this->error("No account uses {$email}.");

        return 1;
    }

    // Replaces any earlier link for this account.
    $token = Password::broker()->createToken($user);
    $url = rtrim(config('app.frontend_url'), '/').'/reset-password/'.$token.'?email='.rawurlencode($user->email);
    $hours = intdiv(config('auth.passwords.users.expire'), 60);

    $this->info("Password reset link for {$user->email} (one use, valid for {$hours} hours):");
    $this->line($url);

    return 0;
})->purpose('Create a one-time password reset link to send to someone by hand');

Artisan::command('system:import {slug} {--path= : Content folder; defaults to database/content/<slug>}', function (string $slug, SystemContentImporter $importer) {
    $system = RuleSystem::where('slug', $slug)->where('is_predefined', true)->first();

    if (! $system) {
        $this->error("No predefined rule system has the slug {$slug}.");

        return 1;
    }

    $path = rtrim($this->option('path') ?: database_path("content/{$slug}"), '/\\');

    try {
        $report = $importer->import($system, $path);
    } catch (ContentImportException $exception) {
        $this->error('Nothing was imported. Fix these first:');
        foreach ($exception->problems as $problem) {
            $this->line('  - '.$problem);
        }

        return 1;
    }

    $entries = $report['entries'];
    $this->info("Imported {$system->name}.");
    $this->line("Entries: {$entries['created']} new, {$entries['updated']} changed, {$entries['unchanged']} unchanged.");
    foreach ($report['texts'] as $locale => $texts) {
        $this->line("Text {$locale}: {$texts['written']} written, {$texts['unchanged']} unchanged.");
    }
    if ($entries['not_in_files'] > 0) {
        $this->warn("{$entries['not_in_files']} entries are in the database but not in the files. They were kept.");
    }

    return 0;
})->purpose('Import a predefined rule system\'s content and translations from its JSON files');

Artisan::command('system:translations {slug}', function (string $slug) {
    $system = RuleSystem::where('slug', $slug)->first();

    if (! $system) {
        $this->error("No rule system has the slug {$slug}.");

        return 1;
    }

    $rows = TranslationProgress::of($system);

    if (! $rows) {
        $this->line('This system has no content yet.');

        return 0;
    }

    $this->table(
        ['Kind', 'Language', 'Entries', 'Reviewed', 'Draft', 'Stale', 'Missing'],
        array_map(fn (array $row) => array_values($row), $rows),
    );

    return 0;
})->purpose('Show how much of a rule system is translated, kind by kind');
