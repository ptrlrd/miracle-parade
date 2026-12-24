import threading
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Dataset, Entity
from app.serialize import public_condition
from app.services import dishes
from app.services import news as news_service
from app.services.code_feed import MEMORY as CODE_FEED_MEMORY
from app.services.search_text import plain_query

DEFAULT_LOCALE = "eng"
PRIVATE_DATASETS = frozenset({CODE_FEED_MEMORY, news_service.SYNC_MEMORY, "vignettes-held"})
MAX_HITS = 8

DATA_INDEX_PATH = "/systems"

RETIRED_TABLE_PATHS = {
    "flower-breeding": "/tools/flower-breeding",
    "redeem-codes": "/redeemable-codes",
    "minicorner-tags": "/minicorner",
    "outfit-sets": "/outfit-sets",
    "greenmarket-crops": "/greennote#gn-selling",
    "bond-levels": "/neighbors#bond-levels",
    "friendship": "/neighbors#friendship",
    "letters": "/neighbors#letters",
    "luca-fruits": "/neighbors#luca-fruits",
    "neighbor-homes": "/neighbors#homi-decor",
    "neighbor-keepsakes": "/neighbors#keepsakes",
    "neighbor-planner": "/neighbors#planner",
    "neighbor-requests": "/neighbors#requests",
    "neighbor-routines": "/neighbors#routines",
    "neighbor-services": "/neighbors#services",
    "neighbor-stories": "/neighbors#stories",
    "quests": "/memos",
    "reactions": "/neighbors#reactions",
    "traffic-quiz": "/neighbors/harpeno#data-traffic-quiz",
    "icons": "/images#icons",
    "furniture-sets": "/furniture-sets",
    "catching": "/gallery#how-catching-works",
    "creature-sizes": "/gallery#creature-sizes",
    "creature-trivia": "/gallery/trivia",
    "omni-gallery": "/gallery#omni-gallery",
    "omnidex": "/gallery#omnidex-ranks",
    "drops": "/gallery#drops",
    "crop-grades": "/greennote#crops",
    "farming": "/greennote#grades",
    "growth-stages": "/greennote#stages",
    "hair-dye": "/tools/flower-breeding#hair-dye",
    "events": "/calendar#events",
    "luca-arbor": "/tools/luca-arbor-planner#luca-arbor-nodes",
    "furniture-dyeing": "/furniture#dyeing",
    "home-rating": "/guides/home-rating#home-rating-data",
    "upgrades": "/guides/house-upgrades#upgrades-data",
    "vignettes": "/vignettes",
    "ranks-and-collectibles": "/minicorner#ranks",
    "achievements": "/achievements",
    "titles": "/achievements#titles",
    "daily-tasks": "/dailies#footprints",
    "weather": "/guides/weather-and-snow#weather-data",
    "cooking": "/recipes",
    "shops": "/shops",
    "currencies": "/currencies",
    "item-sources": "/items",
    "rhythm-game": "/beat-boogie",
    "islets": "/starsea",
    "galaxy-comparison": "/starsea#galaxy-comparison",
    "voyage-companions": "/neighbors#planner",
    "starsea-call-pools": "/starsea-call",
    "season-of-snowfall": "/guides/season-of-snowfall",
}

RETIRED_SECTION_PATHS = {
    "ranks-and-collectibles/stardash-delivery-skill": "/dailies#stardash",
    "ranks-and-collectibles/archiboo-colors": "/currencies#archiboos",
    "ranks-and-collectibles/archiboo-status": "/currencies#archiboos",
    "ranks-and-collectibles/ground-decals": "/furniture#ground-decals",
    "ranks-and-collectibles/tool-skins": "/items",
    "cooking/chef-levels": "/recipes#chef-levels",
    "cooking/proficiency": "/recipes#proficiency",
    "cooking/miracle-feasts": "/recipes#miracle-feasts",
    "cooking/miracle-feast-chance": "/recipes#miracle-feast-chance",
    "cooking/cookware": "/recipes#cookware",
    "cooking/meal-effects": "/recipes#meal-effects",
    "shops/glenn-outfits": "/shops/glenns-goods#glenn-outfits",
    "shops/glenn-tops": "/shops/glenns-goods#glenn-tops",
    "shops/glenn-bottoms": "/shops/glenns-goods#glenn-bottoms",
    "shops/glenn-footwear": "/shops/glenns-goods#glenn-footwear",
    "shops/glenn-socks": "/shops/glenns-goods#glenn-socks",
    "shops/glenn-accessories": "/shops/glenns-goods#glenn-accessories",
    "shops/glenn-hats": "/shops/glenns-goods#glenn-hats",
    "shops/glenn-furniture": "/shops/glenns-goods#glenn-furniture",
    "shops/glenn-home-goods": "/shops/glenns-goods#glenn-home-goods",
    "shops/glenn-flooring": "/shops/glenns-goods#glenn-flooring",
    "shops/glenn-walls": "/shops/glenns-goods#glenn-walls",
    "shops/glenn-dividers": "/shops/glenns-goods#glenn-dividers",
    "shops/glenn-fences": "/shops/glenns-goods#glenn-fences",
    "shops/glenn-garden-walls": "/shops/glenns-goods#glenn-garden-walls",
    "shops/glenn-paths": "/shops/glenns-goods#glenn-paths",
    "shops/glenn-themed-set": "/shops/glenns-goods#glenn-themed-set",
    "shops/glenn-supplies": "/shops/glenns-goods#glenn-supplies",
    "shops/glenn-offers": "/shops/glenns-goods#glenn-offers",
    "shops/glenn-flower-tree-seeds": "/shops/glenns-goods#glenn-flower-tree-seeds",
    "shops/glenn-crop-seeds-daily": "/shops/glenns-goods#glenn-crop-seeds-daily",
    "shops/glenn-crop-seeds": "/shops/glenns-goods#glenn-crop-seeds",
    "shops/glenn-inspo-boxes": "/shops/glenns-goods#glenn-inspo-boxes",
    "shops/loomix-starter-picks": "/shops/loomix-mart#loomix-starter-picks",
    "shops/loomix-featured-outfits": "/shops/loomix-mart#loomix-featured-outfits",
    "shops/loomix-tops": "/shops/loomix-mart#loomix-tops",
    "shops/loomix-bottoms": "/shops/loomix-mart#loomix-bottoms",
    "shops/loomix-hats": "/shops/loomix-mart#loomix-hats",
    "shops/loomix-footwear": "/shops/loomix-mart#loomix-footwear",
    "shops/loomix-socks-accessories": "/shops/loomix-mart#loomix-socks-accessories",
    "shops/loomix-hairstyles": "/shops/loomix-mart#loomix-hairstyles",
    "shops/loomix-eye-styles": "/shops/loomix-mart#loomix-eye-styles",
    "shops/loomix-inspo-cards": "/shops/loomix-mart#loomix-inspo-cards",
    "shops/loomix-umbrellas": "/shops/loomix-mart#loomix-umbrellas",
    "shops/loomix-trendy-picks": "/shops/loomix-mart#loomix-trendy-picks",
    "shops/loomix-stellar-paths": "/shops/loomix-mart#loomix-stellar-paths",
    "shops/loomix-event-starry-surprise": "/shops/loomix-mart#loomix-event-starry-surprise",
    "shops/loomix-star-anchor": "/shops/loomix-mart#loomix-star-anchor",
    "shops/prize-kiosk-81": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-81",
    "shops/prize-kiosk-82": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-82",
    "shops/prize-kiosk-83": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-83",
    "shops/prize-kiosk-84": "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-84",
    "shops/wardrobe": "/shops/neighbor-wardrobe#wardrobe",
    "shops/wardrobe-winter-banquet": "/shops/neighbor-wardrobe#wardrobe-winter-banquet",
    "rhythm-game/songs": "/beat-boogie#songs",
    "rhythm-game/ranks": "/beat-boogie#ranks",
    "rhythm-game/jelly-rewards": "/beat-boogie#jelly-rewards",
    "rhythm-game/limits": "/beat-boogie#limits",
    "rhythm-game/after-limit": "/beat-boogie#after-limit",
    "currencies/exchange": "/currencies/lucasprout#currency-exchange",
    "currencies/packs": "/currencies/starberry#currency-packs",
    "islets/hexia-h83": "/starsea#hexia-h83",
    "islets/season-of-snowfall-h84": "/starsea#season-of-snowfall-h84",
    "islets/taffeh-t31": "/starsea#taffeh-t31",
    "islets/encounters": "/starsea#encounters",
    "galaxy-comparison/planet-choice": "/starsea#planet-choice",
    "galaxy-comparison/starmap-neighbors": "/starsea#starmap-neighbors",
    "galaxy-comparison/planet-exclusive-creatures": "/starsea#planet-exclusive-creatures",
    "galaxy-comparison/islet-specialty-creatures": "/starsea#islet-specialty-creatures",
    "voyage-companions/skills": "/neighbors#planner",
    "starsea-call-pools/pool-10001": "/starsea-call#pool-10001",
    "starsea-call-pools/exchange-10001": "/starsea-call#exchange-10001",
    "starsea-call-pools/pool-10002": "/starsea-call#pool-10002",
    "starsea-call-pools/exchange-10002": "/starsea-call#exchange-10002",
    "starsea-call-pools/pool-10003": "/starsea-call#pool-10003",
    "starsea-call-pools/exchange-10003": "/starsea-call#exchange-10003",
    "starsea-call-pools/pool-10004": "/starsea-call#pool-10004",
    "starsea-call-pools/exchange-10004": "/starsea-call#exchange-10004",
    "starsea-call-pools/pool-10005": "/starsea-call#pool-10005",
    "starsea-call-pools/exchange-10005": "/starsea-call#exchange-10005",
    "starsea-call-pools/pool-10006": "/starsea-call#pool-10006",
    "starsea-call-pools/exchange-10006": "/starsea-call#exchange-10006",
    "season-of-snowfall/neighbor-keepsakes": "/guides/season-of-snowfall#neighbor-keepsakes",
    "season-of-snowfall/wonder-keepsakes": "/guides/season-of-snowfall#wonder-keepsakes",
    "season-of-snowfall/omnidex": "/guides/season-of-snowfall#omnidex",
    "season-of-snowfall/story": "/guides/season-of-snowfall#story",
    "season-of-snowfall/travel-pass": "/guides/season-of-snowfall#travel-pass",
}


def table_path(key: str, section: str | None = None) -> str:
    own = RETIRED_SECTION_PATHS.get(f"{key}/{section}") if section else None
    if own:
        return own
    retired = RETIRED_TABLE_PATHS.get(key)
    if retired:
        return retired
    return DATA_INDEX_PATH


def is_table(data: Any) -> bool:
    return isinstance(data, dict) and isinstance(data.get("sections"), list)


@dataclass(frozen=True)
class Table:
    key: str
    data: dict[str, Any]
    updated_at: datetime


@dataclass(frozen=True)
class Snapshot:
    version: tuple[Any, ...]
    tables: list[Table]
    mentions: dict[str, dict[tuple[int, int], list[dict[str, Any]]]]


_snapshot: Snapshot | None = None
_loading = threading.Lock()


def _refs(cell: Any) -> list[str]:
    if not isinstance(cell, list):
        return []
    return [item["ref"] for item in cell if isinstance(item, dict) and item.get("ref")]


def _version(session: Session) -> tuple[Any, ...]:
    tables = session.execute(select(func.count(Dataset.key), func.max(Dataset.updated_at))).one()
    entities = session.execute(select(func.count(Entity.id), func.max(Entity.updated_at))).one()
    return (*tables, *entities)


HELD_STATUS = "testMarked"


def without_held_rows(data: dict[str, Any]) -> dict[str, Any]:
    sections = data.get("sections", [])
    if not any(row.get("status") == HELD_STATUS for s in sections for row in s.get("rows", [])):
        return data
    return {
        **data,
        "sections": [
            {**s, "rows": [row for row in s.get("rows", []) if row.get("status") != HELD_STATUS]}
            for s in sections
        ],
    }


def _served(session: Session, key: str, data: dict[str, Any]) -> dict[str, Any]:
    data = without_held_rows(data)
    return dishes.priced_table(session, data) if key == dishes.COOKING_TABLE else data


def _named(cell: Any) -> list[str]:
    if not isinstance(cell, list):
        return []
    return [
        name
        for item in cell
        if isinstance(item, dict) and not item.get("ref")
        for name in [str((item.get("name") or {}).get(DEFAULT_LOCALE, "")).strip().lower()]
        if name
    ]


def _item_ids_by_name(session: Session) -> dict[str, str]:
    found: dict[str, list[tuple[str, str]]] = {}
    for key, kind, name in session.execute(
        select(Entity.key, Entity.kind, Entity.name).where(public_condition())
    ):
        english = str((name or {}).get(DEFAULT_LOCALE, "")).strip().lower()
        if english:
            found.setdefault(english, []).append((key, kind))
    return {
        english: owners[0][0]
        for english, owners in found.items()
        if len(owners) == 1 and owners[0][1] == "item"
    }


def _build(session: Session, version: tuple[Any, ...]) -> Snapshot:
    rows = session.scalars(select(Dataset).order_by(Dataset.key)).all()
    found = [
        Table(row.key, _served(session, row.key, row.data), row.updated_at)
        for row in rows
        if is_table(row.data) and row.key not in PRIVATE_DATASETS
    ]
    mentions: dict[str, dict[tuple[int, int], list[dict[str, Any]]]] = {}
    item_ids = _item_ids_by_name(session)
    for table_at, table in enumerate(found):
        for section_at, section in enumerate(table.data["sections"]):
            for row in section.get("rows", []):
                named = {ref for cell in row.values() for ref in _refs(cell)}
                named |= {
                    item_ids[name]
                    for cell in row.values()
                    for name in _named(cell)
                    if name in item_ids
                }
                for ref in named:
                    mentions.setdefault(ref, {}).setdefault((table_at, section_at), []).append(row)
    return Snapshot(version, found, mentions)


def snapshot(session: Session) -> Snapshot:
    global _snapshot
    version = _version(session)
    current = _snapshot
    if current is not None and current.version == version:
        return current
    with _loading:
        current = _snapshot
        if current is None or current.version != version:
            current = _snapshot = _build(session, version)
    return current


def tables(session: Session) -> list[Table]:
    return snapshot(session).tables


def table(session: Session, key: str) -> dict[str, Any] | None:
    return next((each.data for each in tables(session) if each.key == key), None)


def mentions(session: Session, entity_id: str) -> list[dict[str, Any]]:
    current = snapshot(session)
    out = []
    for (table_at, section_at), rows in sorted(current.mentions.get(entity_id, {}).items()):
        table = current.tables[table_at]
        section = table.data["sections"][section_at]
        out.append(
            {
                "key": table.key,
                "title": table.data.get("title", {}),
                "section": {
                    "id": section.get("id"),
                    "title": section.get("title", {}),
                    "columns": section.get("columns", []),
                },
                "rows": rows,
            }
        )
    return out


def _text(value: Any, locale: str) -> str:
    if isinstance(value, dict):
        return str(value.get(locale) or value.get(DEFAULT_LOCALE) or "")
    return ""


def _label(row: dict[str, Any], columns: list[dict[str, Any]], locale: str) -> str:
    for column in columns:
        cell = row.get(column.get("key"))
        if isinstance(cell, list) and cell and isinstance(cell[0], dict):
            return _text(cell[0].get("name"), locale)
        text = _text(cell, locale)
        if text:
            return text
    return ""


def search(
    session: Session, query: str, locale: str, limit: int = MAX_HITS
) -> list[dict[str, Any]]:
    q = plain_query(query).lower()
    if len(q) < 2:
        return []
    starts: list[dict[str, Any]] = []
    contains: list[dict[str, Any]] = []
    for table in tables(session):
        title = _text(table.data.get("title"), locale)
        if q in title.lower():
            starts.append(
                {
                    "key": table.key,
                    "href": table_path(table.key),
                    "name": title,
                    "description": _text(table.data.get("intro"), locale),
                }
            )
        seen: set[str] = set()
        for section in table.data["sections"]:
            columns = section.get("columns", [])
            for row in section.get("rows", []):
                label = _label(row, columns, locale)
                lowered = label.lower()
                if not label or q not in lowered or lowered in seen:
                    continue
                seen.add(lowered)
                hit = {
                    "key": table.key,
                    "href": table_path(table.key, section.get("id")),
                    "name": label,
                    "description": f"{title} · {_text(section.get('title'), locale)}",
                }
                (starts if lowered.startswith(q) else contains).append(hit)
    return (starts + contains)[:limit]
