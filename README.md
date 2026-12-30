<p align="center">
  <a href="https://miracleparade.com">
    <img src="https://cdn.miracleparade.com/icons/share.jpg" alt="Miracle Parade: wiki and community database" width="720" />
  </a>
</p>

# Miracle Parade

A community wiki, database and public API for **Petit Planet**: neighbors, creatures, crops, furniture, recipes, planets, guides and news, in the fifteen languages the game ships.

**Live site**: [miracleparade.com](https://miracleparade.com)

**API**: [api.miracleparade.com/v1](https://api.miracleparade.com/v1) · [interactive docs](https://api.miracleparade.com/docs)

Miracle Parade is an unofficial fan project. It is not affiliated with, endorsed by or sponsored by HoYoverse or miHoYo.

## What It Is

- **A database** of the game's entries with their facts: prices, quality, where and when creatures appear, recipe materials, neighbor birthdays and gifts.
- **A wiki** on top of it. Signed-in editors correct facts, add notes and sections to any entry, add entries a game update introduced, and write guides. Every change goes through review and is kept in history.
- **A public, read-only API** for tools, bots and trackers. No key, no sign-in.
- **A news mirror**: one entry per official announcement, with a link to the official post and, for many, a short summary of ours.

The site serves names, facts, a few short in-game lines and some of the game's images (icons, Starsea zone maps and islet pictures) for entries the released game shows players. No game art is kept in this repository or in the images built from it: images live in a storage bucket served at `cdn.miracleparade.com`.

## Project Structure

```
miracle-parade/
├── backend/                        FastAPI backend
│   ├── app/
│   │   ├── main.py                 App entry, CORS, public-API middleware, /metrics
│   │   ├── config.py               Settings (MP_* environment variables)
│   │   ├── kinds.py                What each kind of entry looks like: fields and validation
│   │   ├── models.py               SQLAlchemy models
│   │   ├── serialize.py            Database rows to API shapes, and what counts as public
│   │   ├── metrics.py              Prometheus counters
│   │   ├── cli.py                  Admin commands: import-data, sync-news, create-bot
│   │   ├── routes/
│   │   │   ├── public.py           The read API (mounted at /api and /v1)
│   │   │   ├── editor.py           Editing, review, history
│   │   │   └── auth.py             Discord sign-in
│   │   └── services/
│   │       ├── public.py           Lists, lookups, search, changelog
│   │       ├── editing.py          The editorial rules
│   │       ├── importer.py         Idempotent data import
│   │       ├── news.py             Official news mirror
│   │       └── auth.py             Sessions, roles, bot keys
│   ├── alembic/                    Database migrations
│   ├── seed/                       Sample data and the news seed
│   └── tests/
├── frontend/                       Next.js site
│   ├── app/[locale]/               Pages (see Website Pages)
│   ├── app/components/             UI, entity pages, contribute screens
│   ├── lib/                        Data access, SEO, Markdown helpers
│   ├── messages/                   eng.json and one file per translated locale
│   └── fixtures/                   Sample data for running without a backend
├── infrastructure/ansible/         Playbooks, nginx template, deploy script
├── alloy/                          Log and metric shipping config
├── docker-compose.yml              Local development
├── docker-compose.prod.yml         Production
└── docker-compose.monitoring.yml   Monitoring agent
```

## Public Services

| Host | Purpose |
|---|---|
| [`miracleparade.com`](https://miracleparade.com) | The website. Sign-in and editing also live here, same origin. |
| [`api.miracleparade.com`](https://api.miracleparade.com/v1) | The public read-only API (`/v1`) and its docs (`/docs`). |

## Website Pages

| Page | Route | Description |
|---|---|---|
| Home | `/` | Search, counts, today's planner, recent changes, next birthday |
| Neighbors | `/neighbors`, `/neighbors/[slug]` | Birthdays, roles, loved gifts |
| Omnidex | `/gallery`, `/gallery/[slug]` | Fish, insects, shore life, crops, materials and cooked dishes (dishes link to `/recipes/[slug]`), filterable by planet |
| Furniture | `/furniture`, `/furniture/[slug]` | Categories, size, shop and sell prices, how it is made |
| Recipes | `/recipes`, `/recipes/[slug]` | Crafting recipes with materials, and dishes with ingredients |
| Starsea | `/starsea`, `/starsea/[slug]` | The planets, and "this is my planet" |
| Event Center | `/calendar` | Birthdays by month, season dates, seasonal creatures, crop market |
| News | `/news`, `/news/[id]` | Every official announcement, one page each |
| Guides | `/guides`, `/guides/[slug]` | Community-written guides, by category |
| Changelog | `/changelog` | What changed on the wiki |
| Developers | `/developers` | API quick start and terms |
| Privacy | `/privacy` | What the site keeps |
| Account | `/account` | Discord sign-in |
| Contribute | `/contribute/...` | Add an entry, write a guide, my edits, review queue, edit form, history |

English is the bare path. Every other language lives under its code, for example `/jpn` or `/fra`.

## API Endpoints

Base: `https://api.miracleparade.com/v1`. The always-current list is the OpenAPI spec at `/openapi.json` and the Swagger UI at `/docs`.

| Endpoint | Description | Parameters |
|---|---|---|
| `GET /v1` | Index: kinds, locales, where the docs are | |
| `GET /v1/{kind}` | All public entries of a kind | `q`, `locale`, `category`, `sort`, `limit`, `offset` |
| `GET /v1/{kind}/{slug}` | One entry. An old slug redirects to the current one | |
| `GET /v1/{kind}/{id}/backlinks` | Entries that mention this one | |
| `GET /v1/{kind}/{id}/where` | Which tree, deposit, islets or planet a gathered thing comes from | |
| `GET /v1/entities?ids=` | Up to 200 entries by permanent id | `ids` |
| `GET /v1/search` | Search by name across every kind | `q`, `lang`, `limit` |
| `GET /v1/updates` | The wiki's changelog, newest first | `limit` |
| `GET /v1/news` | Official announcements, one entry per official post | `since`, `limit` |
| `GET /v1/official-posts` | The newest posts of the game's official X account: title, excerpt, link | `limit` |
| `GET /v1/market/board` | Today's crop prices and shop items on one server, from players' posts and from planets our partner Glenn's Goods scanned | `server`, `shopLimit`, `langs` |
| `GET /v1/market/offers` | Every planet that buys one crop or sells one shop item, best price first | `server`, `item`, `offset`, `limit` |
| `GET /v1/datasets/calendar` | Season dates and crop market windows | |
| `GET /v1/export` | Every public entry of every kind in one response | |
| `GET /v1/rate-limits` | The rate limits currently in force | |
| `GET /v1/health` | Liveness | |

Kinds: `neighbor`, `critter`, `crop`, `forage`, `furniture`, `recipe`, `planetoid`, `guide`.

### How it behaves

- **Open**: any origin may call it from a browser. Requests carry no cookies.
- **Rate limits**: 300 requests a minute per address, counted per endpoint; `/v1/export` is 10 an hour. Over a limit, `429` with `Retry-After`. `GET /v1/rate-limits` returns the limits in force. See [API_TERMS.md](API_TERMS.md).
- **Caching**: answers carry `Cache-Control: public, max-age=60`.
- **Ids and slugs**: an entry's `id` never changes; its `slug` follows its English name and can move. Store the `id`.
- **Released content only**: an entry is served once it is public on the wiki.

### Overlay routes

The desktop overlay calls `/v1/overlay/...` with the token its player got by signing in on the site. An API key does not work there, and the token works nowhere else. On the Market the player is always the owner of that token, the rules are those of the Market page, and both share one allowance:

| Route | Does |
|---|---|
| `GET /v1/overlay/market/mine` | The player's own listing and the state of their planet scan |
| `POST /v1/overlay/market/mine` | Save the listing: `starCode`, `server`, `name`, `crops`, `shop` |
| `POST /v1/overlay/market/mine/delete` | Remove the listing |
| `GET /v1/overlay/market/catalog` | The released crops and items a listing may contain |
| `GET /v1/overlay/market/planet-scan` | The scan under way: poll every three seconds |
| `POST /v1/overlay/market/planet-scan` | Start a scan: `starCode`, `name`, `keep` |
| `POST /v1/overlay/market/planet-scan/stop` | Stop the scan: send `{}` |
| `POST /v1/overlay/market/planet-scan/keep` | Keep the planet listed, or stop that: `keep` |

### Response shape

Text is an object keyed by locale. A fact that editors can correct carries where its value comes from:

```json
{
  "id": "critter.41001",
  "slug": "calico-koi",
  "kind": "critter",
  "name": { "eng": "Calico Koi", "jpn": "ニシキゴイ" },
  "category": "fish",
  "sellPrice": { "game": 35, "value": 35 },
  "rarity": { "game": 2, "value": 2 }
}
```

`value` is what the wiki shows. When editors have corrected a fact, an `override` key appears beside `game` and `value` follows it. A fact nobody has recorded yet is `{ "value": null }`.

### Localization

| Code | Language |
|---|---|
| `eng` | English |
| `chs` | 简体中文 |
| `cht` | 繁體中文 |
| `fra` | Français |
| `deu` | Deutsch |
| `spa` | Español |
| `por` | Português |
| `rus` | Русский |
| `jpn` | 日本語 |
| `kor` | 한국어 |
| `tha` | ไทย |
| `vie` | Tiếng Việt |
| `ind` | Bahasa Indonesia |
| `tur` | Türkçe |
| `ita` | Italiano |

A text field holds only the locales that have text of their own. Use `eng` for a locale that is missing.

Identifiers, kinds and category values are always English.

### News for bots

`GET /v1/news?since=<publishedAt of the last post you saw>` returns only newer posts, newest first. Each has a stable `id`, the official post's `officialId`, `publishedAt`, `category`, titles per locale, `sourceUrl`, and a `summary` when one has been written.

## Editing

- **Sign-in** is through Discord. Anyone who signs in is a member; the editor and admin roles come from roles in the community server.
- **Anyone can suggest**: a member's edit or new page waits for review, and is announced in a channel of the community server. An editor's or admin's change is published at once, and editors approve or decline everyone else's. Every applied change is a revision with its before and after, and can be reverted.
- **What can be edited**: names, descriptions and notes per language; corrections to facts; release state (editors).
- **Notes are Markdown.** A `## Heading` in an entry's notes becomes a section of its page.
- **New pages**: anyone can propose a guide, or a game entry a data update has not brought in yet. A hand-added entry is marked "Community-added" until a data import confirms it, which then takes it over without losing the wiki's text.
- **Bots** sign in with an API key (`python -m app.cli create-bot`). A bot's edits always wait for review.

## Running Locally

### Prerequisites

- Docker (for Postgres and the backend)
- Node.js 24+

### Backend

```bash
docker compose up -d --build
docker compose exec api alembic upgrade head
curl http://localhost:8820/api/health
```

The API runs at **http://localhost:8820** (docs at `/docs`), Postgres at `localhost:5440`.

Load the sample data and the news seed:

```bash
docker compose exec api python -m app.cli import-data seed/fixtures.json
docker compose exec api python -m app.cli import-data seed/news.json
docker compose exec api python -m app.cli sync-news
```

### Frontend

```bash
cd frontend
npm install
MP_API_URL=http://localhost:8820 npm run dev
```

The site runs at **http://localhost:3000**. Without `MP_API_URL` it runs on its own built-in sample data, with no backend at all.

### Tests and lint

CI runs the same checks:

```bash
docker compose exec api pytest
docker compose exec api ruff check .
docker compose exec api ruff format --check .

cd frontend
npm run lint
npm run typecheck
npm test
```

### Environment variables

The public API and the tests need no configuration. Everything is read from `MP_*` variables; `backend/.env.example` lists them with notes.

| Variable | Purpose |
|---|---|
| `MP_ENVIRONMENT` | `production` turns on startup safety checks |
| `MP_DATABASE_URL`, `MP_TEST_DATABASE_URL` | Postgres. The test database's name must end in `_test` |
| `MP_SECRET_KEY` | Signs session cookies. 32+ random characters in production |
| `MP_DISCORD_CLIENT_ID`, `MP_DISCORD_CLIENT_SECRET`, `MP_DISCORD_REDIRECT_URI` | Discord sign-in |
| `MP_DISCORD_GUILD_ID`, `MP_DISCORD_ROLE_ADMIN`, `MP_DISCORD_ROLE_EDITOR` | Which server roles grant the editor and admin roles |
| `MP_DISCORD_REVIEW_WEBHOOK_URL` | Webhook of the channel where suggestions waiting for review are announced |
| `MP_DISCORD_MARKET_WEBHOOK_URL` | Optional. Webhook that hears about reported market listings. Empty by default: reports are then only read by a bot through the report feed |
| `MP_ASK_URL` | Full address of an OpenAI-compatible chat completions endpoint that writes the answers for the question box. Empty switches the question box off |
| `MP_ASK_MODEL`, `MP_ASK_KEY`, `MP_ASK_TIMEOUT` | Model name sent in each request, an optional bearer key, and how many seconds to wait for an answer |
| `MP_ASK_OVERLAY_SIGN_IN` | `true` answers questions from the desktop overlay only for signed-in players. `false` by default |
| `GLM_API_KEY`, `HELPER_TOKEN` | Read by the `helper` container, not the backend. The model key, and the shared secret the backend must send. In the production compose file, setting `GLM_API_KEY` also points `MP_ASK_URL` at the helper and `HELPER_TOKEN` becomes `MP_ASK_KEY`; with no key the question box stays off |
| `GLM_API_BASE`, `GLM_MODEL`, `GLM_VISION_MODEL`, `GLM_THINKING`, `GLM_REASONING_EFFORT` | Optional helper settings: the OpenAI-compatible base address, the model for text and the one for requests with an image, and how the model's thinking is set. The production defaults leave `GLM_THINKING` empty and set the effort to `low`, because glm-5.3-flash refuses to switch thinking off |
| `HELPER_MAX_CONCURRENT`, `HELPER_MAX_QUEUE`, `HELPER_QUEUE_WAIT`, `HELPER_TIMEOUT` | Optional helper limits: calls at once, how many may wait, how long they wait, and how long one model call may take |
| `MP_FRONTEND_URL`, `MP_CORS_ORIGINS` | Where sign-in returns to, and who may call with cookies |
| `MP_COOKIE_SECURE`, `MP_SESSION_TTL_HOURS` | Session cookie settings |
| `MP_LOCALES` | Locales text may be written in |
| `MP_CURRENT_PATCH` | Patch label stamped on changelog lines |
| `MP_READ_RATE_LIMIT_PER_MINUTE`, `MP_EXPORT_RATE_LIMIT_PER_HOUR` | Rate limits on `/v1`: per endpoint, and for the export |
| `MP_WRITE_RATE_LIMIT_PER_MINUTE`, `MP_CREATE_RATE_LIMIT_PER_MINUTE` | Rate limits per account for edits, and for new guides and entries |
| `MP_PUBLIC_CACHE_SECONDS` | Cache lifetime on `/v1` answers |
| `MP_SENTRY_DSN` | Error reporting. Empty is off |
| `MP_VAPID_PUBLIC_KEY`, `MP_VAPID_PRIVATE_KEY` | Key pair for daily reset notifications (`python -m app.cli vapid-keys` prints one). Empty is off |
| `MP_PUSH_HOSTS` | Push services a device may subscribe with, separated by commas; `*.` in front allows subdomains. The default covers Chrome, Firefox, Safari and Edge, and a blank value means that built-in list. `python -m app.cli refused-push` counts stored devices outside the list, and `--delete` removes them |
| `GG_API_KEY` | Partner key for glennsgoods.com, which scans planets for the Market page. Read by the backend and the `planet-scans` container, which runs `python -m app.cli planet-scans` every minute to finish scans, to scan kept planets again and to read the partner's market lists every five minutes. Empty hides scanning and those lists |
| `MP_MARKET_OLD_READINGS` | What the Market does with planets the partner last scanned before the latest price change: `show` (default) lists their prices until the next change, `hide` leaves them out until the partner scans them again. Read by the backend and the `planet-scans` container |

The site reads one variable, `MP_API_URL`: the backend's address.

## Data Updates

Game data arrives through the importer:

```bash
python -m app.cli import-data <file.json>
```

- The import is idempotent. Run it as often as you like.
- For an entry that already exists, the game's facts are refreshed and everything editors wrote is kept: names, descriptions, notes, corrections and the page address.
- If the file has a problem, nothing is written.
- The data file itself is not part of this repository.

The file format is described by the validation in `backend/app/services/importer.py`.

News is mirrored separately by `python -m app.cli sync-news`, which production runs every half hour. The same command keeps the newest 60 posts of the official X account (title, excerpt and link only, no media); if one of the two sources fails, the other is still written.

## Deploying

### CI/CD (GitHub Actions)

`.github/workflows/ci.yml` runs on every push to `main` and every pull request: a secret scan, two guard jobs (no game assets in the repo, no assistant traces), ruff lint and format checks, pytest against a throwaway Postgres, and the site's ESLint, type-check and Vitest. On `main` it then builds and pushes the backend, frontend and helper images to the Docker Hub repository `ptrlrd/miracle-parade`, tagged `backend-<git sha>` / `frontend-<git sha>` / `helper-<git sha>` and `backend-latest` / `frontend-latest` / `helper-latest`. The helper has its own lint and test job.

The site is built with no backend reachable: pages keep a static frame and read their data when requested.

CI does **not** deploy. Releases are manual.

### Production

One 2 GB machine runs everything from `docker-compose.prod.yml`: Postgres, the backend, the site, the news sync and a daily database dump. nginx runs as a standalone container on a shared Docker network and listens on port 80 behind Cloudflare, which provides HTTPS.

Everything is driven from `infrastructure/ansible`; see [its README](infrastructure/ansible/README.md) for the first deploy, day-to-day playbooks, rollback and the 1Password items it expects.

```bash
cd infrastructure/ansible
./bin/op-ansible playbooks/deploy.yml
./bin/op-ansible playbooks/verify.yml
```

### Monitoring

- **Metrics**: the backend serves Prometheus metrics at `/metrics`, reachable only by the monitoring server.
- **Logs and host metrics**: a Grafana Alloy agent (`docker-compose.monitoring.yml`, `alloy/`) ships container logs, the journal, nginx logs, container metrics and host metrics.
- **Errors**: optional Sentry-compatible reporting on the backend, off unless `MP_SENTRY_DSN` is set.

## SEO

- Every page has a canonical URL and an alternate for each of the fifteen languages, plus `x-default`.
- Titles lead with the game's name; every entry has a description of its own.
- Structured data: site, breadcrumbs, articles for guides, news articles for news.
- `/sitemap.xml` is one flat sitemap of the English URLs with their last-modified dates; it becomes an index of `/sitemaps/<code>-<n>.xml` files only if the list ever passes the per-file limit. `/robots.txt` points to `/sitemap.xml`.
- A share image is drawn by the site itself.

## Roadmap

- Lists saved to accounts, so found marks and the chosen planet follow you between devices
- Paged list pages
- Guides and Tools content
- Liked and disliked gifts, habitat names, plants and crops per planet
- A Discord bot reading the API

## Tech Stack

- **Backend**: Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic, Postgres 17
- **Frontend**: Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, next-intl
- **Accounts**: Discord OAuth, server-side sessions, API keys for bots
- **Observability**: Prometheus metrics, Grafana Alloy, optional Sentry
- **Infrastructure**: Docker Compose on one machine, nginx behind Cloudflare, GitHub Actions CI, Ansible playbooks with 1Password, manual releases

## License

- **Source code**: [PolyForm Noncommercial 1.0.0](LICENSE.md) - free to use, modify, and redistribute for noncommercial purposes. Selling the software is not permitted.
- **Hosted API**: [API_TERMS.md](API_TERMS.md) - free for any use within the published rate limits; open an issue if you need more.
- **Game data** (neighbors, creatures, furniture, etc.): © HoYoverse. Served here as a community reference under fair-use / educational terms. Do not use this data to recompile, repackage, or redistribute the game.

Contributions are accepted under the same PolyForm Noncommercial 1.0.0 terms - see [CONTRIBUTING.md](CONTRIBUTING.md#license).
