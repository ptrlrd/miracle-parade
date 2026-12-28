from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from fastapi.responses import RedirectResponse, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import metrics
from app.config import get_settings
from app.db import get_session
from app.kinds import ENTITY_KINDS
from app.models import Dataset
from app.serialize import only_locales
from app.services import datatables, dishes, public, retrieval, where
from app.services import news as news_service
from app.services import social as social_service
from app.services import tags as tags_service
from app.services.search_text import TypedQuery
from app.services.table_paths import with_current_links

router = APIRouter(tags=["public"])

SITE_CHANGES = "site-changes"


def _locale(value: str | None) -> str:
    return value if value in get_settings().locale_list else public.DEFAULT_LOCALE


LANGS = Query(
    None,
    max_length=80,
    description="Locale codes, comma separated. Text fields then carry only these locales "
    "and `eng`, which makes responses much smaller.",
)


def _only(value: Any, langs: str | None) -> Any:
    if not langs:
        return value
    known = get_settings().locale_list
    wanted = [code for code in dict.fromkeys(langs.split(",")) if code in known]
    if public.DEFAULT_LOCALE not in wanted:
        wanted.append(public.DEFAULT_LOCALE)
    return only_locales(value, tuple(wanted), frozenset(known))


def _kind(kind: str) -> str:
    if kind not in ENTITY_KINDS:
        raise HTTPException(404, "Not found.")
    return kind


@router.get(
    "",
    summary="Index",
    description="What this API serves: the entry kinds, the locales, and where the docs are.",
)
def index() -> dict[str, Any]:
    return {
        "name": "Miracle Parade API",
        "version": "v1",
        "docs": "/docs",
        "kinds": list(ENTITY_KINDS),
        "locales": get_settings().locale_list,
        "datasets": ["calendar", "news", "official-posts", "starsea-call-schedule"],
        "news": "/v1/news",
        "officialPosts": "/v1/official-posts",
        "communitySections": "/v1/community-sections",
        "export": "/v1/export",
        "tags": "/v1/tags",
    }


@router.get(
    "/rate-limits",
    description="The rate limits currently in force. Limits are counted per endpoint.",
)
def rate_limits() -> dict[str, Any]:
    settings = get_settings()
    return {
        "per_endpoint": True,
        "limits": [
            {
                "endpoint": "any /v1 endpoint",
                "limit": settings.read_rate_limit_per_minute,
                "per": "minute",
                "counted_by": "address",
            },
            {
                "endpoint": "GET /v1/export",
                "limit": settings.export_rate_limit_per_hour,
                "per": "hour",
                "counted_by": "address",
            },
            {
                "endpoint": "new guide or entry",
                "limit": settings.create_rate_limit_per_minute,
                "per": "minute",
                "counted_by": "account",
            },
            {
                "endpoint": "any edit",
                "limit": settings.write_rate_limit_per_minute,
                "per": "minute",
                "counted_by": "account",
            },
        ],
    }


@router.get("/health")
def health(db: Session = Depends(get_session)) -> dict[str, str]:
    db.execute(text("select 1"))
    return {"status": "ok"}


@router.get(
    "/slugs",
    description="Every public detail URL per section, and old slugs that moved.",
)
def slugs(db: Session = Depends(get_session)) -> dict[str, Any]:
    return public.slug_index(db)


@router.get("/entities")
def entities(
    ids: str = Query("", max_length=8000),
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    keys = [x for x in ids.split(",") if x][:200]
    return _only(public.entities_by_keys(db, keys), langs)


@router.get(
    "/name-index",
    description="Every public entry's slug and its name in each language, in a compact form "
    "used to send a guessed address to the page it was meant for.",
    response_model=list[list[Any]],
)
def name_index(db: Session = Depends(get_session)) -> Response:
    return Response(public.name_index_body(db), media_type="application/json")


@router.get(
    "/search-index",
    description="Every public entry in one language, in a compact form meant for searching "
    "in the browser: name, English name when it differs, a short description and its art.",
    response_model=list[dict[str, Any]],
)
def search_index(lang: str | None = None, db: Session = Depends(get_session)) -> Response:
    return Response(public.search_index_body(db, _locale(lang)), media_type="application/json")


@router.get(
    "/icons",
    description="Every public picture on the CDN with its name: entry icons, plus currency "
    "and interface icons. `url` is the small WebP, `full` the larger PNG when there is one. "
    "Filter with `group` (an entry kind, `currency` or `ui`).",
)
def icons(
    lang: str | None = None,
    group: str | None = Query(None, max_length=40),
    db: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    return public.icons(db, _locale(lang), group)


@router.get(
    "/retrieve",
    description="The passages of the site that best match a question: entries, guide sections, "
    "data table rows, news and the calendar. Each has a title, the page path on the site, a short "
    "text and a score. An empty list means the site does not cover the question.",
)
def retrieve(
    q: Annotated[TypedQuery, Query(max_length=retrieval.QUESTION_MAX)] = "",
    lang: str | None = None,
    limit: int = Query(retrieval.MAX_CHUNKS, ge=1, le=12),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    found = retrieval.retrieve(db, q, _locale(lang), limit)
    return {
        "query": " ".join(q.split()),
        "chunks": [retrieval.chunk_payload(*hit) for hit in found],
    }


@router.get("/search")
def search(
    q: Annotated[TypedQuery, Query(max_length=80)] = "",
    lang: str | None = None,
    limit: int = Query(5, ge=1, le=20),
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    locale = _locale(lang)
    found = public.search(db, q, locale, per_group=limit)
    found["data"] = datatables.search(db, q, locale)
    found["total"] += len(found["data"])
    if q.strip():
        outcome = "hit" if found["total"] else "empty"
        metrics.search_queries.labels(lang=locale, outcome=outcome).inc()
    return _only(found, langs)


@router.get("/updates")
def updates(
    limit: int | None = Query(None, ge=1, le=500),
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    return _only(public.list_updates(db, limit), langs)


@router.get(
    "/tags",
    description="The tag dictionary: every color, material, style and category tag used by "
    "clothing, furniture and Neighbor gift tastes. Each has an `id` such as `color:white`, "
    "a `family` and an official `name` per locale. Entries refer to tags by `id`.",
)
def tags(langs: str | None = LANGS, db: Session = Depends(get_session)) -> list[dict[str, Any]]:
    return _only(tags_service.list_tags(db), langs)


@router.get(
    "/export",
    description="Every public entry of every kind in one response. Use this instead of "
    "paging through the lists when you want the whole data set.",
)
def export(db: Session = Depends(get_session)) -> dict[str, Any]:
    metrics.exports.inc()
    return {kind: public.list_entities(db, kind) for kind in ENTITY_KINDS}


@router.get(
    "/news",
    description="Every official announcement, newest first, one entry per official post. "
    "`since` (a date or date-time, as in `publishedAt`) returns only newer ones. Each entry "
    "has a stable `slug`, the cover picture in `image`, `hasBody` and `bodyLocales` for the "
    "official text (served by `/news/{id}`), and our own `summary`, `take`, `keyDates`, "
    "`rewards` and `related` when an editor has written them. `publishedUtc` is the "
    "publication time in UTC; `updatedAt` moves when the official text changes. A news "
    "page is meant to be indexed by search engines only once `take.eng` exists.",
)
def news(
    limit: int | None = Query(None, ge=1, le=200),
    since: str | None = Query(None, max_length=40),
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    return _only(news_service.list_news(db, limit, since), langs)


@router.get(
    "/news/{ref}",
    description="One official announcement by `slug`, old `id` or official id, with everything "
    "the list has plus `body`: the official text as clean HTML (paragraphs, headings from "
    "h3 down, lists, tables, links and pictures only) in the locale given by `lang`, or "
    "English when the post has no text in that locale. `body` is null when there is none. "
    "`image` and `sourceUrl` follow the same locale.",
)
def news_item(
    ref: str = Path(max_length=200),
    lang: str | None = None,
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
) -> Any:
    found = news_service.news_detail(db, ref, _locale(lang))
    if found is None:
        raise HTTPException(404, "Not found.")
    return _only(found, langs)


@router.get(
    "/official-posts",
    description="The newest posts of the game's official X account, newest first: a title, "
    "a short excerpt and a link to the post on X. Replies, reposts and quotes are left out.",
)
def official_posts(
    limit: int | None = Query(None, ge=1, le=60), db: Session = Depends(get_session)
) -> list[dict[str, Any]]:
    return social_service.list_posts(db, limit)


@router.get(
    "/community-sections",
    description="The sections started by contributors, oldest first: `slug`, `name` and "
    "`count`, the number of public pages in it. A section exists once it has one public "
    "page. List its pages with `/page?section={slug}`.",
)
def community_sections(db: Session = Depends(get_session)) -> list[dict[str, Any]]:
    return public.community_sections(db)


@router.get(
    "/datasets",
    description="Every data table: its key, title and row count. Fetch one at `/datasets/{key}`.",
)
def datasets(langs: str | None = LANGS, db: Session = Depends(get_session)) -> list[dict[str, Any]]:
    summaries = [
        {
            "key": table.key,
            "title": table.data.get("title", {}),
            "intro": table.data.get("intro", {}),
            "rows": sum(len(section.get("rows", [])) for section in table.data["sections"]),
            "updatedAt": table.updated_at.isoformat(),
        }
        for table in datatables.tables(db)
    ]
    return _only(summaries, langs)


@router.get(
    "/datasets/mentions/{entity_id}",
    description="The data table rows that name one entry, grouped by table and section.",
)
def dataset_mentions(
    entity_id: str, langs: str | None = LANGS, db: Session = Depends(get_session)
) -> list[dict[str, Any]]:
    return _only(datatables.mentions(db, entity_id), langs)


@router.get(
    "/datasets/{key}",
    response_model=None,
    description="A named set of game data that is not an entry list, such as `calendar`. In "
    "`cooking`, each row of the `dishes` section has `priceLow` and `priceHigh` instead of a "
    "single price: the sum of the sell prices of the cheapest and the priciest ingredients the "
    "site knows to fit, before the proficiency bonus. A Miracle Feast has its fixed price in "
    "both, and a bound is left out when it is not known.",
)
def dataset(key: str, langs: str | None = LANGS, db: Session = Depends(get_session)) -> Any:
    if key in datatables.PRIVATE_DATASETS:
        raise HTTPException(404, "Not found.")
    if key == "news":
        return _only(news_service.list_news(db), langs)
    served = datatables.table(db, key)
    if served is not None:
        return _only(served, langs)
    row = db.get(Dataset, key)
    if row is None:
        raise HTTPException(404, "Not found.")
    data = with_current_links(row.data) if key == SITE_CHANGES else row.data
    return _only(data, langs)


@router.get("/{kind}")
def list_entities(
    kind: str,
    request: Request,
    q: Annotated[TypedQuery | None, Query(max_length=80)] = None,
    locale: str | None = None,
    category: str | None = Query(None, max_length=40),
    section: str | None = Query(
        None,
        max_length=40,
        description="For `page` only: the slug of one community section.",
    ),
    sort: Literal["default", "name"] = "default",
    limit: int | None = Query(None, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    metrics.list_views.labels(
        kind=metrics.kind_label(kind), surface=metrics.surface(request.url.path)
    ).inc()
    found = public.list_entities(
        db,
        _kind(kind),
        q=q,
        locale=_locale(locale),
        category=category,
        section=section,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    return _only(found, langs)


@router.get(
    "/{kind}/{slug}",
    response_model=None,
    description="One public entry by its slug. A cooked dish (`recipe` with an Ingredients row and "
    "no materials) also carries `dish`: `slots` (each with a localized `label`, the `grade` it "
    "needs, `rare` or `stellar` or null, `qty`, and `options`, one per ingredient the slot "
    "accepts, with `name`, `classKey`, `expandable`, `partial`, `count` and the cheapest `fits` "
    "as entries of `kind`, `id`, `slug`, `name`, `icon` and `sellPrice`), `related` (dishes "
    "sharing the most ingredients), `lovedBy` (neighbors), `cookware`, `source` (`type` is "
    "`chef` with `chefLevel`, `neighbor` with the `neighbor` entry, `obtained` with `text`, or "
    "`secret`), `sellPriceRange`, `sellPriceBonus` (the largest proficiency bonus, in percent), "
    "and `sellPrice` and `topSellPrice`, which are always null. The game prices a cooked dish "
    "by what goes into it: about the sum of its ingredients' sell prices, raised by the "
    "proficiency bonus. `sellPriceRange` has `min` (the cheapest fitting ingredients), `max` "
    "(the priciest) and `complete`. `max` is null when a slot has no known ingredient, and "
    "both are null when none has. `complete` is false when the site does not know every "
    "ingredient that fits, so the true range may be wider. `cheapest` and `dearest` name the "
    "ingredient that gives each end, one per slot, as `entry` and `qty`; both are empty while "
    "`max` is null. The range counts normal ingredients at the low end and nothing above Plump "
    "at the high end; `leavesOut` says whether a fitting ingredient is `cheaper` or `dearer` "
    "than that. `expandable` is false when the data "
    "does not say what fits; `partial` is true when only some of what fits is known. On "
    "`/datasets/cooking` the `dishes` rows carry `priceLow` and `priceHigh` in the same way, "
    "and a Miracle Feast keeps its fixed price in both. "
    "An `islet` with a map also carries `map`, `mapUp` and `spots`. `map` has `art` (a `light` and "
    "a `dark` SVG, as paths on https://cdn.miracleparade.com/), `size` in pixels, `world` (the "
    "edges of the drawing in world units), `pixelsPerUnit`, `surfaces`, `floors`, `levels`, "
    "`features` and `landmarks`. It may have `puzzleHelp`, how to solve the puzzle there in "
    "several languages, which gives the answer away. "
    "A place at `x`, `z` is drawn at `(x - minX) * pixelsPerUnit` from "
    "the left and `(maxZ - z) * pixelsPerUnit` from the top. `mapUp` says how far to turn the "
    "drawing clockwise around its center so that it matches the view in the game, in `degrees`, "
    "and whether that is `confirmed`. `map` may also have `tilted`, the same ground drawn at an "
    "angle: `art` and `art2x` (WebP, light and dark), `size` of the smaller one, and `ground`, "
    "the height of every square. The first of its `rows` starts at `minZ`, each row starts at "
    "`minX`, and a number repeats the letter after it: `a` is the first of `heights`, `b` the "
    "second, and a dot is no ground. A place at `x`, `z` on ground of height `y` is drawn at "
    "`left.x * x + left.z * z + left.at` of the width and "
    "`top.x * x + top.y * y + top.z * z + top.at` of the height. Higher ground hides it when "
    "it reaches the line that moves by `sight.x` and `sight.z` for every unit it climbs. "
    "Each of `spots` has an `id`, a `type` (`star`, `chest`, "
    "`puzzle` or `neighbor`), `x`, `z` and `sure`, which is false when nobody has confirmed it. It "
    "may have a `note` in several languages, the `tiers` it was seen on (left out when that is "
    "not recorded), the day it was `seenOn` and a `picture`, also a path on the CDN. `spoiler` is "
    "true when the place gives away the answer to the puzzle there, so ask before showing it.",
)
def get_entity(
    kind: str,
    slug: str,
    request: Request,
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
):
    entity = public.get_entity(db, _kind(kind), slug)
    if entity is not None:
        entity = dishes.with_derived_cooks(db, entity)
    if entity is not None:
        metrics.entity_views.labels(kind=kind, surface=metrics.surface(request.url.path)).inc()
    if entity is None:
        moved = public.moved_slug(db, kind, slug)
        if moved:
            base = request.url.path.rsplit("/", 1)[0]
            query = f"?{request.url.query}" if request.url.query else ""
            return RedirectResponse(f"{base}/{moved}{query}", status_code=301)
        raise HTTPException(404, "Not found.")
    dish = dishes.details(db, entity)
    if dish is not None:
        entity = {**entity, "dish": dish}
    return _only(entity, langs)


@router.get("/{kind}/{entity_id}/backlinks")
def backlinks(
    kind: str, entity_id: str, langs: str | None = LANGS, db: Session = Depends(get_session)
) -> list[dict[str, Any]]:
    return _only(public.backlinks(db, _kind(kind), entity_id), langs)


@router.get(
    "/{kind}/{entity_id}/siblings",
    description="The entry before and the entry after this one in its list, as `prev` and `next` "
    "(null at either end). Neighbors and non-player characters are listed apart.",
)
def siblings(
    kind: str, entity_id: str, langs: str | None = LANGS, db: Session = Depends(get_session)
) -> dict[str, Any]:
    return _only(public.siblings(db, _kind(kind), entity_id), langs)


@router.get(
    "/{kind}/{entity_id}/where",
    description="Where a tree, wood, ore or other gathered thing comes from, by id or slug. "
    "`droppedBy` lists the trees to chop or the deposits to mine for it, each with its "
    "`method` (`chop` or `mine`), "
    "`chance` in percent (null when it is not known), `times` (how often a deposit drops) and its "
    "own `places`, `planets` and `status`; a deposit has no page, so its `ref` is null. `drops` is "
    "what chopping this tree gives, its main wood first. `places` are the Starsea islets the game "
    "previews it on, in zone order, with `zone`, `unlock` and `mapPath`, the page of the site that "
    "shows the islet on the zone map; a wood carries the islets of its trees. An islet missing "
    "here is not proof that the thing never appears on it. `planets` are home planets. `status` "
    "is `islets`, `planet`, `islets-unnamed` (it grows on Starsea islets, but which ones is not "
    "known yet) or `unknown`. `mapPath` opens the map on the first islet, or is null.",
)
def where_found(
    kind: str,
    entity_id: str,
    request: Request,
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
):
    found = where.details(db, _kind(kind), entity_id)
    if found is None:
        moved = public.moved_slug(db, kind, entity_id)
        if moved:
            base = request.url.path.rsplit("/", 2)[0]
            query = f"?{request.url.query}" if request.url.query else ""
            return RedirectResponse(f"{base}/{moved}/where{query}", status_code=301)
        raise HTTPException(404, "Not found.")
    return _only(found, langs)
