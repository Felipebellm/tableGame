<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    /**
     * Refuse to run on a real database: RefreshDatabase drops every table. The tests must use the
     * in-memory SQLite database from phpunit.xml (see the comment there on why it is forced).
     */
    public function createApplication()
    {
        $app = parent::createApplication();

        $default = $app['config']->get('database.default');
        $database = $app['config']->get("database.connections.{$default}.database");

        if ($default !== 'sqlite' || $database !== ':memory:') {
            throw new RuntimeException("Tests would run on the {$default} database \"{$database}\" and wipe it. Expected in-memory SQLite: check phpunit.xml.");
        }

        return $app;
    }
}
