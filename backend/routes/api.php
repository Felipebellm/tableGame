<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CharacterController;
use App\Http\Controllers\Api\GameTableController;
use App\Http\Controllers\Api\InvitationController;
use App\Http\Controllers\Api\LiveTicketController;
use App\Http\Controllers\Api\MapTokenController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\RuleSystemController;
use App\Http\Controllers\Api\SystemEntryController;
use App\Http\Controllers\Api\TableInvitationController;
use App\Http\Controllers\Api\TableMapController;
use App\Http\Controllers\Api\TableMemberController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login']);

// Public token endpoints. Throttled because the token is the only thing standing between a
// visitor and an account.
Route::middleware('throttle:20,1')->group(function () {
    Route::get('/invitations/{token}', [InvitationController::class, 'show']);
    Route::post('/invitations/{token}/accept', [InvitationController::class, 'accept']);
    Route::post('/reset-password', [PasswordResetController::class, 'reset']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'user']);

    Route::post('/invitations', [InvitationController::class, 'store']);
    Route::post('/invitations/{token}/join', [InvitationController::class, 'join'])->middleware('throttle:20,1');

    Route::get('/systems', [RuleSystemController::class, 'index']);

    Route::apiResource('tables', GameTableController::class)->parameters(['tables' => 'table']);
    Route::delete('/tables/{table}/members/{user}', [TableMemberController::class, 'destroy']);
    // The stream itself, /api/live, is the live service's: nginx sends it there, not to Laravel.
    Route::get('/tables/{table}/live', LiveTicketController::class);

    Route::scopeBindings()->group(function () {
        // A system's content, in the reader's language. {entry} is the entry's key, e.g. spell.fireball.
        Route::get('/systems/{system}/entries', [SystemEntryController::class, 'index']);
        Route::get('/systems/{system}/entries/{entry:key}', [SystemEntryController::class, 'show']);

        Route::get('/tables/{table}/characters', [CharacterController::class, 'index']);
        Route::post('/tables/{table}/characters', [CharacterController::class, 'store']);
        Route::post('/tables/{table}/characters/rolls', [CharacterController::class, 'roll'])->middleware('throttle:30,1');
        Route::get('/tables/{table}/characters/{character}', [CharacterController::class, 'show']);
        Route::patch('/tables/{table}/characters/{character}', [CharacterController::class, 'update']);
        Route::delete('/tables/{table}/characters/{character}', [CharacterController::class, 'destroy']);
        Route::post('/tables/{table}/characters/{character}/grant', [CharacterController::class, 'grant']);
        Route::delete('/tables/{table}/characters/{character}/grant', [CharacterController::class, 'takeBack']);
        Route::get('/tables/{table}/characters/{character}/level-up', [CharacterController::class, 'levelUpOptions']);
        Route::post('/tables/{table}/characters/{character}/level-up', [CharacterController::class, 'levelUp'])->middleware('throttle:30,1');
        Route::get('/tables/{table}/characters/{character}/spells', [CharacterController::class, 'spellOptions']);
        Route::put('/tables/{table}/characters/{character}/spells', [CharacterController::class, 'chooseSpells']);
        Route::get('/tables/{table}/characters/{character}/choices', [CharacterController::class, 'choiceOptions']);
        Route::put('/tables/{table}/characters/{character}/choices', [CharacterController::class, 'makeChoices']);
        Route::post('/tables/{table}/characters/{character}/play', [CharacterController::class, 'play']);
        Route::post('/tables/{table}/characters/{character}/inventory', [CharacterController::class, 'inventory']);
        Route::post('/tables/{table}/characters/{character}/spellbook', [CharacterController::class, 'addFoundSpell']);
        Route::delete('/tables/{table}/characters/{character}/spellbook/{spell}', [CharacterController::class, 'removeFoundSpell']);

        Route::get('/tables/{table}/maps', [TableMapController::class, 'index']);
        Route::post('/tables/{table}/maps', [TableMapController::class, 'store'])->middleware('throttle:30,1');
        Route::post('/tables/{table}/maps/ready-made', [TableMapController::class, 'storeReadyMade'])->middleware('throttle:30,1');
        Route::patch('/tables/{table}/maps/{map}', [TableMapController::class, 'update']);
        Route::delete('/tables/{table}/maps/{map}', [TableMapController::class, 'destroy']);
        // No file extension: the web server in front would look for a file by that name.
        Route::get('/tables/{table}/maps/{map}/image', [TableMapController::class, 'image']);

        Route::post('/tables/{table}/maps/{map}/tokens', [MapTokenController::class, 'store']);
        Route::patch('/tables/{table}/maps/{map}/tokens/{token}', [MapTokenController::class, 'update']);
        Route::delete('/tables/{table}/maps/{map}/tokens/{token}', [MapTokenController::class, 'destroy']);

        Route::get('/tables/{table}/invitations', [TableInvitationController::class, 'index']);
        Route::post('/tables/{table}/invitations', [TableInvitationController::class, 'store']);
        Route::delete('/tables/{table}/invitations/{invitation}', [TableInvitationController::class, 'destroy']);
    });
});
