import json
import logging
import threading
import time
from collections.abc import Callable
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Entity, User
from app.serialize import public_condition
from app.services import market, studio_look
from app.services.editing import NotFound, ServiceError

logger = logging.getLogger("miracleparade.uid_import")

LOOKUPS_PER_MINUTE = 6
LOOKUPS_PER_HOUR = 40
KEY_LOOKUPS_PER_MINUTE = 30
ANONYMOUS_LOOKUPS_PER_MINUTE = 3
ANONYMOUS_LOOKUPS_PER_HOUR = 12
ANONYMOUS_LOOKUPS_PER_DAY = 30
ANONYMOUS_LOOKUPS_PER_DAY_TOTAL = 1000
HOUR_SECONDS = 3600
DAY_SECONDS = 86400
CACHE_MIN_SECONDS = 60
CACHE_MAX_SECONDS = 3600
CACHE_ENTRIES_MAX = 1000
NAME_MAX = 80
TAG_MAX = 64
BODY_MAX_BYTES = 1_000_000
LIST_MAX = 32
UPSTREAM_SLOTS = 4
REGION_MAX = 16
INT_MAX = 2**53
DEADLINE_SECONDS = 10.0
UPSTREAM_FAILURE_SECONDS = 5
NEIGHBOR_ID_KEYS = ("npc_id", "npc_config_id", "config_id", "id")
REGIONS = {
    "america": "america",
    "na": "america",
    "usa": "america",
    "us": "america",
    "europe": "europe",
    "eu": "europe",
    "asia": "asia",
    "tw": "tw",
    "thm": "tw",
    "taiwan": "tw",
}


class UidImportOff(ServiceError):
    status = 503


class UidImportUnavailable(ServiceError):
    status = 502


class UidImportSlow(ServiceError):
    status = 504


class _Flight:
    def __init__(self) -> None:
        self.done = threading.Event()
        self.value: dict[str, Any] | None = None
        self.error: ServiceError | None = None


_cache: dict[str, tuple[float, Any]] = {}
_cache_lock = threading.Lock()
_flights: dict[str, _Flight] = {}
_upstream_slots = threading.BoundedSemaphore(UPSTREAM_SLOTS)


def enabled() -> bool:
    return get_settings().uid_import_enabled


def reset_cache() -> None:
    with _cache_lock:
        _cache.clear()


def _whole(value: Any) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or abs(value) >= INT_MAX:
        return None
    return value


def _items(value: Any) -> list[Any]:
    return value[:LIST_MAX] if isinstance(value, list) else []


def _fields(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _text(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    return "".join(ch for ch in value[: NAME_MAX * 4] if ch.isprintable()).strip()[:NAME_MAX]


def _neighbor_id(entry: Any) -> int | None:
    if (number := _whole(entry)) is not None:
        return number
    found = _fields(entry)
    for key in NEIGHBOR_ID_KEYS:
        if (number := _whole(found.get(key))) is not None:
            return number
    return None


def _region(raw: Any) -> str | None:
    region = raw.get("region") if isinstance(raw, dict) else None
    return region if isinstance(region, str) and len(region) <= REGION_MAX else None


def reduce(raw: Any) -> dict[str, Any]:
    body = _fields(raw)
    info = _fields(body.get("player_info"))
    limbs = [
        number
        for limb in _items(info.get("social_limbs_data"))
        if (number := _whole(_fields(limb).get("config_id"))) and number > 0
    ]
    styles = []
    for attribute in _items(_fields(info.get("appearance_attrib_data")).get("equiped_attrib_list")):
        number = _whole(_fields(_fields(attribute).get("style_info")).get("style_id"))
        if number and number > 0:
            styles.append(number)
    crops = []
    for shelf in _items(_fields(info.get("crop_market_info")).get("crop_on_shelf_list")):
        tag, multiplier = (
            _fields(shelf).get("crop_tag"),
            _whole(_fields(shelf).get("price_multiplier")),
        )
        if isinstance(tag, str) and 0 < len(tag) <= TAG_MAX and multiplier and multiplier > 0:
            crops.append((tag, multiplier))
    stall = []
    for slot in _items(_fields(info.get("stall_info")).get("slot_info_list")):
        found = _fields(slot)
        item = _whole(found.get("item_config_id"))
        if item and item > 0:
            stall.append((item, _whole(found.get("unit_price"))))
    neighbors = [
        number
        for entry in _items(info.get("social_most_favor_npc_list"))
        if (number := _neighbor_id(entry)) is not None and number > 0
    ]
    return {
        "region": _region(raw),
        "name": _text(info.get("nickname")),
        "planet": _text(info.get("main_land_name")),
        "neighbors": list(dict.fromkeys(neighbors)),
        "pieces": list(dict.fromkeys([*(limb for limb in limbs if limb not in styles), *styles])),
        "styleOnly": [number for number in dict.fromkeys(styles) if number not in limbs],
        "cropsOpen": info.get("is_crop_market_open") is True,
        "crops": crops,
        "stall": stall,
    }


def _cache_for(ttl: Any) -> int:
    seconds = _whole(ttl) or 0
    return min(max(seconds, CACHE_MIN_SECONDS), CACHE_MAX_SECONDS)


def _remember(uid: str, seconds: int, value: Any) -> None:
    now = time.monotonic()
    with _cache_lock:
        if len(_cache) >= CACHE_ENTRIES_MAX:
            for key in [key for key, (expires, _) in _cache.items() if expires <= now]:
                del _cache[key]
        while len(_cache) >= CACHE_ENTRIES_MAX:
            del _cache[min(_cache, key=lambda key: _cache[key][0])]
        _cache[uid] = (now + seconds, value)


def _remembered(uid: str) -> Any | None:
    with _cache_lock:
        entry = _cache.get(uid)
        if entry is None:
            return None
        if entry[0] <= time.monotonic():
            del _cache[uid]
            return None
        return entry[1]


def _download(uid: str) -> dict[str, Any]:
    settings = get_settings()
    if not _upstream_slots.acquire(timeout=settings.uid_import_timeout):
        raise UidImportSlow("The player lookup is busy. Try again in a minute.")
    try:
        with httpx.stream(
            "GET",
            f"{settings.uid_import_url}{uid}",
            headers={"user-agent": settings.uid_import_user_agent, "accept": "application/json"},
            timeout=settings.uid_import_timeout,
            follow_redirects=False,
        ) as response:
            if response.status_code in (400, 404):
                _remember(uid, CACHE_MIN_SECONDS, "missing")
                raise NotFound("No player has that UID.")
            if response.status_code == 429 or response.status_code >= 500:
                _remember(uid, UPSTREAM_FAILURE_SECONDS, "unavailable")
            if response.status_code != 200:
                logger.warning("upstream answered %s", response.status_code)
                raise UidImportUnavailable("The player lookup is not answering.")
            body = bytearray()
            deadline = time.monotonic() + DEADLINE_SECONDS
            for chunk in response.iter_bytes():
                body.extend(chunk)
                if time.monotonic() > deadline:
                    raise UidImportSlow("The player lookup took too long.")
                if len(body) > BODY_MAX_BYTES:
                    logger.warning("upstream body too large")
                    raise UidImportUnavailable("The player lookup sent something unreadable.")
    except httpx.TimeoutException as slow:
        logger.warning("upstream timed out")
        raise UidImportSlow("The player lookup took too long.") from slow
    except httpx.HTTPError as down:
        logger.warning("upstream failed: %s", down.__class__.__name__)
        raise UidImportUnavailable("The player lookup is not answering.") from down
    finally:
        _upstream_slots.release()
    try:
        raw = json.loads(bytes(body))
    except (ValueError, RecursionError) as wrong:
        raise UidImportUnavailable("The player lookup sent something unreadable.") from wrong
    if not isinstance(raw, dict) or not isinstance(raw.get("player_info"), dict):
        raise UidImportUnavailable("The player lookup sent something unreadable.")
    reduced = reduce(raw)
    _remember(uid, _cache_for(raw.get("ttl")), reduced)
    return reduced


def fetch(uid: str, on_lookup: Callable[[], None] | None = None) -> dict[str, Any]:
    cached = _remembered(uid)
    if cached == "missing":
        raise NotFound("No player has that UID.")
    if cached == "unavailable":
        raise UidImportUnavailable("The player lookup is not answering.")
    if cached is not None:
        return cached
    with _cache_lock:
        flight = _flights.get(uid)
        leader = flight is None
        if flight is None:
            flight = _flights[uid] = _Flight()
    if not leader:
        if not flight.done.wait(get_settings().uid_import_timeout * 2):
            raise UidImportSlow("The player lookup took too long.")
        if flight.error is not None:
            raise flight.error
        if flight.value is None:
            raise UidImportUnavailable("The player lookup is not answering.")
        return flight.value
    try:
        if on_lookup is not None:
            on_lookup()
        flight.value = _download(uid)
    except Exception as failure:
        flight.error = failure
        raise
    finally:
        with _cache_lock:
            _flights.pop(uid, None)
        flight.done.set()
    return flight.value


def region_server(region: Any) -> str | None:
    return REGIONS.get(region.strip().lower()) if isinstance(region, str) else None


def _public_keys(session: Session, keys: list[str]) -> set[str]:
    if not keys:
        return set()
    return set(session.scalars(select(Entity.key).where(Entity.key.in_(keys), public_condition())))


def _pictured_neighbors(session: Session, keys: list[str]) -> set[str]:
    if not keys:
        return set()
    rows = session.execute(
        select(Entity.key, Entity.icon).where(Entity.key.in_(keys), public_condition())
    )
    return {key for key, icon in rows if market.has_card_picture(icon)}


def crop_price(base: int, multiplier: int, low: int, high: int) -> int:
    return min(max((base * multiplier + 99) // 100, low), high)


def _crop_prices(
    session: Session, found: list[tuple[str, int]]
) -> tuple[list[dict[str, Any]], int]:
    if not found:
        return [], 0
    crops = market.public_market(session).crops
    by_name = {crop.name["chs"]: crop for crop in crops.values() if crop.name.get("chs")}
    tags = [tag for tag, _ in found if tag not in by_name]
    if tags:
        rows = session.execute(
            select(Entity.key, Entity.name["chs"].astext).where(
                Entity.kind == "crop", Entity.name["chs"].astext.in_(tags), public_condition()
            )
        ).all()
        by_entity = {crop.entity: crop for crop in crops.values() if crop.entity}
        for key, chs in rows:
            if key in by_entity:
                by_name.setdefault(chs, by_entity[key])
    priced: dict[str, int] = {}
    for tag, multiplier in found:
        crop = by_name.get(tag)
        if crop is None or crop.base is None or crop.key in priced:
            continue
        priced[crop.key] = crop_price(crop.base, multiplier, crop.low, crop.high)
    result = [{"id": key, "price": price} for key, price in priced.items()]
    return result[: market.MAX_CROPS], len(found) - len(result[: market.MAX_CROPS])


def _stall_items(
    session: Session, found: list[tuple[int, int | None]]
) -> tuple[list[dict[str, Any]], int]:
    if not found:
        return [], 0
    pool = market.shop_pool(session)
    by_number = {key.split(".", 1)[1]: key for key in pool if "." in key}
    wanted = {number: price for number, price in found if str(number) in by_number}
    keys = [by_number[str(number)] for number in wanted]
    public = _public_keys(session, keys)
    shop: list[dict[str, Any]] = []
    for number, price in wanted.items():
        key = by_number[str(number)]
        if key not in public or any(item["id"] == key for item in shop):
            continue
        ceiling = market.shop_price_ceiling(pool[key])
        fits = price is not None and 1 <= price <= ceiling
        shop.append({"id": key, "price": price if fits else None})
    shop = shop[: market.MAX_SHOP_ITEMS]
    return shop, len({number for number, _ in found}) - len(shop)


def preview(
    session: Session, uid: str, on_lookup: Callable[[], None] | None = None
) -> dict[str, Any]:
    reduced = fetch(uid, on_lookup)
    pieces = reduced["pieces"]
    shown = _public_keys(session, [f"clothing.{number}" for number in pieces])
    worn = [number for number in pieces if f"clothing.{number}" in shown]
    unnamed = [number for number in reduced["styleOnly"] if f"clothing.{number}" not in shown]
    friends = _pictured_neighbors(
        session, [f"neighbor.{number}" for number in reduced["neighbors"]]
    )
    neighbors = [
        f"neighbor.{number}" for number in reduced["neighbors"] if f"neighbor.{number}" in friends
    ]
    crops, crops_dropped = _crop_prices(session, reduced["crops"])
    shop, shop_dropped = _stall_items(session, reduced["stall"])
    return {
        "uid": uid,
        "server": region_server(reduced["region"]),
        "name": reduced["name"],
        "planet": reduced["planet"],
        "neighbors": neighbors,
        "look": {"pieces": worn},
        "market": {"open": reduced["cropsOpen"], "crops": crops, "shop": shop},
        "dropped": {
            "pieces": len(pieces) - len(worn) - len(unnamed),
            "neighbors": len(reduced["neighbors"]) - len(neighbors),
            "crops": crops_dropped,
            "shop": shop_dropped,
        },
    }


def account_for_discord(session: Session, discord_id: str) -> User:
    user = session.scalar(select(User).where(User.discord_id == discord_id, User.is_bot.is_(False)))
    if user is None:
        raise NotFound("No account for that Discord user.")
    return user


def look_for_uid(session: Session, uid: str, user: User) -> dict[str, Any]:
    studio = studio_look.manifest()
    found = preview(session, uid)
    session.refresh(user, with_for_update=True)
    saved = ((user.planet or {}).get("character")) or {}
    ids = found["look"]["pieces"]
    made = studio_look.look_from_ids(studio, ids, found["dropped"]["pieces"], saved)
    if made is None:
        return {
            "uid": uid,
            "look": None,
            "worn": 0,
            "left": len(ids) + found["dropped"]["pieces"],
            "overlap": 0,
            "replaced": False,
        }
    return {"uid": uid, **made}
