<?php

namespace App\Content;

use RuntimeException;

/** The content files have problems; nothing was imported. */
class ContentImportException extends RuntimeException
{
    /** @param  list<string>  $problems */
    public function __construct(public readonly array $problems)
    {
        parent::__construct(count($problems).' problem(s) in the content files.');
    }
}
