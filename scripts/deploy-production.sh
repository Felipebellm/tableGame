#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/var/www/tablegame"
cd "$APP_DIR"

# Preflight: both env files need to exist and agree on the DB password.
# Without this the error shows up later, disguised as "Postgres won't
# initialize" or "password authentication failed", with the container
# stuck in a restart loop taking the app down with it.
echo "==> [1/8] Checking environment files..."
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

# The live service and Laravel share a secret, in the same two files. Unlike APP_KEY nothing is
# stored with it, so a new one can be made here at any time: open pages just connect again. Made
# when it is missing, different in the two files, or the one from .env.example.
live_secret() { grep -E '^LIVE_SECRET=' "$1" | tail -1 | cut -d= -f2- || true; }
LIVE_SECRET_NOW="$(live_secret .env)"
if [ "${#LIVE_SECRET_NOW}" -lt 32 ] || [ "$LIVE_SECRET_NOW" != "$(live_secret backend/.env)" ]; then
  LIVE_SECRET_NOW="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
  for file in .env backend/.env; do
    if grep -qE '^LIVE_SECRET=' "$file"; then
      sed -i "s/^LIVE_SECRET=.*/LIVE_SECRET=${LIVE_SECRET_NOW}/" "$file"
    else
      # A file may end without a line break.
      [ -z "$(tail -c1 "$file")" ] || echo >> "$file"
      echo "LIVE_SECRET=${LIVE_SECRET_NOW}" >> "$file"
    fi
  done
  echo "    Made a new LIVE_SECRET in .env (root) and backend/.env."
fi

echo "==> [2/8] Syncing to latest main (discarding any local drift)..."
git fetch origin main
git reset --hard origin/main

echo "==> [3/8] Building frontend..."
cd frontend
npm ci --prefer-offline
# Same-origin in production: nginx serves this build at / and proxies
# /api/ to the backend on the same domain, so the frontend never needs an
# absolute API URL. Overridden here (not read from frontend/.env) so the
# build is correct regardless of what that file does or doesn't contain.
VITE_API_URL=/api npm run build
cd ..

echo "==> [4/8] Rebuilding and restarting backend containers..."
docker compose -f docker-compose.prod.yml up -d --build --remove-orphans app nginx postgres
# nginx reads its config, and looks up the app container's address, only when it starts. The config
# comes from git and a new container can get another address, so it starts again on every deploy.
docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate nginx

echo "==> [5/8] Waiting for the app container to accept commands..."
# `php -r` runs without vendor/, so it works even before dependencies
# exist (see next step).
for i in $(seq 1 15); do
  if docker exec tablegame_app php -r "echo 'ok';" 2>/dev/null | grep -q ok; then
    break
  fi
  echo "    Waiting... ($i/15)"
  sleep 2
done

# git and this script run as root, but PHP answers requests as www-data, which couldn't write its error
# log. The log file is made here, before any artisan command: those run as root too, and a log file
# they create would shut www-data out again.
docker exec tablegame_app sh -c 'touch storage/logs/laravel.log && chown -R www-data:www-data storage'

# The prod compose bind-mounts ./backend over /var/www/html, which HIDES
# the vendor/ the Dockerfile installed into the image - the host directory
# shadows the image's. Without this, Laravel never boots: `artisan
# migrate` and every HTTP request die on the same autoload fatal error.
#
# Installing inside the container (not on the host) is deliberate: it
# uses the image's PHP 8.5 and extensions, producing an autoload
# compatible with what actually runs in production.
echo "==> [6/8] Installing PHP dependencies (bind mount hides the image's vendor/)..."
docker exec tablegame_app composer install --no-dev --optimize-autoloader --no-interaction

echo "==> [7/8] Running migrations..."
# No db:seed here on purpose - the local dev seeder creates a
# well-known test@example.com/password account, which must never exist in
# production.
docker exec tablegame_app php artisan migrate --force --no-interaction
# Predefined rule system content (backend/database/content). Checks every file before writing and
# writes nothing on a problem, which fails the deploy here; unchanged files change nothing.
docker exec tablegame_app php artisan system:import fantasia-5e --no-interaction
docker exec tablegame_app php artisan config:cache
docker exec tablegame_app php artisan route:cache

echo "==> [8/8] Building and starting the live service..."
# Last, and not fatal, because the game works without it: pages then ask every few seconds instead.
# The workflow's last check fails when it isn't running, so it isn't missed. Compiling it takes a
# few minutes, but only when something in live/ changed.
if ! docker compose -f docker-compose.prod.yml up -d --build --no-deps live; then
  echo "WARNING: the live service is not running. Everything else is deployed." >&2
fi

echo ""
echo "==> Deploy complete."
