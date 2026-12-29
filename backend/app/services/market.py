import hashlib
import hmac
import logging
import re
import secrets
import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import and_, delete, func, literal_column, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import (
    AnonymousPassport,
    AnonymousPassportReport,
    BlueprintCreator,
    Dataset,
    Entity,
    MarketListing,
    MarketObservation,
    MarketReport,
    PlanetKeep,
    PlanetScan,
    User,
)
from app.security import new_device_key, sha256
from app.seller_budget import SellerBudget
from app.serialize import only_locales, public_condition
from app.services import activities, datatables, glenns_goods, market_feed, uploads
from app.services.board_cache import BoardCache
from app.services.editing import (
    SCOPE_MARKET,
    Actor,
    Conflict,
    Forbidden,
    Invalid,
    NotFound,
)
from app.services.friends import NAME_MAX, SERVERS, clean_star_code, clean_text
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.market")

LISTING_HOURS = 24
PASSPORT_LOOKUPS_PER_MINUTE = 240
SERVER_UTC_OFFSET = {"america": -5, "europe": 1, "asia": 8, "tw": 8}
RESET_LOCAL_HOURS = (6,)
PRICE_CHANGE_LOCAL_HOURS = (12, 20)
MAX_CROPS = 60
MAX_SHOP_ITEMS = 40
SHOP_PRICE_MAX = 9_999_999
SHOP_PRICE_FACTOR = 2
LIST_LIMIT = 100
PASSPORT_FRIENDS = 3
SCAN_LIMIT = 2000
CROP_OFFERS = 10
SHOP_OFFERS = 25
SHOP_LIMIT = 100
SHOP_LIMIT_MAX = 2000
OFFERS_PAGE = 25
OFFERS_PAGE_MAX = 200
BOARD_KEPT_FOR = timedelta(minutes=5)
SAVES_PER_MINUTE = 5
ANONYMOUS_SAVES_PER_DAY = 30
ANONYMOUS_NEW_PER_DAY = 5
BOT_SAVES_PER_MINUTE = 120
DAY_SECONDS = 86400
HOUR_SECONDS = 3600
PHOTOS_PER_HOUR = 10
SCAN_WINDOW_SECONDS = 600
SCANS_PER_WINDOW = 6
SCANS_PER_HOUR = 20
BOT_SCANS_PER_MINUTE = 120
TOKEN_MAX = 200

CROP_TABLE = "greenmarket-crops"
CROP_KEY = re.compile(r"[a-z0-9][a-z0-9-]{0,39}")
CALENDAR_KEY = "calendar"
SHOP_TABLE = "shops"
SHOP_SECTION_PREFIX = "glenn-"
SHOP_OFFERS_SECTION = "glenn-offers"
ALWAYS_STOCKED = "always in stock"
SHELF_PREFIX = re.compile(r"^[^:：]*[:：]\s*")
SHELF_WORD = re.compile(r"^\(?[A-Z][a-z]+\)?$")
PER_DAY = re.compile(r"(\d+)\s+a day", re.IGNORECASE)
ICON_PREFIX = "https://cdn.miracleparade.com/"
ICON_MAX = 300
HISTORY_KINDS = ("crop", "shop")
REPORT_REASONS = ("wrong_price", "wrong_items", "bad_code", "offensive_name", "bad_photo", "other")
REPORT_NOTE_MAX = 200
REPORTS_TO_HIDE = 3
REPORTS_PER_MINUTE = 5
REPORTS_PER_DAY = 20
REPORT_LIST_LIMIT = 200
REPORT_FEED_LIMIT = 50
REPORT_FEED_MAX = 100
REPORT_SOURCES = ("site", "bot")
SCANS_UNDER_WAY = ("waiting", "working")
DASHBOARD_RANGES = (7, 30, 0)
DASHBOARD_GOODS = 12
DASHBOARD_POINTS = 400
HISTORY_LIMIT = 1000
HISTORY_MAX = 5000
HISTORY_WINDOWS = 2000


@dataclass(frozen=True)
class Owner:
    user_id: uuid.UUID | None = None
    token_hash: str | None = None
    ref_hash: str | None = None

    @property
    def kind(self) -> str:
        if self.user_id is not None:
            return "account"
        return "bot reference" if self.ref_hash is not None else "edit token"


@dataclass(frozen=True)
class Crop:
    key: str
    name: dict[str, str]
    base: int | None
    low: int
    high: int
    entity: str | None
    icon: str | None = None


@dataclass(frozen=True)
class Period:
    start: datetime
    end: datetime
    groups: tuple[tuple[str, ...], ...]


@dataclass(frozen=True)
class Shelf:
    id: str
    name: str
    per_day: int | None


@dataclass(frozen=True)
class MarketData:
    version: tuple[Any, ...]
    crops: dict[str, Crop]
    shop: dict[str, int | None]
    periods: tuple[Period, ...]
    shelves: dict[str, "Shelf"] = field(default_factory=dict)


@dataclass(frozen=True)
class CheckedListing:
    star_code: str
    server: str
    name: str
    crops: list[dict[str, Any]]
    shop: list[Any]


def account_owner(user_id: uuid.UUID) -> Owner:
    return Owner(user_id=user_id)


def token_owner(token: str | None) -> Owner | None:
    if not token or len(token) > TOKEN_MAX:
        return None
    return Owner(token_hash=sha256(token))


def reference_owner(owner_ref: str) -> Owner:
    secret = get_settings().secret_key.encode()
    digest = hmac.new(secret, f"market:{owner_ref}".encode(), hashlib.sha256).hexdigest()
    return Owner(ref_hash=digest)


def new_token_owner() -> tuple[str, Owner]:
    token = new_device_key()
    return token, Owner(token_hash=sha256(token))


def require_market_bot(actor: Actor) -> None:
    if not actor.is_bot or SCOPE_MARKET not in actor.scopes:
        raise Forbidden("This API key lacks the market:write scope.")


def _turns(server: str, local_hours: tuple[int, ...], now: datetime) -> list[datetime]:
    offset = timedelta(hours=SERVER_UTC_OFFSET[server])
    midnight = (now.astimezone(UTC) + offset).replace(hour=0, minute=0, second=0, microsecond=0)
    return [
        midnight + timedelta(days=day, hours=hour) - offset
        for day in (-1, 0, 1)
        for hour in local_hours
    ]


def last_turn(server: str, local_hours: tuple[int, ...], now: datetime) -> datetime:
    return max(turn for turn in _turns(server, local_hours, now) if turn <= now)


def next_turn(server: str, local_hours: tuple[int, ...], now: datetime) -> datetime:
    return min(turn for turn in _turns(server, local_hours, now) if turn > now)


def last_reset(server: str, now: datetime | None = None) -> datetime:
    return last_turn(server, RESET_LOCAL_HOURS, now or datetime.now(UTC))


def last_price_change(server: str, now: datetime | None = None) -> datetime:
    return last_turn(server, PRICE_CHANGE_LOCAL_HOURS, now or datetime.now(UTC))


def _whole(value: Any) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) else None


def _own_icon(value: Any) -> str | None:
    if not isinstance(value, str) or len(value) > ICON_MAX or not value.startswith(ICON_PREFIX):
        return None
    return value if value.isprintable() and " " not in value else None


def _read_crop(row: dict[str, Any]) -> Crop | None:
    key, low, high = row.get("key"), _whole(row.get("min")), _whole(row.get("max"))
    cell = row.get("crop")
    named = cell[0] if isinstance(cell, list) and cell and isinstance(cell[0], dict) else {}
    name = named.get("name")
    if not isinstance(key, str) or not CROP_KEY.fullmatch(key):
        return None
    if not isinstance(name, dict) or not isinstance(name.get("eng"), str) or not name["eng"]:
        return None
    if low is None or high is None or not 0 < low <= high:
        return None
    ref = named.get("ref")
    return Crop(
        key,
        name,
        _whole(row.get("base")),
        low,
        high,
        ref if isinstance(ref, str) else None,
        _own_icon(row.get("icon")),
    )


def _read_crops(snapshot: datatables.Snapshot) -> dict[str, Crop]:
    table = next((each for each in snapshot.tables if each.key == CROP_TABLE), None)
    crops: dict[str, Crop] = {}
    for section in table.data["sections"] if table else []:
        for row in section.get("rows", []):
            crop = _read_crop(row) if isinstance(row, dict) else None
            if crop and crop.key not in crops:
                crops[crop.key] = crop
    return crops


def _local_time(value: Any) -> datetime | None:
    try:
        moment = datetime.fromisoformat(value) if isinstance(value, str) else None
    except ValueError:
        return None
    return moment.replace(tzinfo=None) if moment else None


def _read_periods(calendar: Any, crops: dict[str, Crop]) -> tuple[Period, ...]:
    by_source = {crop.name["chs"]: crop.key for crop in crops.values() if crop.name.get("chs")}
    by_english = {crop.name["eng"].strip().lower(): crop.key for crop in crops.values()}

    def key_of(name: Any) -> str | None:
        if not isinstance(name, dict):
            return None
        english = name.get("eng")
        return by_source.get(name.get("chs")) or (
            by_english.get(english.strip().lower()) if isinstance(english, str) else None
        )

    windows = calendar.get("market") if isinstance(calendar, dict) else None
    periods = []
    for window in windows if isinstance(windows, list) else []:
        if not isinstance(window, dict):
            continue
        start, end = _local_time(window.get("start")), _local_time(window.get("end"))
        if start is None or end is None:
            continue
        groups: list[tuple[str, ...]] = []
        listed = window.get("groups")
        for group in listed if isinstance(listed, list) else []:
            names = group.get("crops") if isinstance(group, dict) else None
            keys = tuple(
                dict.fromkeys(
                    key for key in map(key_of, names if isinstance(names, list) else []) if key
                )
            )
            if keys and keys not in groups:
                groups.append(keys)
        periods.append(Period(start, end, tuple(groups)))
    return tuple(periods)


_market_data: MarketData | None = None
_market_data_loading = threading.Lock()


def _always_stocked(row: dict[str, Any]) -> bool:
    restocks = row.get("restocks")
    text = restocks.get("eng") if isinstance(restocks, dict) else restocks
    return isinstance(text, str) and text.strip().lower().startswith(ALWAYS_STOCKED)


def _shelf_name(title: Any) -> str:
    english = title.get("eng") if isinstance(title, dict) else title
    text = english if isinstance(english, str) else ""
    shelf = SHELF_PREFIX.sub("", text) or text
    words = shelf.replace(" & ", " and ").split(" ")
    return " ".join(
        word.lower() if at > 0 and SHELF_WORD.match(word) else word for at, word in enumerate(words)
    )


def _shelf_per_day(rows: list[Any]) -> int | None:
    for row in rows:
        restocks = row.get("restocks") if isinstance(row, dict) else None
        text = restocks.get("eng") if isinstance(restocks, dict) else restocks
        found = PER_DAY.search(text) if isinstance(text, str) else None
        if found and int(found.group(1)) > 0:
            return int(found.group(1))
    return None


def _read_shop_pool(
    snapshot: datatables.Snapshot,
) -> tuple[dict[str, int | None], dict[str, Shelf]]:
    table = next((each for each in snapshot.tables if each.key == SHOP_TABLE), None)
    sections = [
        section
        for section in (table.data["sections"] if table else [])
        if str(section.get("id", "")).startswith(SHOP_SECTION_PREFIX)
    ]
    sections.sort(key=lambda section: section.get("id") == SHOP_OFFERS_SECTION)
    pool: dict[str, int | None] = {}
    shelves: dict[str, Shelf] = {}
    for section in sections:
        rows = section.get("rows", [])
        shelf = Shelf(str(section["id"]), _shelf_name(section.get("title")), _shelf_per_day(rows))
        for row in rows:
            if _always_stocked(row):
                continue
            price = row.get("price") if isinstance(row.get("price"), int) else None
            cell = row.get("item")
            for item in cell if isinstance(cell, list) else []:
                if isinstance(item, dict) and item.get("ref"):
                    pool.setdefault(item["ref"], price)
                    shelves.setdefault(item["ref"], shelf)
    return pool, shelves


def market_data(session: Session) -> MarketData:
    global _market_data
    snapshot = datatables.snapshot(session)
    current = _market_data
    if current is not None and current.version == snapshot.version:
        return current
    with _market_data_loading:
        current = _market_data
        if current is None or current.version != snapshot.version:
            crops = _read_crops(snapshot)
            calendar = session.get(Dataset, CALENDAR_KEY)
            pool, shelves = _read_shop_pool(snapshot)
            current = _market_data = MarketData(
                snapshot.version,
                crops,
                pool,
                _read_periods(calendar.data if calendar else None, crops),
                shelves,
            )
    return current


def shop_pool(session: Session) -> dict[str, int | None]:
    return market_data(session).shop


def wanted_groups(data: MarketData, server: str, now: datetime | None = None) -> list[list[str]]:
    now = now or datetime.now(UTC)
    local = (now.astimezone(UTC) + timedelta(hours=SERVER_UTC_OFFSET[server])).replace(tzinfo=None)
    for period in data.periods:
        if period.start <= local <= period.end:
            return [list(group) for group in period.groups]
    return []


def _public_entities(session: Session, keys: set[str]) -> dict[str, Entity]:
    if not keys:
        return {}
    rows = session.scalars(select(Entity).where(Entity.key.in_(keys), public_condition()))
    return {entity.key: entity for entity in rows}


def _crop_entity(entities: dict[str, Entity], crop: Crop) -> dict[str, Any] | None:
    entity = entities.get(crop.entity) if crop.entity else None
    if entity is None:
        return None
    described: dict[str, Any] = {"id": entity.key, "kind": entity.kind, "slug": entity.slug or ""}
    if entity.icon:
        described["icon"] = entity.icon
    return described


def _crop_payload(entities: dict[str, Entity], crop: Crop) -> dict[str, Any]:
    entity = _crop_entity(entities, crop)
    return {
        "id": crop.key,
        "name": crop.name,
        "entity": entity,
        "icon": (entity or {}).get("icon") or crop.icon,
        "base": crop.base,
        "min": crop.low,
        "max": crop.high,
    }


def _crop_entities(session: Session, crops: list[Crop]) -> dict[str, Entity]:
    return _public_entities(session, {crop.entity for crop in crops if crop.entity})


def _shop_payload(data: MarketData, key: str, price: int | None) -> dict[str, Any]:
    described: dict[str, Any] = {"id": key, "price": price}
    shelf = data.shelves.get(key)
    if shelf is not None:
        described["shelf"] = {"id": shelf.id, "name": shelf.name}
        if shelf.per_day:
            described["perDay"] = shelf.per_day
    return described


def catalog(session: Session) -> dict[str, Any]:
    data = market_data(session)
    sold = _public_entities(session, set(data.shop))
    crops = list(data.crops.values())
    entities = _crop_entities(session, crops)
    return {
        "crops": [_crop_payload(entities, crop) for crop in crops],
        "shop": [
            _shop_payload(data, key, price) for key, price in data.shop.items() if key in sold
        ],
        "limits": {"crops": MAX_CROPS, "shop": MAX_SHOP_ITEMS, "hours": LISTING_HOURS},
        "servers": {
            server: {
                "utcOffset": offset,
                "resetHours": list(RESET_LOCAL_HOURS),
                "priceChangeHours": list(PRICE_CHANGE_LOCAL_HOURS),
                "wanted": wanted_groups(data, server),
            }
            for server, offset in SERVER_UTC_OFFSET.items()
        },
    }


def _price_fits(crop: Crop, price: int, stored: dict[str, int]) -> bool:
    return crop.low <= price <= crop.high or stored.get(crop.key) == price


def _checked_crops(
    session: Session, crops: list[tuple[str, int]], stored: dict[str, int] | None = None
) -> list[dict[str, Any]]:
    if len(crops) > MAX_CROPS:
        raise Invalid(f"A listing can have up to {MAX_CROPS} crop prices.")
    keys = [key for key, _price in crops]
    if len(set(keys)) != len(keys):
        raise Invalid("Each crop can be listed once.")
    known = market_data(session).crops
    checked = []
    for key, price in crops:
        crop = known.get(key)
        if crop is None:
            raise Invalid(f"'{key}' is not a crop the Greenmarket buys.")
        if not _price_fits(crop, price, stored or {}):
            raise Invalid(
                f"The Greenmarket pays {crop.low} to {crop.high} for {crop.name['eng']}, "
                f"not {price}."
            )
        checked.append({"id": key, "price": price})
    return checked


def shop_price_ceiling(catalog_price: int | None) -> int:
    return catalog_price * SHOP_PRICE_FACTOR if catalog_price else SHOP_PRICE_MAX


def _checked_shop(session: Session, shop: list[tuple[str, int | None]]) -> list[Any]:
    if len(shop) > MAX_SHOP_ITEMS:
        raise Invalid(f"A listing can have up to {MAX_SHOP_ITEMS} shop items.")
    keys = [key for key, _price in shop]
    if len(set(keys)) != len(keys):
        raise Invalid("Each shop item can be listed once.")
    pool = shop_pool(session)
    sold = _public_entities(session, {key for key in keys if key in pool})
    checked: list[Any] = []
    for key, price in shop:
        if key not in sold:
            raise Invalid(f"'{key}' is not in the daily stock of Glenn's Goods.")
        if price is None:
            checked.append(key)
            continue
        ceiling = shop_price_ceiling(pool[key])
        if not 1 <= price <= ceiling:
            name = (sold[key].name or {}).get("eng") or key
            raise Invalid(f"The price for {name} must be between 1 and {ceiling}, not {price}.")
        checked.append({"id": key, "price": price})
    return checked


def _stock(listing: MarketListing) -> list[tuple[str, int | None]]:
    stock: list[tuple[str, int | None]] = []
    for entry in listing.shop or []:
        if isinstance(entry, str):
            stock.append((entry, None))
        elif isinstance(entry, dict) and isinstance(entry.get("id"), str):
            stock.append((entry["id"], _whole(entry.get("price"))))
    return stock


def _series(words: list[str]) -> str:
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def _require_wanted(data: MarketData, server: str, crops: list[dict[str, Any]]) -> None:
    groups = wanted_groups(data, server)
    listed = {crop["id"] for crop in crops}
    if not groups or any(listed.issuperset(group) for group in groups):
        return

    def names(keys: list[str]) -> str:
        return _series([data.crops[key].name["eng"] for key in keys])

    closest = max(groups, key=lambda group: len(listed.intersection(group)))
    missing = [key for key in closest if key not in listed]
    wants = " or ".join(names(group) for group in groups)
    if not any(listed.intersection(group) for group in groups):
        raise Invalid(f"Add the prices for {wants}: every listing needs this week's market prices.")
    raise Invalid(f"Add the price for {names(missing)} too: this week's market wants {wants}.")


def check_listing(
    session: Session,
    *,
    star_code: str,
    server: str,
    name: str,
    crops: list[tuple[str, int]],
    shop: list[tuple[str, int | None]],
    stored_star_code: str | None = None,
    stored_prices: dict[str, int] | None = None,
    prices_from_scan: bool = False,
) -> CheckedListing:
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    checked = CheckedListing(
        star_code=clean_star_code(star_code, server, stored_star_code),
        server=server,
        name=clean_text(name, NAME_MAX, "name"),
        crops=_checked_crops(session, crops, stored_prices),
        shop=_checked_shop(session, shop),
    )
    if not prices_from_scan:
        _require_wanted(market_data(session), server, checked.crops)
    if not checked.crops and not checked.shop:
        raise Invalid("Add at least one crop price or shop item.")
    return checked


def owned_by(owner: Owner, table: Any = MarketListing) -> Any:
    if owner.user_id is not None:
        return table.user_id == owner.user_id
    if owner.ref_hash is not None:
        return table.owner_ref_hash == owner.ref_hash
    return table.token_hash == owner.token_hash


def owner_columns(owner: Owner) -> dict[str, Any]:
    return {
        "user_id": owner.user_id,
        "token_hash": owner.token_hash,
        "owner_ref_hash": owner.ref_hash,
    }


def owner_of(row: Any) -> Owner:
    return Owner(row.user_id, row.token_hash, row.owner_ref_hash)


def find_listing(session: Session, owner: Owner, *, lock: bool = False) -> MarketListing | None:
    query = select(MarketListing).where(owned_by(owner))
    return session.scalar(query.with_for_update() if lock else query)


def live_listing(session: Session, owners: list[Owner]) -> MarketListing | None:
    now = datetime.now(UTC)
    for owner in owners:
        listing = find_listing(session, owner)
        if listing is not None and listing.expires_at > now:
            return listing
    return None


def linked_account(session: Session, owner_ref: str) -> uuid.UUID | None:
    return session.scalar(
        select(User.id).where(User.discord_id == owner_ref, User.is_bot.is_(False))
    )


def _writable_listing(session: Session, owner: Owner, now: datetime) -> MarketListing:
    session.execute(delete(MarketListing).where(MarketListing.expires_at <= now))
    listing = find_listing(session, owner, lock=True)
    if listing is None:
        listing = MarketListing(id=uuid.uuid4(), **owner_columns(owner))
        session.add(listing)
    return listing


def store_listing(
    session: Session,
    owner: Owner,
    checked: CheckedListing,
    linked_user_id: uuid.UUID | None = None,
    prices_from_scan: bool = False,
) -> MarketListing:
    now = datetime.now(UTC)
    listing = _writable_listing(session, owner, now)
    listing.star_code = checked.star_code
    listing.server = checked.server
    listing.name = checked.name
    listing.crops = checked.crops
    listing.shop = checked.shop
    listing.shop_saved_at = None
    if not prices_from_scan:
        listing.scanned_at = None
        listing.crops_until = None
        listing.stock_until = None
        listing.stock_count = None
    if owner.ref_hash is not None:
        listing.linked_user_id = linked_user_id
    listing.saved_at = now
    listing.expires_at = now + timedelta(hours=LISTING_HOURS)
    session.flush()
    _record_history(session, listing)
    return listing


def scan_end(
    server: str, local_hours: tuple[int, ...], partner_end: datetime | None, now: datetime
) -> datetime:
    ours = next_turn(server, local_hours, now)
    return min(ours, partner_end) if partner_end is not None else ours


def _crop_finder(known: dict[str, Crop]) -> Callable[[int, str], Crop | None]:
    by_number = {
        crop.entity.split(".", 1)[1]: crop
        for crop in known.values()
        if crop.entity and "." in crop.entity
    }
    by_name = {crop.name["eng"].strip().lower(): crop for crop in known.values()}
    return lambda number, name: by_number.get(str(number)) or by_name.get(name.lower())


def scanned_crops(
    session: Session, found: tuple[glenns_goods.ScannedCrop, ...]
) -> list[dict[str, Any]]:
    crop_of = _crop_finder(market_data(session).crops)
    priced: dict[str, int] = {}
    for scanned in found:
        crop = crop_of(scanned.number, scanned.name)
        price = glenns_goods.scanned_price(scanned.coin, scanned.multiplier)
        if crop is not None and price is not None and crop.key not in priced:
            priced[crop.key] = price
    return [{"id": key, "price": price} for key, price in priced.items()][:MAX_CROPS]


def store_scan(
    session: Session,
    owner: Owner,
    *,
    star_code: str,
    server: str,
    name: str,
    crops: list[dict[str, Any]],
    prices_until: datetime,
    stock_count: int | None,
    stock_until: datetime | None,
    linked_user_id: uuid.UUID | None = None,
) -> MarketListing:
    now = datetime.now(UTC)
    listing = _writable_listing(session, owner, now)
    same_planet = listing.star_code == star_code
    if same_planet and listing.shop and _shop_is_current(listing, now):
        listing.shop_saved_at = _shop_saved_at(listing)
    else:
        listing.shop = []
        listing.shop_saved_at = None
    listing.star_code = star_code
    listing.server = server
    listing.name = listing.name or name
    listing.crops = crops
    listing.scanned_at = now
    listing.crops_until = scan_end(server, PRICE_CHANGE_LOCAL_HOURS, prices_until, now)
    listing.stock_until = scan_end(server, RESET_LOCAL_HOURS, stock_until, now)
    listing.stock_count = stock_count
    if owner.ref_hash is not None:
        listing.linked_user_id = linked_user_id
    listing.saved_at = now
    listing.expires_at = now + timedelta(hours=LISTING_HOURS)
    session.flush()
    return listing


def stored_prices(
    session: Session, listing: MarketListing | None, star_code: str
) -> dict[str, int]:
    if listing is None or listing.star_code != star_code.strip().upper():
        return {}
    current = _current_crops(listing, market_data(session).crops, datetime.now(UTC))
    return {crop["id"]: crop["price"] for crop in current}


def holds_scanned_prices(
    listing: MarketListing | None, stored: dict[str, int], crops: list[tuple[str, int]]
) -> bool:
    if listing is None or not stored or not _scan_is_current(listing, datetime.now(UTC)):
        return False
    return len(crops) == len(stored) and dict(crops) == stored


def planet_hash(server: str, star_code: str) -> str:
    secret = get_settings().secret_key.encode()
    return hmac.new(
        secret, f"market-planet:{server}:{star_code}".encode(), hashlib.sha256
    ).hexdigest()


def _record_history(session: Session, listing: MarketListing) -> None:
    server, seen = listing.server, listing.saved_at
    priced, stocked = last_price_change(server, seen), last_reset(server, seen)
    typed = [] if listing.scanned_at is not None else listing.crops
    sightings = [("crop", crop["id"], crop["price"], priced) for crop in typed]
    sightings += [("shop", key, price, stocked) for key, price in _stock(listing)]
    if not sightings:
        return
    planet = planet_hash(server, listing.star_code)
    rows = insert(MarketObservation).values(
        [
            {
                "id": uuid.uuid4(),
                "server": server,
                "kind": kind,
                "item": item,
                "price": price,
                "window_start": window,
                "planet_hash": planet,
                "observed_at": seen,
            }
            for kind, item, price, window in sightings
        ]
    )
    session.execute(
        rows.on_conflict_do_update(
            constraint="uq_market_history_sighting",
            set_={"price": rows.excluded.price, "observed_at": rows.excluded.observed_at},
        )
    )


def _forget_current_history(session: Session, server: str, star_code: str) -> None:
    now = datetime.now(UTC)
    current = or_(
        and_(
            MarketObservation.kind == "crop",
            MarketObservation.window_start == last_price_change(server, now),
        ),
        and_(
            MarketObservation.kind == "shop",
            MarketObservation.window_start == last_reset(server, now),
        ),
    )
    session.execute(
        delete(MarketObservation).where(
            MarketObservation.server == server,
            MarketObservation.planet_hash == planet_hash(server, star_code),
            current,
        )
    )


def history(
    session: Session,
    actor: Actor,
    *,
    server: str | None = None,
    kind: str | None = None,
    item: str | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    limit: int = HISTORY_LIMIT,
) -> dict[str, Any]:
    require_admin(actor)
    wanted = []
    if server:
        wanted.append(MarketObservation.server == server)
    if kind:
        wanted.append(MarketObservation.kind == kind)
    if item:
        wanted.append(MarketObservation.item == item)
    if since is not None:
        wanted.append(MarketObservation.observed_at >= since)
    if until is not None:
        wanted.append(MarketObservation.observed_at <= until)

    found = session.scalars(
        select(MarketObservation)
        .where(*wanted)
        .order_by(MarketObservation.observed_at.desc(), MarketObservation.id)
        .limit(limit + 1)
    ).all()
    median = func.percentile_cont(0.5).within_group(MarketObservation.price)
    windows = session.execute(
        select(
            MarketObservation.server,
            MarketObservation.item,
            MarketObservation.window_start,
            func.min(MarketObservation.price),
            median,
            func.max(MarketObservation.price),
            func.count(),
        )
        .where(*wanted, MarketObservation.kind == "crop")
        .group_by(MarketObservation.server, MarketObservation.item, MarketObservation.window_start)
        .order_by(
            MarketObservation.window_start.desc(), MarketObservation.server, MarketObservation.item
        )
        .limit(HISTORY_WINDOWS)
    ).all()
    return {
        "rows": [
            {
                "server": row.server,
                "kind": row.kind,
                "item": row.item,
                "price": row.price,
                "window": _stamp(row.window_start),
                "observedAt": _stamp(row.observed_at),
                "planet": row.planet_hash[:16],
            }
            for row in found[:limit]
        ],
        "limit": limit,
        "more": len(found) > limit,
        "cropWindows": [
            {
                "server": place,
                "item": crop,
                "window": _stamp(window),
                "min": low,
                "median": float(middle),
                "max": high,
                "planets": planets,
            }
            for place, crop, window, low, middle, high, planets in windows
        ],
    }


def _forget_scans(session: Session, owners: list[Owner]) -> None:
    session.execute(
        delete(PlanetKeep).where(or_(*(owned_by(owner, PlanetKeep) for owner in owners)))
    )
    session.execute(
        update(PlanetScan)
        .where(
            or_(*(owned_by(owner, PlanetScan) for owner in owners)),
            PlanetScan.state.in_(SCANS_UNDER_WAY),
        )
        .values(state="stopped", finished_at=datetime.now(UTC))
    )


def delete_listings(session: Session, owners: list[Owner]) -> None:
    if owners:
        session.execute(delete(MarketListing).where(or_(*(owned_by(owner) for owner in owners))))
        _forget_scans(session, owners)


def _stamp(moment: datetime) -> str:
    return moment.astimezone(UTC).isoformat()


def _shop_saved_at(listing: MarketListing) -> datetime:
    return listing.shop_saved_at or listing.saved_at


def _shop_is_current(listing: MarketListing, now: datetime) -> bool:
    return _shop_saved_at(listing) >= last_reset(listing.server, now)


def _scan_is_current(listing: MarketListing, now: datetime) -> bool:
    return listing.crops_until is not None and listing.crops_until > now


def _known_crops(crops: list[Any], known: dict[str, Crop]) -> list[dict[str, Any]]:
    return [
        {"id": crop["id"], "price": crop["price"]}
        for crop in crops
        if isinstance(crop, dict) and crop.get("id") in known and _whole(crop.get("price"))
    ]


def _fresh_crops(
    crops: list[Any], server: str, saved_at: datetime, known: dict[str, Crop], now: datetime
) -> list[dict[str, Any]]:
    if server not in SERVER_UTC_OFFSET or saved_at < last_price_change(server, now):
        return []
    return _known_crops(crops, known)


def _current_crops(
    listing: MarketListing, known: dict[str, Crop], now: datetime
) -> list[dict[str, Any]]:
    if listing.scanned_at is not None:
        return _known_crops(listing.crops, known) if _scan_is_current(listing, now) else []
    return _fresh_crops(listing.crops, listing.server, listing.saved_at, known, now)


def _scan_payload(listing: MarketListing, now: datetime) -> dict[str, Any] | None:
    scanned, crops_until, stock_until = (
        listing.scanned_at,
        listing.crops_until,
        listing.stock_until,
    )
    if scanned is None or crops_until is None or stock_until is None:
        return None
    return {
        "by": glenns_goods.NAME,
        "url": glenns_goods.SITE,
        "scannedAt": _stamp(scanned),
        "cropsUntil": _stamp(crops_until),
        "stockCount": listing.stock_count if stock_until > now else None,
        "stockUntil": _stamp(stock_until),
    }


def _price_source(listing: MarketListing, now: datetime) -> dict[str, Any]:
    scan = _scan_payload(listing, now)
    return {"source": "scanned" if scan else "player", "scan": scan}


PLAYER_REPORTED = {"source": "player", "scan": None}


def checked_passport_prices(
    session: Session, server: str, crops: list[tuple[str, int]]
) -> dict[str, Any] | None:
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    checked = _checked_crops(session, crops)
    if not checked:
        return None
    return {"server": server, "crops": checked, "savedAt": _stamp(datetime.now(UTC))}


def _saved_moment(prices: dict[str, Any] | None) -> datetime | None:
    raw = (prices or {}).get("savedAt")
    try:
        moment = datetime.fromisoformat(raw) if isinstance(raw, str) else None
    except ValueError:
        return None
    return moment if moment is not None and moment.tzinfo is not None else None


def passport_prices_now(
    prices: dict[str, Any] | None, known: dict[str, Crop], now: datetime
) -> list[dict[str, Any]]:
    saved = _saved_moment(prices)
    if prices is None or saved is None or not isinstance(prices.get("crops"), list):
        return []
    return _fresh_crops(prices["crops"], str(prices.get("server")), saved, known, now)


def passport_prices_state(
    session: Session, prices: dict[str, Any] | None, now: datetime | None = None
) -> dict[str, Any]:
    shown = passport_prices_now(prices, market_data(session).crops, now or datetime.now(UTC))
    return {"server": (prices or {}).get("server") if shown else None, "crops": shown}


def listing_payload(
    listing: MarketListing, known: dict[str, Crop], now: datetime | None = None
) -> dict[str, Any]:
    now = now or datetime.now(UTC)
    stock = _stock(listing) if _shop_is_current(listing, now) else []
    return {
        "id": str(listing.id),
        "starCode": listing.star_code,
        "name": listing.name,
        "server": listing.server,
        "crops": _current_crops(listing, known, now),
        "shop": [key for key, _price in stock],
        "shopPrices": {key: price for key, price in stock if price is not None},
        "savedAt": _stamp(listing.saved_at),
        "expiresAt": _stamp(listing.expires_at),
        **_price_source(listing, now),
    }


@dataclass(frozen=True)
class PassportOwner:
    kind: str = "minimal"
    photo: str = ""
    name: str = ""
    star_code: str = ""
    uid: str | None = None
    friends: tuple[dict[str, Any], ...] = ()
    favorite: dict[str, Any] | None = None
    activities: tuple[str, ...] = ()
    frame: bool = False


def player_uid(user: User | None) -> str | None:
    player = ((user.planet or {}) if user else {}).get("player") or {}
    return player.get("uid") or None


CARD_PICTURE = re.compile(r"^https://.+\.(?:webp|png|jpe?g)$", re.IGNORECASE)


def has_card_picture(icon: str | None) -> bool:
    return bool(icon) and CARD_PICTURE.match(icon or "") is not None


def _neighbor_cards(session: Session, keys: list[str]) -> list[dict[str, Any]]:
    found = _public_entities(session, set(keys))
    return [
        {"id": key, "name": found[key].name or {}, "icon": found[key].icon}
        for key in dict.fromkeys(keys)
        if key in found and found[key].kind == "neighbor" and has_card_picture(found[key].icon)
    ]


def passport_user_id(listing: MarketListing) -> uuid.UUID | None:
    return listing.user_id or listing.linked_user_id


def photo_url(user: User | None) -> str:
    return uploads.photo_url(user.passport_photo) if user and user.passport_photo else ""


def _player(user: User | None) -> dict[str, Any]:
    return ((user.planet or {}) if user else {}).get("player") or {}


def _owner_from(
    session: Session,
    *,
    identity: dict[str, str],
    favorite_key: str,
    friend_keys: list[str],
    photo: str,
    uid: str | None,
    activities: list[str] | None = None,
    frame: bool = False,
    repeat_favorite: bool = True,
) -> PassportOwner:
    keys = friend_keys[: PASSPORT_FRIENDS * 2]
    friends = _neighbor_cards(session, keys)[:PASSPORT_FRIENDS]
    chosen = _neighbor_cards(session, [favorite_key])[0:1] if favorite_key else []
    portrait = friends[0] if friends else (chosen[0] if chosen else None)
    shown = tuple(activities or [])
    if not photo and portrait is None and not frame:
        return PassportOwner(**identity, activities=shown)
    return PassportOwner(
        kind="passport",
        photo=photo,
        uid=uid,
        activities=shown,
        frame=frame,
        friends=tuple(friends or (chosen if repeat_favorite else [])),
        favorite=portrait,
        **identity,
    )


def _passport_owner(session: Session, user: User | None) -> PassportOwner:
    if user is None:
        return PassportOwner()
    player = _player(user)
    creator = session.get(BlueprintCreator, user.id)
    return _owner_from(
        session,
        identity={"name": player.get("name") or "", "star_code": player.get("starCode") or ""},
        favorite_key=player.get("neighbor") or "",
        friend_keys=[*(creator.neighbors if creator else [])],
        photo=photo_url(user),
        uid=player_uid(user) if user.passport_show_uid else None,
        activities=list(user.passport_activities or []),
    )


def anonymous_report_count(session: Session, passport_id: uuid.UUID) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(AnonymousPassportReport)
            .where(AnonymousPassportReport.passport_id == passport_id)
        )
        or 0
    )


def anonymous_hidden(session: Session, row: AnonymousPassport) -> bool:
    return anonymous_report_count(session, row.id) >= REPORTS_TO_HIDE


def anonymous_owner(session: Session, row: AnonymousPassport) -> PassportOwner:
    return _owner_from(
        session,
        identity={"name": row.name, "star_code": row.star_code},
        favorite_key=row.neighbor,
        friend_keys=list(row.friends),
        photo="",
        uid=row.uid if row.show_uid and row.uid else None,
        activities=list(row.activities or []),
        frame=bool(row.look) or row.frame,
        repeat_favorite=False,
    )


def live_anonymous_passport(session: Session, token_hash: str | None) -> AnonymousPassport | None:
    if not token_hash:
        return None
    row = session.scalar(
        select(AnonymousPassport).where(AnonymousPassport.token_hash == token_hash)
    )
    if row is None or row.expires_at <= datetime.now(UTC) or anonymous_hidden(session, row):
        return None
    return row


def _listing_subject(session: Session, listing: MarketListing) -> tuple[PassportOwner, str]:
    user = _listing_user(session, listing)
    if user is None:
        row = live_anonymous_passport(session, listing.token_hash)
        if row is not None:
            return anonymous_owner(session, row), shown_anonymous_theme(row)
    return _passport_owner(session, user), shown_theme(user)


def shown_anonymous_theme(row: AnonymousPassport) -> str:
    return row.theme if row.theme in PASSPORT_THEMES else "classic"


def _listing_user(session: Session, listing: MarketListing) -> User | None:
    user_id = passport_user_id(listing)
    return session.get(User, user_id) if user_id else None


def set_show_uid(session: Session, user: User, show: bool) -> User:
    if show and not player_uid(user):
        raise Invalid("Add your UID to your player profile first.")
    session.refresh(user, with_for_update=True)
    user.passport_show_uid = show
    session.flush()
    return user


PASSPORT_SHAPES = ("wide", "tall")


def set_passport_shape(session: Session, user: User, shape: str) -> User:
    if shape not in PASSPORT_SHAPES:
        raise Invalid("Choose wide or tall.")
    session.refresh(user, with_for_update=True)
    user.passport_shape = shape
    session.flush()
    return user


PASSPORT_THEMES = ("classic", "sunset", "night", "starsea", "paper")


def set_passport_theme(session: Session, user: User, theme: str) -> User:
    if theme not in PASSPORT_THEMES:
        raise Invalid("Choose classic, sunset, night, starsea or paper.")
    session.refresh(user, with_for_update=True)
    user.passport_theme = theme
    session.flush()
    return user


def shown_theme(user: User | None) -> str:
    if user is None or user.passport_theme not in PASSPORT_THEMES:
        return "classic"
    return user.passport_theme


def shown_shape(session: Session, user: User | None) -> str:
    if user is None or _passport_owner(session, user).kind == "minimal":
        return "wide"
    return user.passport_shape


def passport_token(session: Session, user: User) -> str:
    if not user.passport_token:
        session.refresh(user, with_for_update=True)
        if not user.passport_token:
            user.passport_token = secrets.token_urlsafe(16)
            session.flush()
    return user.passport_token


def passport_state(session: Session, user: User) -> dict[str, Any]:
    return {
        "photo": photo_url(user),
        "recipe": user.passport_recipe if user.passport_photo else None,
        "token": passport_token(session, user),
        "showUid": user.passport_show_uid,
        "shape": shown_shape(session, user),
        "theme": shown_theme(user),
        "hasUid": bool(player_uid(user)),
        "kind": _passport_owner(session, user).kind,
        "prices": passport_prices_state(session, user.passport_prices),
        "activities": list(user.passport_activities or []),
    }


def set_passport_activities(session: Session, user: User, ids: list[str]) -> User:
    checked = activities.checked_activities(ids)
    session.refresh(user, with_for_update=True)
    user.passport_activities = checked
    session.flush()
    return user


def set_passport_prices(
    session: Session, user: User, server: str, crops: list[tuple[str, int]]
) -> User:
    checked = checked_passport_prices(session, server, crops)
    session.refresh(user, with_for_update=True)
    user.passport_prices = checked
    session.flush()
    return user


def linked_passport(session: Session, owner_ref: str) -> dict[str, Any]:
    user_id = linked_account(session, owner_ref)
    user = session.get(User, user_id) if user_id else None
    if user is None:
        return {"token": None, "shape": "wide", "theme": "classic"}
    return {
        "token": passport_token(session, user),
        "shape": shown_shape(session, user),
        "theme": shown_theme(user),
    }


PHOTO_PREFIX = "passport"


def forget_photo(key: str) -> None:
    if not key:
        return
    try:
        uploads.delete_object(f"{key}.jpg")
    except (uploads.UploadsOff, httpx.HTTPError):
        logger.warning("passport photo %s could not be deleted from storage", key)


def set_photo(
    session: Session, user: User, raw: bytes, recipe: dict[str, Any] | None = None
) -> User:
    session.refresh(user, with_for_update=True)
    key = uploads.store_photo(f"{PHOTO_PREFIX}/{user.id}", raw)
    previous = user.passport_photo
    user.passport_photo = key
    user.passport_recipe = recipe
    session.flush()
    if previous != key:
        forget_photo(previous)
    return user


def clear_photo(session: Session, user: User) -> User:
    session.refresh(user, with_for_update=True)
    previous = user.passport_photo
    user.passport_photo = ""
    user.passport_recipe = None
    session.flush()
    forget_photo(previous)
    return user


def remove_listing_photo(session: Session, actor: Actor, listing_id: uuid.UUID) -> None:
    require_admin(actor)
    listing = session.get(MarketListing, listing_id)
    user = _listing_user(session, listing) if listing else None
    if user is None or not user.passport_photo:
        raise NotFound("That listing has no photo.")
    clear_photo(session, user)
    logger.warning(
        "passport photo of listing %s (account %s) removed by admin %s at %s",
        listing_id,
        user.id,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )


def _visible(session: Session, listing: MarketListing | None, now: datetime) -> bool:
    return (
        listing is not None
        and listing.expires_at > now
        and report_count(session, listing.id) < REPORTS_TO_HIDE
    )


def card_payload(session: Session, listing_id: uuid.UUID) -> dict[str, Any]:
    now = datetime.now(UTC)
    listing = session.get(MarketListing, listing_id)
    if listing is None or not _visible(session, listing, now):
        raise NotFound("No such listing.")
    return _listing_card(session, listing, now)


def _card_crops(
    session: Session, data: MarketData, priced: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    entities = _crop_entities(session, [data.crops[crop["id"]] for crop in priced])
    crops = []
    for chosen in priced:
        shown = _crop_payload(entities, data.crops[chosen["id"]])
        crops.append(
            {
                "id": shown["id"],
                "name": shown["name"],
                "icon": shown["icon"],
                "price": chosen["price"],
            }
        )
    return crops


def _listing_card(
    session: Session,
    listing: MarketListing,
    now: datetime,
    prices: dict[str, Any] | None = None,
) -> dict[str, Any]:
    data = market_data(session)
    payload = listing_payload(listing, data.crops, now)
    priced = payload["crops"]
    newer = _saved_moment(prices)
    if (
        not _scan_is_current(listing, now)
        and prices is not None
        and newer is not None
        and newer > listing.saved_at
        and prices.get("server") == listing.server
    ):
        priced = passport_prices_now(prices, data.crops, now) or priced
    crops = _card_crops(session, data, priced)
    sold = _public_entities(session, set(payload["shop"]))
    shop = [
        {
            "id": key,
            "name": sold[key].name or {},
            "icon": sold[key].icon,
            "price": payload["shopPrices"].get(key),
        }
        for key in payload["shop"]
        if key in sold
    ]
    owner, theme = _listing_subject(session, listing)
    return {
        "id": payload["id"],
        "kind": owner.kind,
        "photo": owner.photo,
        "name": owner.name or payload["name"],
        "server": payload["server"],
        "starCode": owner.star_code or payload["starCode"],
        "savedAt": payload["savedAt"],
        "expiresAt": payload["expiresAt"],
        "utcOffset": SERVER_UTC_OFFSET[listing.server],
        "priceChangeHours": list(PRICE_CHANGE_LOCAL_HOURS),
        "uid": owner.uid,
        "friends": owner.friends,
        "favorite": owner.favorite,
        "activities": list(owner.activities),
        "frame": owner.frame,
        "theme": theme,
        "crops": crops,
        "scanned": bool(crops) and _scan_is_current(listing, now),
        "shop": shop,
    }


def _profile_payload(
    session: Session,
    owner: PassportOwner,
    token: str | None,
    server: str | None,
    theme: str,
    now: datetime,
    prices: dict[str, Any] | None = None,
) -> dict[str, Any]:
    data = market_data(session)
    priced = passport_prices_now(prices, data.crops, now)
    if priced and prices:
        server = prices["server"]
    zone = server if server in SERVER_UTC_OFFSET else "america"
    saved = (_saved_moment(prices) if priced else None) or now
    return {
        "id": token,
        "kind": owner.kind,
        "photo": owner.photo,
        "name": owner.name,
        "server": server if server in SERVER_UTC_OFFSET else "",
        "starCode": owner.star_code,
        "savedAt": saved.isoformat(),
        "expiresAt": now.isoformat(),
        "utcOffset": SERVER_UTC_OFFSET[zone],
        "priceChangeHours": list(PRICE_CHANGE_LOCAL_HOURS),
        "uid": owner.uid,
        "friends": owner.friends,
        "favorite": owner.favorite,
        "activities": list(owner.activities),
        "frame": owner.frame,
        "theme": theme,
        "crops": _card_crops(session, data, priced),
        "scanned": False,
        "shop": [],
    }


def _profile_card(
    session: Session, user: User, now: datetime, withheld: bool = False
) -> dict[str, Any]:
    owner = _passport_owner(session, user)
    return _profile_payload(
        session,
        replace(owner, activities=()) if withheld else owner,
        user.passport_token,
        _player(user).get("server"),
        shown_theme(user),
        now,
        None if withheld else user.passport_prices,
    )


def anonymous_card_payload(session: Session, token: str) -> dict[str, Any]:
    now = datetime.now(UTC)
    row = (
        session.scalar(select(AnonymousPassport).where(AnonymousPassport.public_token == token))
        if 16 <= len(token) <= 40
        else None
    )
    if row is None or row.expires_at <= now or anonymous_hidden(session, row):
        raise NotFound("No such passport.")
    listing = live_listing(session, [Owner(token_hash=row.token_hash)])
    if listing is not None and _visible(session, listing, now):
        return {**_listing_card(session, listing, now, row.prices), "id": token}
    return _profile_payload(
        session,
        anonymous_owner(session, row),
        token,
        row.server,
        shown_anonymous_theme(row),
        now,
        row.prices,
    )


def passport_card_payload(session: Session, token: str) -> dict[str, Any]:
    now = datetime.now(UTC)
    user = (
        session.scalar(select(User).where(User.passport_token == token))
        if 16 <= len(token) <= 40
        else None
    )
    if user is None or user.is_bot:
        raise NotFound("No such passport.")
    listings = session.scalars(
        select(MarketListing)
        .where(
            or_(MarketListing.user_id == user.id, MarketListing.linked_user_id == user.id),
            MarketListing.expires_at > now,
        )
        .order_by(MarketListing.saved_at.desc())
    ).all()
    live = next((found for found in listings if _visible(session, found, now)), None)
    if live is not None:
        return {**_listing_card(session, live, now, user.passport_prices), "id": token}
    withheld = any(
        found.expires_at > now and report_count(session, found.id) >= REPORTS_TO_HIDE
        for found in listings
    )
    return _profile_card(session, user, now, withheld)


def own_payload(session: Session, listing: MarketListing) -> dict[str, Any]:
    now = datetime.now(UTC)
    payload = listing_payload(listing, market_data(session).crops, now)
    owner, _ = _listing_subject(session, listing)
    return {
        **payload,
        "kind": owner.kind,
        "photo": owner.photo,
        "hidden": report_count(session, listing.id) >= REPORTS_TO_HIDE,
        "cropsExpired": bool(listing.crops) and not payload["crops"],
        "shopExpired": bool(listing.shop) and not _shop_is_current(listing, now),
    }


def _hidden_listings() -> Any:
    return (
        select(MarketReport.listing_id)
        .group_by(MarketReport.listing_id)
        .having(func.count() >= REPORTS_TO_HIDE)
    )


def _live(session: Session, server: str | None, now: datetime) -> Any:
    query = select(MarketListing).where(
        MarketListing.expires_at > now, MarketListing.id.not_in(_hidden_listings())
    )
    if server:
        query = query.where(MarketListing.server == server)
    return query.order_by(MarketListing.saved_at.desc(), MarketListing.id)


def _mentions(payload: dict[str, Any], entity: str) -> bool:
    return entity in payload["shop"] or any(crop["id"] == entity for crop in payload["crops"])


def list_listings(
    session: Session,
    *,
    server: str | None = None,
    entity: str | None = None,
    since: datetime | None = None,
    limit: int = LIST_LIMIT,
) -> dict[str, Any]:
    now = datetime.now(UTC)
    query = _live(session, server, now)
    if since is not None:
        query = query.where(MarketListing.saved_at > since)
    known = market_data(session).crops
    listings = []
    for listing in session.scalars(query.limit(SCAN_LIMIT)):
        payload = listing_payload(listing, known, now)
        if entity is None or _mentions(payload, entity):
            listings.append(payload)
        if len(listings) >= limit:
            break
    return {"listings": listings, "limit": limit, "now": _stamp(now)}


def _listings_by_planet(
    session: Session, server: str, now: datetime
) -> dict[str, list[MarketListing]]:
    planets: dict[str, list[MarketListing]] = {}
    for listing in session.scalars(_live(session, server, now).limit(SCAN_LIMIT)):
        planets.setdefault(listing.star_code, []).append(listing)
    return planets


def _priced_listing(newest_first: list[MarketListing], now: datetime) -> MarketListing:
    scanned = [listing for listing in newest_first if _scan_is_current(listing, now)]
    return max(scanned, key=lambda listing: listing.scanned_at) if scanned else newest_first[0]


def _stocked_listing(newest_first: list[MarketListing], now: datetime) -> MarketListing | None:
    stocked = [
        listing for listing in newest_first if listing.shop and _shop_is_current(listing, now)
    ]
    return max(stocked, key=_shop_saved_at, default=None)


def _planet(listing: MarketListing) -> dict[str, Any]:
    return {
        "listingId": str(listing.id),
        "starCode": listing.star_code,
        "name": listing.name,
        "savedAt": _stamp(listing.saved_at),
    }


def _described(entity: Any) -> dict[str, Any]:
    described: dict[str, Any] = {
        "id": entity.key,
        "kind": entity.kind,
        "slug": entity.slug or "",
        "name": entity.name,
    }
    if entity.icon:
        described["icon"] = entity.icon
    return described


def _own_buyers(
    planets: dict[str, list[MarketListing]], server: str, data: MarketData, now: datetime
) -> dict[str, list[dict[str, Any]]]:
    turn = next_turn(server, PRICE_CHANGE_LOCAL_HOURS, now)
    buyers: dict[str, list[dict[str, Any]]] = {}
    for listings in planets.values():
        priced = _priced_listing(listings, now)
        source = _price_source(priced, now)
        until = priced.crops_until if source["scan"] else turn
        offer = {**_planet(priced), **source, "until": _stamp(until or turn)}
        for crop in _current_crops(priced, data.crops, now):
            buyers.setdefault(crop["id"], []).append({**offer, "price": crop["price"]})
    return buyers


def _own_sellers(
    planets: dict[str, list[MarketListing]], server: str, now: datetime
) -> dict[str, list[dict[str, Any]]]:
    until = _stamp(next_turn(server, RESET_LOCAL_HOURS, now))
    sellers: dict[str, list[dict[str, Any]]] = {}
    for listings in planets.values():
        stocked = _stocked_listing(listings, now)
        if stocked is None:
            continue
        offer = {
            **_planet(stocked),
            **PLAYER_REPORTED,
            "savedAt": _stamp(_shop_saved_at(stocked)),
            "until": until,
        }
        for key, price in _stock(stocked):
            sellers.setdefault(key, []).append({**offer, "price": price})
    return sellers


def _partner_buyers(
    feed: market_feed.Feed, data: MarketData, now: datetime
) -> dict[str, list[market_feed.Reading]]:
    crop_of = _crop_finder(data.crops)
    buyers: dict[str, list[market_feed.Reading]] = {}
    for (number, name), readings in feed.planets.buyers.items():
        crop = crop_of(number, name)
        current = [reading for reading in readings if reading.until > now]
        if crop is not None and current:
            buyers.setdefault(crop.key, []).extend(current)
    return buyers


def _partner_offer(
    star_code: str,
    price: int,
    checked_at: datetime | None,
    until: datetime,
    *,
    crops_until: datetime | None = None,
    stock_count: int | None = None,
    stock_until: datetime | None = None,
) -> dict[str, Any]:
    return {
        "listingId": None,
        "starCode": star_code,
        "name": "",
        "savedAt": _stamp(checked_at or until),
        "price": price,
        "source": "partner",
        "until": _stamp(until),
        "scan": {
            "by": glenns_goods.NAME,
            "url": glenns_goods.SITE,
            "scannedAt": None,
            "cropsUntil": _stamp(crops_until) if crops_until else None,
            "stockCount": stock_count,
            "stockUntil": _stamp(stock_until) if stock_until else None,
        },
    }


def _ranked_buyers(
    crop: Crop,
    own: list[dict[str, Any]],
    partner: list[market_feed.Reading],
    checked_at: datetime | None,
    now: datetime,
    page: slice,
) -> tuple[int | None, int, list[dict[str, Any]]]:
    listed = {offer["starCode"] for offer in own}
    buyers = [(offer["price"], offer) for offer in own]
    buyers += [(each.price, each) for each in partner if each.star_code not in listed]
    ranked = sorted(buyers, key=lambda buyer: (not crop.low <= buyer[0] <= crop.high, -buyer[0]))
    best = ranked[0][0] if ranked and crop.low <= ranked[0][0] <= crop.high else None

    def described(found: Any) -> dict[str, Any]:
        if not isinstance(found, market_feed.Reading):
            return found
        stocked = found.stock_until is not None and found.stock_until > now
        return _partner_offer(
            found.star_code,
            found.price,
            checked_at,
            found.until,
            crops_until=found.until,
            stock_count=found.stock_count if stocked else None,
            stock_until=found.stock_until,
        )

    return best, len(ranked), [described(found) for _price, found in ranked[page]]


def _cheapest_first(offers: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(offers, key=lambda offer: (offer["price"] is None, offer["price"] or 0))


def _partner_payload(feed: market_feed.Feed, now: datetime) -> dict[str, Any] | None:
    ends = [end for end in feed.planets.until.values() if end > now]
    stock = feed.stock if feed.stock.is_current(now) else None
    crops_since = max((end for end in feed.planets.ends if end <= now), default=None)
    restocks = feed.stock.until
    shop_since = restocks - timedelta(days=1) if stock and restocks else restocks
    if not ends and stock is None:
        return None

    def checked(moment: datetime | None) -> str | None:
        return _stamp(moment) if moment else None

    return {
        "by": glenns_goods.NAME,
        "url": glenns_goods.SITE,
        "cropPlanets": len(ends),
        "cropsCheckedAt": checked(feed.planets.checked_at) if ends else None,
        "cropsSince": checked(crops_since),
        "cropsUntil": _stamp(min(ends)) if ends else None,
        "shopPlanets": stock.planets if stock else 0,
        "shopCheckedAt": checked(stock.checked_at) if stock else None,
        "shopSince": checked(shop_since),
        "shopUntil": checked(stock.until) if stock else None,
    }


def _board_crops(
    session: Session,
    data: MarketData,
    wanted: set[str],
    own: dict[str, list[dict[str, Any]]],
    feed: market_feed.Feed,
    now: datetime,
) -> list[dict[str, Any]]:
    partner = _partner_buyers(feed, data, now)
    keys = [*own, *(key for key in partner if key not in own)]
    entities = _crop_entities(session, [data.crops[key] for key in keys])
    crops = []
    for key in keys:
        crop = data.crops[key]
        best, planets, offers = _ranked_buyers(
            crop,
            own.get(key, []),
            partner.get(key, []),
            feed.planets.checked_at,
            now,
            slice(CROP_OFFERS),
        )
        crops.append(
            {
                **_crop_payload(entities, crop),
                "wanted": key in wanted,
                "best": best,
                "planets": planets,
                "offers": offers,
            }
        )
    crops.sort(
        key=lambda crop: (
            not crop["wanted"],
            -(crop["best"] or 0) / crop["max"],
            -(crop["best"] or 0),
            crop["id"],
        )
    )
    return crops


def _board_shop(
    session: Session,
    data: MarketData,
    own: dict[str, list[dict[str, Any]]],
    feed: market_feed.Feed,
    now: datetime,
    limit: int,
) -> tuple[list[dict[str, Any]], int]:
    keys = {key.split(".", 1)[-1]: key for key in data.shop}
    stocked = {
        keys[str(item.number)]: item
        for item in (feed.stock.items if feed.stock.is_current(now) else ())
        if str(item.number) in keys
    }
    known = feed.planets.until
    listed = [key for key in {**own, **stocked} if key in data.shop]
    released = set(
        session.scalars(select(Entity.key).where(Entity.key.in_(listed), public_condition()))
    )
    rows = []
    for key in released:
        offers, item = _cheapest_first(own.get(key, [])), stocked.get(key)
        prices = [offer["price"] for offer in offers if offer["price"] is not None]
        planets = len(offers)
        if item is not None:
            prices.append(item.price)
            planets = item.planets + sum(offer["starCode"] not in known for offer in offers)
        rows.append(
            {
                "id": key,
                "price": data.shop[key],
                "best": min(prices, default=None),
                "planets": planets,
                "offers": offers[:SHOP_OFFERS],
            }
        )
    rows.sort(key=lambda row: (-row["planets"], row["id"]))
    shown = rows[:limit]
    found = session.execute(
        select(Entity.key, Entity.kind, Entity.slug, Entity.name, Entity.icon).where(
            Entity.key.in_([row["id"] for row in shown])
        )
    )
    entities = {entity.key: entity for entity in found}
    return [
        {**_described(entities[row["id"]]), **row} for row in shown if row["id"] in entities
    ], len(rows)


def board(session: Session, server: str, shop_limit: int = SHOP_LIMIT) -> dict[str, Any]:
    now = datetime.now(UTC)
    data = market_data(session)
    feed = market_feed.read(session, server)
    planets = _listings_by_planet(session, server, now)
    buyers, sellers = _own_buyers(planets, server, data, now), _own_sellers(planets, server, now)
    groups = wanted_groups(data, server, now)
    crops = _board_crops(
        session, data, {key for group in groups for key in group}, buyers, feed, now
    )
    shop, shop_items = _board_shop(session, data, sellers, feed, now, shop_limit)
    partner = _partner_payload(feed, now)
    scanned = {code for code, until in feed.planets.until.items() if until > now}
    selling = {offer["starCode"] for offers in sellers.values() for offer in offers}
    return {
        "server": server,
        "now": _stamp(now),
        "cropsSince": _stamp(last_price_change(server, now)),
        "cropsUntil": _stamp(next_turn(server, PRICE_CHANGE_LOCAL_HOURS, now)),
        "shopSince": _stamp(last_reset(server, now)),
        "shopUntil": _stamp(next_turn(server, RESET_LOCAL_HOURS, now)),
        "planets": len(scanned.union(planets)),
        "shopPlanets": (partner["shopPlanets"] if partner else 0)
        + len(selling.difference(feed.planets.until)),
        "wanted": groups,
        "crops": crops,
        "shop": shop,
        "shopItems": shop_items,
        "partner": partner,
    }


def _named_crops(session: Session, data: MarketData) -> set[str]:
    released = _crop_entities(session, list(data.crops.values()))
    return {
        key
        for key, crop in data.crops.items()
        if (crop.entity in released if crop.entity else crop.icon is not None)
    }


def public_board(session: Session, server: str, shop_limit: int = SHOP_LIMIT) -> dict[str, Any]:
    shown = board(session, server, shop_limit)
    named = _named_crops(session, market_data(session))
    return {
        **shown,
        "wanted": [[key for key in group if key in named] for group in shown["wanted"]],
        "crops": [crop for crop in shown["crops"] if crop["id"] in named],
    }


def public_catalog(session: Session) -> dict[str, Any]:
    shown = catalog(session)
    named = _named_crops(session, market_data(session))
    return {
        **shown,
        "crops": [crop for crop in shown["crops"] if crop["id"] in named],
        "servers": {
            server: {
                **described,
                "wanted": [[key for key in group if key in named] for group in described["wanted"]],
            }
            for server, described in shown["servers"].items()
        },
    }


_boards = BoardCache()


def _listings_version(session: Session, server: str, now: datetime) -> tuple[Any, ...]:
    row_version = literal_column("market_listings.xmin::text")
    live = _live(session, server, now).with_only_columns(MarketListing.id, row_version)
    return tuple(tuple(row) for row in session.execute(live))


def _next_board_change(
    session: Session, server: str, data: MarketData, feed: market_feed.Feed, now: datetime
) -> datetime:
    offset = timedelta(hours=SERVER_UTC_OFFSET[server])
    periods = [
        moment.replace(tzinfo=UTC) - offset
        for period in data.periods
        for moment in (period.start, period.end + timedelta(microseconds=1))
    ]
    own = [
        moment
        for listing in session.scalars(_live(session, server, now).limit(SCAN_LIMIT))
        for moment in (listing.crops_until, listing.stock_until)
        if moment is not None
    ]
    changes = [
        now + BOARD_KEPT_FOR,
        next_turn(server, PRICE_CHANGE_LOCAL_HOURS, now),
        next_turn(server, RESET_LOCAL_HOURS, now),
        *feed.planets.ends,
        *feed.planets.stock_ends,
        *([feed.stock.until] if feed.stock.until else []),
        *periods,
        *own,
    ]
    return min(change for change in changes if change > now)


def board_answer(
    session: Session,
    server: str,
    shop_limit: int,
    *,
    public: bool,
    locales: tuple[str, ...] | None,
    known: frozenset[str],
) -> bytes:
    now = datetime.now(UTC)
    data, feed = market_data(session), market_feed.read(session, server)
    version = (data.version, feed.version, _listings_version(session, server, now))

    def build() -> tuple[dict[str, Any], datetime]:
        until = _next_board_change(session, server, data, feed, now)
        shown = (public_board if public else board)(session, server, shop_limit)
        shown.pop("now")
        return only_locales(shown, locales, known) if locales else shown, until

    body = _boards.body(server, (public, shop_limit, locales), version, now, build)
    return b'{"now":"' + _stamp(now).encode() + b'",' + body[1:]


def _shop_sellers(
    session: Session,
    server: str,
    item: str,
    feed: market_feed.Feed,
    now: datetime,
    budget: SellerBudget,
) -> tuple[list[dict[str, Any]], int, bool]:
    own = _own_sellers(_listings_by_planet(session, server, now), server, now).get(item, [])
    number = item.split(".", 1)[-1]
    if not number.isdigit():
        return _cheapest_first(own), len(own), True
    found = market_feed.sellers(session, server, int(number), feed.stock, budget)
    priced = {offer["starCode"] for offer in own if offer["price"] is not None}
    scanned = {seller.star_code for seller in found.sellers}
    kept = [
        offer for offer in own if offer["price"] is not None or offer["starCode"] not in scanned
    ]
    partner = [
        _partner_offer(
            seller.star_code,
            seller.price,
            found.checked_at,
            found.until,
            stock_until=found.until,
        )
        for seller in found.sellers
        if found.until is not None and seller.star_code not in priced
    ]
    listed = _cheapest_first([*kept, *partner])
    counts = [
        each.planets
        for each in (feed.stock.items if feed.stock.is_current(now) else ())
        if each.number == int(number)
    ]
    known = scanned.union(feed.planets.until)
    outside = sum(offer["starCode"] not in known for offer in own)
    return listed, max(len(listed), sum(counts) + outside), found.complete


def offers(
    session: Session,
    server: str,
    item: str,
    *,
    offset: int,
    limit: int,
    budget: SellerBudget,
) -> dict[str, Any]:
    now = datetime.now(UTC)
    data = market_data(session)
    feed = market_feed.read(session, server)
    page = slice(offset, offset + limit)
    complete = True
    if item in data.crops:
        if item not in _named_crops(session, data):
            raise NotFound("The market does not trade this.")
        own = _own_buyers(_listings_by_planet(session, server, now), server, data, now)
        _best, planets, shown = _ranked_buyers(
            data.crops[item],
            own.get(item, []),
            _partner_buyers(feed, data, now).get(item, []),
            feed.planets.checked_at,
            now,
            page,
        )
        listed = planets
    elif item in data.shop and _public_entities(session, {item}):
        found, planets, complete = _shop_sellers(session, server, item, feed, now, budget)
        listed, shown = len(found), found[page]
    else:
        raise NotFound("The market does not trade this.")
    return {
        "server": server,
        "item": item,
        "now": _stamp(now),
        "planets": planets,
        "listed": listed,
        "complete": complete,
        "offers": shown,
        "next": offset + limit if offset + limit < listed else None,
    }


def remove_listing(session: Session, actor: Actor, listing_id: uuid.UUID) -> None:
    require_admin(actor)
    listing = session.get(MarketListing, listing_id)
    if listing is None:
        raise NotFound("No such listing.")
    owner = owner_of(listing)
    account = f" {listing.user_id}" if listing.user_id else ""
    star_code = listing.star_code
    _forget_current_history(session, listing.server, star_code)
    session.delete(listing)
    session.flush()
    _forget_scans(session, [owner])
    logger.warning(
        "market listing %s (Star Code %s, owned by %s%s) removed by admin %s at %s",
        listing_id,
        star_code,
        owner.kind,
        account,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )


def reporter_hash(key: str) -> str:
    secret = get_settings().secret_key.encode()
    return hmac.new(secret, f"market-report:{key}".encode(), hashlib.sha256).hexdigest()


def report_count(session: Session, listing_id: uuid.UUID) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(MarketReport)
            .where(MarketReport.listing_id == listing_id)
        )
        or 0
    )


def _reportable(session: Session, listing_id: uuid.UUID) -> MarketListing:
    listing = session.get(MarketListing, listing_id)
    if listing is None or listing.expires_at <= datetime.now(UTC):
        raise NotFound("No such listing.")
    return listing


def _item_names(session: Session, listing: MarketListing) -> tuple[list[str], list[str]]:
    data = market_data(session)
    stock = _stock(listing)
    sold = _public_entities(session, {key for key, _price in stock})
    crops = [
        f"{data.crops[crop['id']].name['eng']} {crop['price']}"
        for crop in listing.crops
        if isinstance(crop, dict) and crop.get("id") in data.crops
    ]
    shop = [
        ((sold[key].name or {}).get("eng") or key) + (f" {price}" if price is not None else "")
        for key, price in stock
        if key in sold
    ]
    return crops, shop


def _poster_photo(session: Session, listing: MarketListing) -> str:
    user_id = passport_user_id(listing)
    if user_id is None:
        return ""
    return photo_url(session.get(User, user_id))


def report_listing(
    session: Session,
    listing_id: uuid.UUID,
    *,
    reporter: str,
    owners: list[Owner],
    reason: str,
    note: str,
    source: str = "site",
) -> dict[str, Any]:
    if source not in REPORT_SOURCES:
        raise Invalid("Unknown report source.")
    if reason not in REPORT_REASONS:
        raise Invalid("Pick a reason.")
    cleaned = clean_text(note, REPORT_NOTE_MAX, "note")
    listing = _reportable(session, listing_id)
    mine = owner_of(listing)
    if mine in owners:
        raise Invalid("You cannot report your own listing.")
    key = reporter_hash(reporter)
    known = session.scalar(
        select(MarketReport.id).where(
            MarketReport.listing_id == listing_id, MarketReport.reporter_hash == key
        )
    )
    if known is not None:
        raise Conflict("You already reported this listing.")
    session.add(
        MarketReport(
            id=uuid.uuid4(),
            listing_id=listing_id,
            reason=reason,
            note=cleaned,
            reporter_hash=key,
            source=source,
            created_at=datetime.now(UTC),
        )
    )
    session.flush()
    count = report_count(session, listing_id)
    crops, shop = _item_names(session, listing)
    return {
        "listingId": str(listing.id),
        "reason": reason,
        "note": cleaned,
        "starCode": listing.star_code,
        "server": listing.server,
        "name": listing.name,
        "photo": _poster_photo(session, listing),
        "crops": crops,
        "shop": shop,
        "reports": count,
        "hidden": count >= REPORTS_TO_HIDE,
    }


def report_feed(
    session: Session, actor: Actor, *, since: datetime | None, limit: int
) -> dict[str, Any]:
    if not actor.is_bot:
        raise Forbidden("Only API keys read the report feed.")
    require_market_bot(actor)
    now = datetime.now(UTC)
    if since is None:
        return {"reports": [], "now": _stamp(now), "more": False}
    rows = session.execute(
        select(MarketReport, MarketListing)
        .join(MarketListing, MarketListing.id == MarketReport.listing_id)
        .where(MarketReport.created_at > since, MarketReport.created_at <= now)
        .order_by(MarketReport.created_at, MarketReport.id)
        .limit(limit + 1)
    ).all()
    more = len(rows) > limit
    rows = rows[:limit]
    counts: dict[uuid.UUID, int] = {}
    listings: dict[uuid.UUID, dict[str, Any]] = {}
    entries = []
    for report, listing in rows:
        if listing.id not in listings:
            crops, shop = _item_names(session, listing)
            counts[listing.id] = report_count(session, listing.id)
            listings[listing.id] = {
                "id": str(listing.id),
                "starCode": listing.star_code,
                "server": listing.server,
                "name": listing.name,
                "photo": _poster_photo(session, listing),
                "crops": crops,
                "shop": shop,
                "savedAt": _stamp(listing.saved_at),
            }
        entries.append(
            {
                "id": str(report.id),
                "createdAt": _stamp(report.created_at),
                "reason": report.reason,
                "note": report.note,
                "source": report.source,
                "listing": listings[listing.id],
                "reports": counts[listing.id],
                "hidden": counts[listing.id] >= REPORTS_TO_HIDE,
            }
        )
    cursor = rows[-1][0].created_at if more else now
    return {"reports": entries, "now": _stamp(cursor), "more": more}


def open_reports(session: Session, actor: Actor) -> dict[str, Any]:
    require_admin(actor)
    now = datetime.now(UTC)
    rows = session.execute(
        select(MarketReport, MarketListing)
        .join(MarketListing, MarketListing.id == MarketReport.listing_id)
        .where(MarketListing.expires_at > now)
        .order_by(MarketReport.created_at.desc())
        .limit(REPORT_LIST_LIMIT)
    ).all()
    grouped: dict[uuid.UUID, dict[str, Any]] = {}
    for report, listing in rows:
        entry = grouped.get(listing.id)
        if entry is None:
            crops, shop = _item_names(session, listing)
            entry = grouped[listing.id] = {
                "listingId": str(listing.id),
                "starCode": listing.star_code,
                "server": listing.server,
                "name": listing.name,
                "photo": _poster_photo(session, listing),
                "crops": crops,
                "shop": shop,
                "savedAt": _stamp(listing.saved_at),
                "reports": [],
            }
        entry["reports"].append(
            {"reason": report.reason, "note": report.note, "createdAt": _stamp(report.created_at)}
        )
    listings = list(grouped.values())
    for entry in listings:
        entry["hidden"] = len(entry["reports"]) >= REPORTS_TO_HIDE
    return {"listings": listings, "hideAt": REPORTS_TO_HIDE}


def dismiss_reports(session: Session, actor: Actor, listing_id: uuid.UUID) -> None:
    require_admin(actor)
    if session.get(MarketListing, listing_id) is None:
        raise NotFound("No such listing.")
    session.execute(delete(MarketReport).where(MarketReport.listing_id == listing_id))
    logger.warning(
        "reports on market listing %s dismissed by admin %s at %s",
        listing_id,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )


def _price_points(
    session: Session, server: str, item: str, since: datetime | None
) -> list[dict[str, Any]]:
    median = func.percentile_cont(0.5).within_group(MarketObservation.price)
    wanted = [
        MarketObservation.kind == "crop",
        MarketObservation.server == server,
        MarketObservation.item == item,
    ]
    if since is not None:
        wanted.append(MarketObservation.window_start >= since)
    rows = session.execute(
        select(
            MarketObservation.window_start,
            func.min(MarketObservation.price),
            median,
            func.max(MarketObservation.price),
            func.count(),
        )
        .where(*wanted)
        .group_by(MarketObservation.window_start)
        .order_by(MarketObservation.window_start.desc())
        .limit(DASHBOARD_POINTS)
    ).all()
    return [
        {
            "window": _stamp(window),
            "min": low,
            "median": float(middle),
            "max": high,
            "planets": planets,
        }
        for window, low, middle, high, planets in reversed(rows)
    ]


def dashboard(
    session: Session, actor: Actor, *, server: str, crop: str | None, days: int
) -> dict[str, Any]:
    require_admin(actor)
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    if days not in DASHBOARD_RANGES:
        raise Invalid("Pick a range of 7 days, 30 days or all.")
    now = datetime.now(UTC)
    since = now - timedelta(days=days) if days else None
    data = market_data(session)
    groups = wanted_groups(data, server, now)
    wanted = list(dict.fromkeys(key for group in groups for key in group))
    chosen = crop if crop in data.crops else (wanted[0] if wanted else next(iter(data.crops), None))

    live = dict(
        session.execute(
            select(MarketListing.server, func.count())
            .where(MarketListing.expires_at > now)
            .group_by(MarketListing.server)
        ).all()
    )
    reported = session.execute(
        select(MarketReport.listing_id, func.count())
        .join(MarketListing, MarketListing.id == MarketReport.listing_id)
        .where(MarketListing.expires_at > now)
        .group_by(MarketReport.listing_id)
    ).all()
    recent = session.scalar(
        select(func.count(func.distinct(MarketObservation.planet_hash))).where(
            MarketObservation.observed_at >= now - timedelta(hours=LISTING_HOURS)
        )
    )

    day = func.date(func.timezone("UTC", MarketObservation.observed_at))
    ranged = [MarketObservation.observed_at >= since] if since is not None else []
    per_day: dict[str, dict[str, int]] = {}
    for when, place, planets in session.execute(
        select(
            day, MarketObservation.server, func.count(func.distinct(MarketObservation.planet_hash))
        )
        .where(*ranged)
        .group_by(day, MarketObservation.server)
        .order_by(day)
    ):
        per_day.setdefault(when.isoformat(), {})[place] = planets

    sold = session.execute(
        select(
            MarketObservation.item,
            func.count(),
            func.avg(MarketObservation.price),
            func.count(MarketObservation.price),
        )
        .where(MarketObservation.kind == "shop", MarketObservation.server == server, *ranged)
        .group_by(MarketObservation.item)
        .order_by(func.count().desc(), MarketObservation.item)
        .limit(DASHBOARD_GOODS)
    ).all()
    entities = _public_entities(session, {item for item, *_rest in sold})

    return {
        "now": _stamp(now),
        "server": server,
        "days": days,
        "headline": {
            "live": {place: int(live.get(place, 0)) for place in SERVERS},
            "planetsLastDay": int(recent or 0),
            "openReports": len(reported),
            "hidden": sum(1 for _listing, count in reported if count >= REPORTS_TO_HIDE),
        },
        "crops": [{"id": key, "name": each.name} for key, each in data.crops.items()],
        "crop": chosen,
        "points": _price_points(session, server, chosen, since) if chosen else [],
        "wanted": [
            {"item": key, "points": _price_points(session, server, key, since)} for key in wanted
        ],
        "daily": [
            {"day": when, "planets": {place: counts.get(place, 0) for place in SERVERS}}
            for when, counts in per_day.items()
        ],
        "goods": [
            {
                "item": item,
                "name": entities[item].name if item in entities else {"eng": item},
                "sightings": sightings,
                "priced": priced,
                "average": round(float(average), 1) if average is not None else None,
                "catalog": data.shop.get(item),
            }
            for item, sightings, average, priced in sold
        ],
    }
