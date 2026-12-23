<?php

namespace Tests\Feature;

use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    /**
     * The API has no login page to send guests to, so a guest gets a 401
     * whatever the request asks for, not a crash while looking for one.
     */
    public function test_a_guest_gets_401_without_asking_for_json(): void
    {
        $this->get('/api/user')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Unauthenticated.');
    }

    public function test_a_guest_gets_401_when_asking_for_json(): void
    {
        $this->getJson('/api/user')->assertUnauthorized();
    }
}
