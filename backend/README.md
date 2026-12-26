# Miracle Parade backend

The wiki API: FastAPI, SQLAlchemy 2, Alembic, Postgres 17.

Game data arrives through the importer; editors add what the data does not
carry and correct what is wrong. Naming an unnamed entry is also its release
check: an entry is public only once its in-game name is confirmed.

## Run

From the repository root (Docker required):

```
docker compose up -d --build                  # Postgres on :5440, API on :8820
docker compose exec api alembic upgrade head  # create / update the tables
curl http://localhost:8820/api/health
```

Interactive API docs: http://localhost:8820/docs

Settings come from `MP_*` environment variables. Copy `.env.example` to
`.env` and fill it in; docker compose and the app both read it. Nothing is
needed for the public API and the tests; Discord sign-in needs the
`MP_DISCORD_*` values and `MP_SECRET_KEY`.

## Seed with the frontend's sample data

```
cd frontend && npm run export:fixtures        # writes backend/seed/fixtures.json
cd .. && docker compose exec api python -m app.cli import-data seed/fixtures.json
```

The import is idempotent: run it as often as you like. The file format,
which also takes real game rows (`gameId`, `kind`, `game`,
`visibility`, no name), is described at the top of
`app/services/importer.py`.

## Point the frontend at it

```
cd frontend
MP_API_URL=http://localhost:8820 npm run dev      # PowerShell: $env:MP_API_URL = "..."
```

Without `MP_API_URL` the frontend reads its fixtures, as before.

## Test and lint

```
docker compose exec api pytest        # uses the separate miracleparade_test database
docker compose exec api ruff check .
docker compose exec api ruff format --check .
```

The tests wipe and rebuild the test database through the Alembic migration
on every run. They refuse to run against a database whose name does not
end in `_test`.

## Bot account (API key)

```
docker compose exec api python -m app.cli create-bot assistant --role editor
docker compose exec api python -m app.cli revoke-bot-keys assistant
```

The key is printed once; only its SHA-256 hash is stored. Send it as
`Authorization: Bearer mpk_...`. Scopes: `queue:read`, `edits:write`.
Whatever role the bot has, its edits always wait in the review queue.

## Layout

```
app/
  kinds.py              fields and types per entity kind (mirror of frontend/types/game-data.ts)
  models.py             tables
  serialize.py          Entity rows -> frontend shapes; public_condition() defines "public"
  services/public.py    public read queries
  services/editing.py   every editorial rule (roles, review, revert, release state, locks, slugs)
  services/importer.py  idempotent import
  services/auth.py      Discord login, sessions, API keys
  discord.py            the only code that talks to Discord
  deps.py               who is calling, CSRF, write rate limit
  routes/               thin HTTP layer
  cli.py                import-data, create-bot, revoke-bot-keys
alembic/versions/       migrations
tests/                  pytest suite
```

## API

Public, no sign-in, released entries only:

| | |
|---|---|
| `GET /api/health` | liveness + database |
| `GET /api/{kind}?q=&locale=&category=&sort=&limit=&offset=` | list (kind: neighbor, critter, crop, forage, furniture, clothing, recipe, planetoid, currency, shop, banner, furniture-set, outfit-set, item, islet, guide, page); `section=` narrows `page` to one community section |
| `GET /api/community-sections` | sections started by contributors: slug, name, page count |
| `GET /api/{kind}/{slug}` | one entry; 301 to the new slug if it moved |
| `GET /api/entities?ids=a,b` | resolve refs |
| `GET /api/{kind}/{id}/backlinks` | what references an entry |
| `GET /api/{kind}/{id}/where` | the trees, deposits, islets and planets a gathered thing comes from |
| `GET /api/search?q=&lang=&limit=` | grouped search |
| `GET /api/updates?limit=` | changelog |
| `GET /api/slugs` | every public detail slug per section, and old slug -> new slug |

Sign-in:

| | |
|---|---|
| `GET /api/auth/login?next=/path` | start Discord sign-in |
| `GET /api/auth/callback` | Discord returns here |
| `POST /api/auth/logout` | end the session |
| `GET /api/me` | user, role, permissions and the CSRF token |

Every `POST` made with the session cookie must send the CSRF token from
`/api/me` in an `X-CSRF-Token` header. API-key requests do not need it.

Editors (`/api/editor/...`):

| | |
|---|---|
| `GET naming-queue?kind=` | unnamed entries with their game facts |
| `GET entities/{id}` | one entry as editors see it (with locale locks) |
| `POST entities/{id}/edits` | propose an edit: `{name, description, notes, override, comment}` |
| `GET edits/mine?status=` | own edits |
| `GET entities/{id}/history` | every revision of an entry |
| `GET review-queue` | pending edits (senior editor, admin) |
| `POST edits/{id}/approve`, `POST edits/{id}/reject` | review (senior editor, admin); reject needs `{note}` |
| `POST revisions/{id}/revert` | undo an applied revision, as a new revision (senior editor, admin) |
| `POST entities/{id}/visibility` | change release state (senior editor, admin) |

## HoYoLAB links

Switched off. A player can link their own HoYoLAB account so that the daily
check-in and their redeem codes run for them. Nothing uses these settings
while `MP_HOYOLAB_ENABLED` is false.

| Setting | Goes to | Meaning |
|---|---|---|
| `MP_HOYOLAB_ENABLED` | API and worker | the main switch, default false |
| `MP_HOYOLAB_ALLOWED_DISCORD_IDS` | API | who may link, separated by commas; empty is nobody, `*` is everybody |
| `MP_HOYOLAB_PUBLIC_KEY` | API and worker | seals the sign-in cookies |
| `MP_HOYOLAB_PRIVATE_KEYS` | worker only | opens them; several during a rotation, separated by commas |

`python -m app.cli hoyolab-keys` prints a new key pair. In production the API
refuses to start when it is given the private key. To rotate: give the worker
the new private key next to the old one, switch the public key everywhere, run
`python -m app.cli hoyolab-rewrap` in the worker, then remove the old key.

The nightly database dump keeps the structure of the `hoyolab_*` tables but
none of their rows, so unlinking also means gone from the backups. After a
restore, players link again.

## Discord sign-in setup

1. https://discord.com/developers/applications -> New Application.
2. OAuth2 page: copy the Client ID and reset/copy the Client Secret into
   `MP_DISCORD_CLIENT_ID` and `MP_DISCORD_CLIENT_SECRET`.
3. OAuth2 page -> Redirects: add the callback URL exactly as in
   `MP_DISCORD_REDIRECT_URI` (local: `http://localhost:8820/api/auth/callback`).
4. In Discord: Settings -> Advanced -> Developer Mode. Right-click the
   server -> Copy Server ID -> `MP_DISCORD_GUILD_ID`. Server Settings ->
   Roles -> right-click each role -> Copy Role ID ->
   `MP_DISCORD_ROLE_ADMIN`, `MP_DISCORD_ROLE_SENIOR_EDITOR`,
   `MP_DISCORD_ROLE_EDITOR`.
5. Set `MP_SECRET_KEY` to a long random string, and `MP_FRONTEND_URL` /
   `MP_CORS_ORIGINS` to the site's address.

No bot user and no privileged intents are needed: the app only asks each
person, at sign-in, for `identify` and `guilds.members.read`, reads their
roles in the one guild, and discards the Discord token. Roles are re-read at
every sign-in; a session lasts `MP_SESSION_TTL_HOURS`.

## Trying the contributor screens without Discord

Development only (`MP_ENVIRONMENT=development`). Creates a local test account
and prints a session cookie for it:

    docker compose exec api python -m app.cli dev-session test-senior --role senior_editor

Run the site with `MP_API_URL=http://localhost:8820 npm run dev` (in
`frontend/`), open http://localhost:3000, and set the printed `mp_session`
cookie in the browser's dev tools (Application -> Cookies). Then open
`/contribute`. `seed/naming-samples.json` holds a few invented unnamed entries
for the naming queue.
