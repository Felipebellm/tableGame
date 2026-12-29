<?php

namespace App\Providers;

use App\Live\LiveTable;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(LiveTable::class, fn ($app) => new LiveTable($app['config']->get('services.live', [])));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Resources return the bare object, like every other endpoint of this API.
        JsonResource::withoutWrapping();
    }
}
