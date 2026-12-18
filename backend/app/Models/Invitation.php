<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Invitation extends Model
{
    public const VALID_FOR_DAYS = 7;

    protected $fillable = ['email', 'token_hash', 'invited_by', 'expires_at'];

    protected $hidden = ['token_hash'];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'accepted_at' => 'datetime',
        ];
    }

    /**
     * Create a fresh invitation for $email, replacing any pending one.
     *
     * @return array{0: Invitation, 1: string} The invitation and its plain token.
     */
    public static function issue(string $email, ?User $inviter = null): array
    {
        $email = Str::lower(trim($email));

        static::query()->where('email', $email)->whereNull('accepted_at')->delete();

        $token = Str::random(48);

        $invitation = static::create([
            'email' => $email,
            'token_hash' => static::hashToken($token),
            'invited_by' => $inviter?->id,
            'expires_at' => now()->addDays(static::VALID_FOR_DAYS),
        ]);

        return [$invitation, $token];
    }

    public static function findPendingByToken(string $token): ?Invitation
    {
        return static::query()
            ->pending()
            ->where('token_hash', static::hashToken($token))
            ->first();
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    public static function urlFor(string $token): string
    {
        return rtrim(config('app.frontend_url'), '/').'/invite/'.$token;
    }

    public function scopePending(Builder $query): void
    {
        $query->whereNull('accepted_at')->where('expires_at', '>', now());
    }

    public function inviter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_by');
    }
}
