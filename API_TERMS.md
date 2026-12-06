# Miracle Parade API - Terms of Use

Everything under `https://api.miracleparade.com/v1/*` is free for community use, within the rate limits below. If your project needs more, open a [GitHub issue](https://github.com/ptrlrd/miracle-parade/issues) and we'll work something out.

These terms cover the **hosted API at api.miracleparade.com**. They do not replace the software license - source code is covered by [LICENSE.md](LICENSE.md) (PolyForm Noncommercial 1.0.0).

## Rate limits

Limits are counted per endpoint, so 300 requests a minute means 300 on each route, not across the whole API.

| Endpoint | Limit |
|---|---|
| Any endpoint (`/v1/critter`, `/v1/furniture/{slug}`, `/v1/search`, ...) | 300 requests / minute / IP |
| Data export (`GET /v1/export`) | 10 requests / hour / IP |
| Guide or entry submission (signed-in editors) | 3 requests / minute / account |
| Edits (signed-in editors) | 30 requests / minute / account |

Hit a limit and you'll get `429 Too Many Requests` with a `Retry-After` header. Back off and retry. The numbers above may be adjusted at runtime to protect the service; `GET /v1/rate-limits` always returns the limits currently in force.

There are no API keys. If you're building a bot, a site, or a large-scale tool and the default limits aren't enough, reach out - higher limits are usually fine, we just want to know about the traffic.

## Attribution (encouraged, not required)

If you ship something useful built on this API, a link back to `https://miracleparade.com` somewhere visible helps other players find the data and keeps the ecosystem visible.

## No warranty, no SLA

The API is offered as-is:

- No uptime guarantees.
- No guarantees the data is complete, correct, or up-to-date.
- No guarantees the response schema won't change between game patches.

Changes to the wiki's content are tracked at `/changelog`, but not every breaking change is backwards-compatible.

## Game data ownership

Neighbor, creature, furniture, recipe, and all other Petit Planet game data belongs to **HoYoverse**. This project serves it as a community reference under fair-use / educational terms. If you build something with it, do not use the data to recompile, repackage, or redistribute the game itself, or in any way that competes with HoYoverse's own commercial interests. Do not present the data as official.

## Abuse

Scraper traffic that bypasses rate limits or otherwise degrades service quality for other users will be blocked without notice.

## Contact

- Bugs and higher-limit requests: [GitHub issues](https://github.com/ptrlrd/miracle-parade/issues)
