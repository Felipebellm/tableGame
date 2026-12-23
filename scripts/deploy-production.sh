#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/var/www/tablegame"
cd "$APP_DIR"

# Preflight: both env files need to exist and agree on the DB password.
# Without this the error shows up later, disguised as "Postgres won't
# initialize" or "password authentication failed", with the container
# stuck in a restart loop taking the app down with it.
echo "==> [1/7] Checking environment files..."
if [ ! -f backend/.env ]; then
  echo "ERROR: backend/.env does not exist. It doesn't come from git — create it on the server." >&2
  exit 1
fi
if [ ! -f .env ]; then
  echo "ERROR: missing the ROOT .env (Compose environment, separate from backend/.env)." >&2
  echo "       cp .env.example .env  and fill in DB_PASSWORD with the same value as backend/.env" >&2
  exit 1
fi

ROOT_DB_PASSWORD="$(grep -E '^DB_PASSWORD=' .env | head -1 | cut -d= -f2-)"
BACKEND_DB_PASSWORD="$(grep -E '^DB_PASSWORD=' backend/.env | head -1 | cut -d= -f2-)"

if [ -z "$ROOT_DB_PASSWORD" ]; then
  echo "ERROR: DB_PASSWORD is empty in the root .env. Postgres refuses to initialize with an empty password." >&2
  exit 1
fi
if [ "$ROOT_DB_PASSWORD" != "$BACKEND_DB_PASSWORD" ]; then
  echo "ERROR: DB_PASSWORD differs between .env (root) and backend/.env." >&2
  echo "       Postgres would create the user with one password while Laravel connects with another." >&2
  exit 1
fi

# An empty APP_KEY doesn't take the whole app down - Sanctum token auth
# keeps working because the token is just hashed. That's exactly why it
# goes unnoticed. But anything using Laravel's encrypter (Crypt::, signed
# cookies, sessions, password-reset tokens) fails at runtime. Deploy never
# generates this key on purpose: regenerating it would invalidate anything
# already encrypted. Generate it once, by hand.
APP_KEY="$(grep -E '^APP_KEY=' backend/.env | head -1 | cut -d= -f2-)"
if [ -z "$APP_KEY" ]; then
  echo "ERROR: APP_KEY is empty in backend/.env." >&2
  echo "       Generate it ONCE (not on every deploy - that would invalidate encrypted data):" >&2
  echo "         docker exec tablegame_app php artisan key:generate" >&2
  echo "         docker exec tablegame_app php artisan config:cache" >&2
  exit 1
fi

echo "    OK - .env (root) and backend/.env agree, APP_KEY present."

echo "==> [2/7] Syncing to latest main (discarding any local drift)..."
git fetch origin main
git reset --hard origin/main

echo "==> [3/7] Building frontend..."
cd frontend
npm ci --prefer-offline
# Same-origin in production: nginx serves this build at / and proxies
# /api/ to the backend on the same domain, so the frontend never needs an
# absolute API URL. Overridden here (not read from frontend/.env) so the
# build is correct regardless of what that file does or doesn't contain.
VITE_API_URL=/api npm run build
cd ..

echo "==> [4/7] Rebuilding and restarting backend containers..."
docker compose -f docker-compose.prod.yml up -d --build --remove-orphans

echo "==> [5/7] Waiting for the app container to accept commands..."
# `php -r` runs without vendor/, so it works even before dependencies
# exist (see next step).
for i in $(seq 1 15); do
  if docker exec tablegame_app php -r "echo 'ok';" 2>/dev/null | grep -q ok; then
    break
  fi
  echo "    Waiting... ($i/15)"
  sleep 2
done

# The prod compose bind-mounts ./backend over /var/www/html, which HIDES
# the vendor/ the Dockerfile installed into the image - the host directory
# shadows the image's. Without this, Laravel never boots: `artisan
# migrate` and every HTTP request die on the same autoload fatal error.
#
# Installing inside the container (not on the host) is deliberate: it
# uses the image's PHP 8.5 and extensions, producing an autoload
# compatible with what actually runs in production.
echo "==> [6/7] Installing PHP dependencies (bind mount hides the image's vendor/)..."
docker exec tablegame_app composer install --no-dev --optimize-autoloader --no-interaction

echo "==> [7/7] Running migrations..."
# No db:seed here on purpose - the local dev seeder creates a
# well-known test@example.com/password account, which must never exist in
# production.
docker exec tablegame_app php artisan migrate --force --no-interaction
# Predefined rule system content (backend/database/content). Checks every file before writing and
# writes nothing on a problem, which fails the deploy here; unchanged files change nothing.
docker exec tablegame_app php artisan system:import fantasia-5e --no-interaction
docker exec tablegame_app php artisan config:cache
docker exec tablegame_app php artisan route:cache

echo ""
echo "==> Deploy complete."
