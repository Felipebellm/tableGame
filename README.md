# Table Game

A virtual tabletop (VTT) web application. This is the initial bootstrap: local
environment, authenticat ion scaffolding, and a placeholder login/home UI. Game
features (characters, tables, maps, real-time play) come in later steps.

## Stack

- **Backend:** Laravel 13 (PHP 8.5), token-based auth via Laravel Sanctum
- **Database:** PostgreSQL 16
- **Frontend:** React + Vite, React Router, Tailwind CSS
- **Orchestration:** Docker Compose

## Project layout

```
/backend    Laravel API (PHP 8.5, Sanctum token auth)
/frontend   React + Vite SPA
/docker     Shared infra config (nginx)
```

## Getting started

### 1. Environment files

```sh
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

The root `.env` only sets `NGINX_PORT` (default `8000`). If port 8000 is
already used by another project on your machine, set `NGINX_PORT` to a free
port there and update `VITE_API_URL` in `frontend/.env` to match.

Generate an application key for the backend (any of these work):

```sh
docker compose run --rm app php artisan key:generate
```

### 2. Boot the stack

```sh
docker compose up -d
```

This starts:

| Service    | URL                          | Description                     |
|------------|-------------------------------|----------------------------------|
| `nginx`    | http://localhost:8000         | Laravel API, reverse-proxied     |
| `vite`     | http://localhost:5173         | React dev server (hot reload)    |
| `postgres` | localhost:5432                | PostgreSQL 16                    |
| `app`      | (internal, port 9000)         | PHP-FPM running Laravel          |

### 3. Install PHP dependencies & migrate

```sh
docker compose exec app composer install
docker compose exec app php artisan migrate --seed
```

The seeder creates a test user for local development:

```
email:    test@example.com
password: password
```

### 4. Install frontend dependencies

The `vite` container already runs `npm install` at build time, but if you add
packages after the image was built (or want to run npm from the host):

```sh
cd frontend
npm install
npm run dev
```

### 5. Use the app

Open http://localhost:5173, log in with the seeded test user, and you should
land on the home shell showing "Welcome, Test User".

## Accounts are invitation-only

There is no public sign-up. Any logged-in user can invite someone from the
home screen: enter their email, copy the one-time link (valid 7 days), and
send it to them. Opening the link lets them pick a name and password.

To create the **first** account (e.g. on a fresh production database), run
on the server:

```sh
docker exec tablegame_app php artisan invite:create you@example.com
```

It prints the invite link. Links point at `FRONTEND_URL`, which falls back
to `APP_URL`, so in production make sure `APP_URL` in `backend/.env` is the
public domain.

## Notes

- Frontend auth token storage is currently `localStorage` — a deliberate
  placeholder. See `frontend/src/lib/api.js` for details; this will be
  revisited before shipping.
- Visual style: dark glass with a grunge accent and a synthwave d20 logo, in five colour themes
  (picked from the Theme button, saved per browser). Tokens live in
  `frontend/src/index.css`; [DESIGN.md](./DESIGN.md) documents them.

## Deployment

Production deploys run from `main` via GitHub Actions
(`.github/workflows/deploy-production.yml`), which SSHes into the VPS and
runs [`scripts/deploy-production.sh`](scripts/deploy-production.sh). The
backend (Laravel + Postgres) runs in Docker on the VPS
(`docker-compose.prod.yml`); the frontend is built with `npm run build` and
served directly by the host nginx (`nginx-production.conf`) from the same
domain, with `/api/` proxied to the backend container — see that file for
the full layout.

One-time VPS setup and the required GitHub Secrets
(`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_PORT`) are not covered here —
see the project's deploy runbook / ask before re-deriving them, since this
VPS already hosts several other projects with an established pattern.
