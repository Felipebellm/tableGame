<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

/**
 * Answer in the language the interface asks for. The frontend sends Accept-Language with the
 * language the person picked (en or pt-BR). Portuguese of any region gets Brazilian Portuguese;
 * every other language, or none, gets English. Same rule as the frontend's detection.
 */
class SetLocaleFromHeader
{
    public const SUPPORTED = ['en', 'pt_BR'];

    public function handle(Request $request, Closure $next): Response
    {
        App::setLocale(self::localeFor($request));

        return $next($request);
    }

    public static function localeFor(Request $request): string
    {
        // getLanguages() orders by quality and writes "pt-BR" as "pt_BR".
        $preferred = strtolower($request->getLanguages()[0] ?? '');

        return str_starts_with($preferred, 'pt') ? 'pt_BR' : 'en';
    }
}
