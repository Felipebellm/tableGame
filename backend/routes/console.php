<?php

use App\Models\Invitation;
use App\Models\User;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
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
