<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Live\LiveTable;
use App\Models\GameTable;
use Illuminate\Support\Facades\Gate;

class LiveTicketController extends Controller
{
    /** A short-lived ticket to hear about changes at the table. Empty when the live service is off. */
    public function __invoke(GameTable $table, LiveTable $live)
    {
        Gate::authorize('view', $table);

        return $live->isOn()
            ? response()->json(['ticket' => $live->ticket($table), 'expires_in' => LiveTable::TICKET_SECONDS])
            : response()->noContent();
    }
}
