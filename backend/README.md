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

Switched off until configured. A player can link their own HoYoLAB account so that the daily
check-in and their redeem codes run for them. Nothing uses these settings
while `MP_HOYOLAB_ENABLED` is false.

| Setting | Goes to | Meaning |
|---|---|---|
| `MP_HOYOLAB_ENABLED` | API and worker | the main switch, default false; `true`, `True`, `1`, `yes` and `on` all switch it on, for both |
| `MP_HOYOLAB_ALLOWED_DISCORD_IDS` | API and worker | who may link: empty is nobody, `*` or `all` is everybody, otherwise Discord IDs separated by commas |
| `MP_HOYOLAB_PUBLIC_KEY` | API and worker | seals the sign-in cookies |
| `MP_HOYOLAB_PRIVATE_KEYS` | worker only | opens them; several during a rotation, separated by commas |
| `MP_HOYOLAB_REQUESTS_PER_DAY` | API and worker | requests a day for everyone together, default 20000 |
| `MP_HOYOLAB_REQUEST_GAP_MIN_SECONDS` | API and worker | the shortest wait between two requests, default 4, from 1 to 3600 |
| `MP_HOYOLAB_REQUEST_GAP_MAX_SECONDS` | API and worker | the longest wait, default 9, not below the shortest, at most 3600 |
| `MP_HOYOLAB_CHECKIN_SKIP_STATUS` | API and worker | take a clear answer to the check-in itself as the result instead of reading the status after it, default false |
| `MP_HOYOLAB_CHECKIN_SHARE` | API and worker | the part of them that only check-ins may use, default 0.5 |
| `MP_HOYOLAB_VERIFY_SHARE` | API and worker | the part that only checks of new links may use, default 0.05 |
| `MP_HOYOLAB_CAPTCHA_ACCOUNTS` | worker | stopped accounts within an hour that pause everyone, default 3 |
| `MP_HOYOLAB_CAPTCHA_SHARE` | worker | and the least part of the accounts tried in that hour, default 0.1 |
| `MP_HOYOLAB_CAPTCHA_PAUSE_HOURS` | worker | how long the first pause lasts, default 2 |
| `MP_HOYOLAB_CAPTCHA_PAUSE_MAX_HOURS` | worker | the longest pause after doubling, default 24 |
| `MP_HOYOLAB_PROBE_ACCOUNTS` | worker | accounts tried first after a pause, default 5 |
| `MP_HOYOLAB_PROBE_CAPTCHAS` | worker | stopped accounts among those that pause again, default 2 |
| `MP_HOYOLAB_DISCORD_LINKS_PER_HOUR` | API | links made in Discord by everyone together, default 300 |

The API and the worker each log one line at the start that says who can link,
without the IDs. Both refuse to start when the feature is on and
`MP_HOYOLAB_ALLOWED_DISCORD_IDS` holds something that names nobody.

`python -m app.cli hoyolab-keys` prints a new key pair. Outside development the
API refuses to start when it is given the private key. An entry in
`MP_HOYOLAB_PRIVATE_KEYS` that is not a key is skipped with an error in the
worker's log. To rotate: give the worker
the new private key next to the old one, switch the public key everywhere, run
`python -m app.cli hoyolab-rewrap` in the worker, then remove the old key.

### The worker

`python -m app.cli hoyolab-worker` is the only thing that talks to HoYoLAB. In
production it is the `hoyolab-worker` service, which asks
`python -m app.cli hoyolab-enabled` once and only cleans up while the feature
is off. It does not report to Sentry. Only one copy works at a time; a second one waits.

- One request at a time for everyone, 4 to 9 seconds apart unless the two gap
  settings say otherwise, and 20 to 40 seconds between two codes on one account.
- A day starts at midnight UTC+8. Automatic check-ins spread over 14 hours,
  starting half an hour later, and an account keeps its place in that line.
- Per person and day: 40 requests, 10 automatic codes, 3 requests by hand, 5
  times linking. In total: 20,000 requests a day. `hoyolab_usage` holds these
  counts and their date, nothing else, and unlinking leaves them in place so
  that linking again does not reset them. The worker deletes them once the day
  is over, except for an account that is exempt from pauses (below), whose row
  stays until that ends, two days at most.
- One HoYoLAB account has one link. That is decided only after HoYoLAB has
  accepted the cookies, by the game accounts it lists, never when someone
  links. The second link then gets the status `linked_elsewhere`, loses its
  cookies at once and is deleted after 7 days; the first one is not touched.
- After `CONSENT_VERSION` in `services/hoyolab_links.py` (or, for links made in
  Discord, `DISCORD_CONSENT_VERSION`) goes up, nothing runs for older links. They get the status `consent_outdated` and one message, and
  go on after linking again.
- Only official or verified codes that have not ended are tried automatically.
  Once three accounts report a code as expired or used up, it is no longer
  tried for anyone (`hoyolab_worker.retired_codes`); the codes table stays as
  it is.
- A check-in is two requests: sign, then read the status to confirm. When the
  account already had a try that day, the status is read before signing again.
- With `MP_HOYOLAB_CHECKIN_SKIP_STATUS` the first try of the day is one request.
  The answer to signing says by itself that the day was already signed (-5003)
  or that it is signed now (0, with a risk code and a success field that are
  both 0). An answer of 0 without those two is not clear, so the status is still
  read after it. When the limits leave no request for that, the check-in counts
  as put off, not as done. Later tries that day stay as above. What this gives up: a day
  that HoYoLAB calls signed when it is not goes unnoticed. To see whether it
  saves anything, compare `hoyolab_worker.checkin_calls_today` with the
  check-ins done that day: close to one each means the answers are clear.
- The spacing is the real ceiling, not the total: with 4 to 9 seconds between
  requests and about a second per answer, a day has room for about 11,500
  requests, or 5,600 check-ins and nothing else. Shorter gaps and the setting
  above raise that until `MP_HOYOLAB_REQUESTS_PER_DAY` is the ceiling, which
  then has to go up too. Go in steps and watch for pauses: how fast HoYoLAB lets
  one address go is not known.
- Jobs run in this order: checks of new links, check-ins by hand, automatic
  check-ins more than half an hour late, codes by hand, other automatic
  check-ins, automatic codes. Codes also leave enough of the daily total for
  every check-in that is still to come.
- Every minute the worker works out how many automatic check-ins still fit
  before the reset, by the total and by the time left. The rest are put off to
  the next day, and their owners get one message that day. It picks the people
  who were put off longest ago or never, so everyone takes turns.
- A captcha or "too frequent" on three accounts within an hour, if that is at
  least 10% of the accounts tried in it, pauses everything for 2 hours. Of the
  first five accounts after a pause, two more bring the next pause, if they are
  at least 10% as well, twice as long each time, up to 24 hours. The accounts
  that brought a pause are left out of this count until 24 hours after it ends
  (`hoyolab_usage.pause_exempt_until`), so the same few cannot keep everyone
  waiting. The doubling ends after an hour
  with more than five accounts tried and no new pause, or after a day. `hoyolab_worker` holds the reason and the end time, and the review
  webhook gets a message for each pause. To go on earlier, set `paused_until`
  in that row to `now()`.
- The third captcha or "too frequent" on one account in a day puts its whole
  link on hold as `stopped_too_often`. Resume does not lift that, only linking
  again does, and the count of the day stays after linking again.
- Finished jobs and old messages are deleted after 7 days.
- When someone loses access, because the list no longer names them or the
  feature is switched off, `excluded_since` is set on their link. After a day
  they get one message with the date, unless they turned messages off, and
  after 7 days the link and its cookies are deleted. Access that comes back
  starts it over, and so does a gap of more than 3 hours in which nothing
  looked. The worker looks every hour. While the feature is off, the
  `hoyolab-worker` service runs `python -m app.cli hoyolab-cleanup` every hour
  instead; if that container is stopped, nothing is deleted. The bot gets the
  message from `GET /notices` even while the feature is off.

The rules for each answer are in `services/hoyolab_outcomes.py`, and every
status word is in `services/hoyolab_states.py`.

### Routes

Every answer is `no-store` and none repeats a cookie. A refusal has a `reason`
and `resetsAt`, the start of the next day, next to `detail`.

| Signed in, `/api/editor/hoyolab` | |
|---|---|
| `GET` | available or not, switches, last check-in, the newest 50 codes, jobs, problems; 120 a minute per user |
| `POST /link` | `{cookies, understood, ownAccount, consentVersion, autoCheckin, autoRedeem, notify}` |
| `POST /settings` | `{autoCheckin, autoRedeem, notify}`, each optional |
| `POST /checkin`, `POST /redeem` | queue a job now; `redeem` takes an optional `{code}` |
| `POST /resume` | go on after a pause |
| `POST /unlink` | delete everything, also while the feature is off |

The Discord bot has the same under `/api/editor/hoyolab/discord/{discord_id}`,
with its own kind of `link` (below), plus `GET /notices` and `POST /notices/delivered` with
`{ids}` for direct messages. The status lists 20 jobs;
`GET /discord/{discord_id}/jobs?ids=...&ids=...` answers with any 50 of that
person's jobs by id. Lookups are limited to 120 a minute per Discord user and
3,000 a minute per key, actions to 10 a minute per Discord user.

`worker.full` names what the total of the day has no room for: `link`,
`checkin`, `redeem`. A job put off for that reason stays `queued` with the
result `shared_limit`, or `daily_limit` when it was the person's own limit.

`problems` has one entry per stopped feature. While `gameUid` is null, or when
the terms changed or the account was stopped too often, it has one entry for the whole link instead, with `feature`
set to `link`.

`POST /discord/{discord_id}/link` takes
`{cookies, understood, ownAccount, consentVersion, source: "discord", username}`,
where `cookies` is an object with the check-in cookies by name. Any other
cookie is refused, so such a link can never redeem codes. It switches the daily
check-in on and makes a member account when that Discord user has none. A link
made on the site is never replaced (`linked_on_site`). Besides the 5 links a day
and the 10 actions a minute per person, all links from Discord together are
limited to 300 an hour. That is counted from `hoyolab_links`, so a restart or a
second process changes nothing. The API also keeps its own count in memory,
because linking again or unlinking removes the earlier row; only that part
starts over with a restart.

`{discord_id}` has to be 17 to 20 digits. The status of someone without a link
is the same whether or not they have an account here.

The Discord text and its version are in `services/hoyolab_consent.py`. The bot
gets both as `discordLink` in the status and shows that text, so it can never
show an older one. `discordLink` is null for a key that may not link.
`frontend/lib/hoyolab.test.ts` pins the site's text and the Discord text
together: when one changes, review the other, then update the versions there.

The bot needs its own key. `hoyolab:link` covers everything but linking, and
`hoyolab:link-cookies` adds that; leave it out to keep linking on the site only:

```
python -m app.cli create-bot mobai-hoyolab --role member --scopes hoyolab:link,hoyolab:link-cookies
```

### Trying it with one account

`hoyolab-try` needs no database and stores nothing. It only runs in
development, for a Discord ID that is on the list, and prints result codes
only. By default it sends two requests: one account lookup and one status read.

```
docker build -t hoyolab-try backend
docker run --rm -it -e MP_HOYOLAB_ENABLED=true -e MP_HOYOLAB_ALLOWED_DISCORD_IDS=<id> hoyolab-try python -m app.cli hoyolab-try --discord-id <id>
```

It asks for each cookie by name and hides what is pasted. `--check-in` also
checks in for today, and `--redeem CODE` also redeems that one code.
`--cookies-file` reads `name=value` lines from a file instead.

### Backups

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
