# Table Game

A virtual tabletop (VTT) web application. Phase 1 is in: invitation-only
accounts, password reset links, and tables with a game master and players.
Rule systems, character sheets and live updates followed; maps come in a
later phase.

## Stack

- **Backend:** Laravel 13 (PHP 8.5), token-based auth via Laravel Sanctum
- **Database:** PostgreSQL 16
- **Live updates:** a small Rust service (axum), Server-Sent Events
- **Frontend:** React + Vite, React Router, Tailwind CSS
- **Orchestration:** Docker Compose

## Project layout

```
/backend    Laravel API (PHP 8.5, Sanctum token auth)
/frontend   React + Vite SPA
/live       Live service (Rust): tells open pages about changes at once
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
| `live`     | (internal, port 9100)         | Live service, at `/api/live`     |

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
land on **Your Tables**. Start one with **New Table**.

## Tables

A table is a campaign. Whoever creates it is its **game master**; everyone
else at it is a **player**. Roles belong to the table, not to the account.
Every table uses a rule system. Systems are shared between tables: for now
the only one is the predefined, read-only **Fantasia 5E (SRD 5.2.1)**, added
by a migration. The system can't be changed once the table exists.

On the table's page the game master invites players by email, cancels
pending links and removes players; **Table Settings** renames the table or
deletes it. A player can leave. People who aren't at a table get a 404 for it.

## Maps

The **Map** page of a table shows the map its game master picked. The game master adds images there, fits a square grid over each (how many squares across, and where the first one starts) and chooses which one players see; the others stay private.

- The browser shrinks an image to at most 4096 pixels a side and 10 MB before sending it. `backend/uploads.ini` allows PHP as much, so change both together.
- A table can have 20 maps. The images are in `backend/storage/app/private/maps/{table}`, outside git and the database: **a backup needs that folder too**. Deleting a map or its table deletes them.
- Laravel sends an image only to people at the table, and to players only while it is shown.

The code: `TableMapController`, `frontend/src/pages/TableMap.jsx`, `MapViewer.jsx` (moving and zooming), `MapTools.jsx` (the game master's side).

## Live updates

A character sheet, a table's party list and its map show what other people do at once. The `live` service only says *that* something changed; the page then asks the API for it, so Laravel alone decides who sees what.

1. The page gets a ticket from `GET /api/tables/{table}/live`. It is signed, for that table only, and lasts 15 minutes.
2. It opens `/api/live?ticket=…` (Server-Sent Events), which nginx passes to the service.
3. When a character is saved, Laravel tells the service which one, after answering whoever saved it. For the maps it says `"topic": "map"`, and only pages showing the map listen to that.
4. Every open page of that table hears it and asks the API with the `revision` it has.

If the service is off or down, pages ask every 10 seconds instead (every 60 while it is up, to be safe). A hidden tab does neither until it is shown again. Laravel and the service share `LIVE_SECRET`: empty in `backend/.env` turns live updates off, and in production the deploy makes a random one.

The code: `live/src`, `backend/app/Live/LiveTable.php` and `frontend/src/lib/live.js`.

## Accounts are invitation-only

There is no public sign-up. Every invitation is a one-time link tied to one
email, valid for 7 days, that you copy and send yourself (there is no email
service yet):

- **Table invitation**, from the table's page. A new person creates their
  account from it and is seated; someone who already has an account signs
  in as that email and joins.
- **Account invitation**, from **Invite Someone New** on Your Tables, for a
  friend who isn't joining a table yet.

To create the **first** account (e.g. on a fresh production database), run
on the server:

```sh
docker exec tablegame_app php artisan invite:create you@example.com
```

It prints the invite link. Links point at `FRONTEND_URL`, which falls back
to `APP_URL`, so in production make sure `APP_URL` in `backend/.env` is the
public domain.

## Forgotten passwords

Also without email for now: make a one-time reset link (valid 24 hours,
`AUTH_PASSWORD_RESET_EXPIRE` in minutes) and send it to the person.
Setting the new password signs that account out everywhere.

```sh
docker exec tablegame_app php artisan password:reset-link them@example.com
```

## Languages

The interface speaks English and Brazilian Portuguese. The `EN | PT-BR` toggle in the header switches it and remembers the choice. On a first visit the browser decides: Portuguese of any region gets PT-BR, everything else EN.

- **Frontend copy:** `frontend/src/i18n/messages/en.json` and `pt-BR.json`, with the same keys in both.
- **Server messages:** the frontend sends `Accept-Language`, and Laravel answers in that language. Its Portuguese lives in `backend/lang/pt_BR.json` (the app's own messages) and `backend/lang/pt_BR/validation.php` (the validation rules the API uses).

See DESIGN.md, “Language toggle”, for the rules.

## Tests

```sh
docker compose exec app php artisan test
docker run --rm -v "$PWD/live:/src:ro" -e CARGO_TARGET_DIR=/tmp/target -w /src rust:1-alpine cargo test --locked
```

The tests always run on an in-memory SQLite database. `phpunit.xml` forces it, and `tests/TestCase.php` refuses to start on anything else, because `RefreshDatabase` drops every table.

## Notes

- Frontend auth token storage is currently `localStorage` — a deliberate
  placeholder. See `frontend/src/lib/api.js` for details; this will be
  revisited before shipping.
- Visual style: Future Medieval (carved titles, gilded frames, table sigils, role crests) over dark glass, with a synthwave d20 logo, in five colour themes
  (picked from the Theme button, saved per browser). Tokens live in
  `frontend/src/index.css`; [DESIGN.md](./DESIGN.md) documents them.
- Fantasia 5E is compatible with the fifth edition and is built from the
  System Reference Document 5.2.1. This work includes material from the
  System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC,
  available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under
  the Creative Commons Attribution 4.0 International License, available at
  https://creativecommons.org/licenses/by/4.0/legalcode.

## Deployment

Production deploys run from `main` via GitHub Actions
(`.github/workflows/deploy-production.yml`), which SSHes into the VPS and
runs [`scripts/deploy-production.sh`](scripts/deploy-production.sh). The
backend (Laravel, Postgres and the live service) runs in Docker on the VPS
(`docker-compose.prod.yml`); the frontend is built with `npm run build` and
served directly by the host nginx (`nginx-production.conf`) from the same
domain, with `/api/` proxied to the backend container — see that file for
the full layout.

One-time VPS setup and the required GitHub Secrets
(`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_PORT`) are not covered here —
see the project's deploy runbook / ask before re-deriving them, since this
VPS already hosts several other projects with an established pattern.
