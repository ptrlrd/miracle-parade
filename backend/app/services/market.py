import hashlib
import hmac
import logging
import re
import threading
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Entity, MarketListing
from app.security import new_token, sha256
from app.serialize import public_condition
from app.services import datatables
from app.services.editing import SCOPE_MARKET, Actor, Forbidden, Invalid, NotFound
from app.services.friends import NAME_MAX, SERVERS, clean_star_code, clean_text
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.market")

LISTING_HOURS = 24
SERVER_UTC_OFFSET = {"america": -5, "europe": 1, "asia": 8, "tw": 8}
RESET_LOCAL_HOURS = (6,)
PRICE_CHANGE_LOCAL_HOURS = (12, 20)
MAX_CROPS = 60
MAX_SHOP_ITEMS = 40
LIST_LIMIT = 100
SCAN_LIMIT = 2000
CROP_OFFERS = 10
SHOP_OFFERS = 25
SAVES_PER_MINUTE = 5
ANONYMOUS_SAVES_PER_DAY = 30
ANONYMOUS_NEW_PER_DAY = 5
BOT_SAVES_PER_MINUTE = 120
DAY_SECONDS = 86400
TOKEN_MAX = 200

CROP_KINDS = ("crop", "forage")
PRICE_RANGE_LABEL = "greenmarket price range"
PRICE_RANGE = re.compile(r"(\d[\d,]*)\s*[–—-]\s*(\d[\d,]*)")
SHOP_TABLE = "shops"
SHOP_SECTION_PREFIX = "glenn-"
SHOP_OFFERS_SECTION = "glenn-offers"
ALWAYS_STOCKED = "always in stock"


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
class CheckedListing:
    star_code: str
    server: str
    name: str
    crops: list[dict[str, Any]]
    shop: list[str]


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
    token = new_token()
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


def price_range(entity: Entity) -> tuple[int, int] | None:
    for fact in entity.game.get("extra") or []:
        label = ((fact.get("label") or {}).get("eng") or "").strip().lower()
        if label != PRICE_RANGE_LABEL:
            continue
        found = PRICE_RANGE.search((fact.get("value") or {}).get("eng") or "")
        if found:
            low, high = (int(part.replace(",", "")) for part in found.groups())
            return (low, high) if low <= high else None
    return None


def _crops(session: Session, keys: set[str] | None = None) -> list[tuple[Entity, tuple[int, int]]]:
    query = select(Entity).where(Entity.kind.in_(CROP_KINDS), public_condition())
    if keys is not None:
        query = query.where(Entity.key.in_(keys))
    ranged = []
    for entity in session.scalars(query.order_by(Entity.catalog_no, Entity.key)):
        bounds = price_range(entity)
        if bounds:
            ranged.append((entity, bounds))
    return ranged


_shop_pool: tuple[tuple[Any, ...], dict[str, int | None]] | None = None
_shop_pool_loading = threading.Lock()


def _always_stocked(row: dict[str, Any]) -> bool:
    restocks = row.get("restocks")
    text = restocks.get("eng") if isinstance(restocks, dict) else restocks
    return isinstance(text, str) and text.strip().lower().startswith(ALWAYS_STOCKED)


def _read_shop_pool(snapshot: datatables.Snapshot) -> dict[str, int | None]:
    table = next((each for each in snapshot.tables if each.key == SHOP_TABLE), None)
    sections = [
        section
        for section in (table.data["sections"] if table else [])
        if str(section.get("id", "")).startswith(SHOP_SECTION_PREFIX)
    ]
    sections.sort(key=lambda section: section.get("id") == SHOP_OFFERS_SECTION)
    pool: dict[str, int | None] = {}
    for section in sections:
        for row in section.get("rows", []):
            if _always_stocked(row):
                continue
            price = row.get("price") if isinstance(row.get("price"), int) else None
            cell = row.get("item")
            for item in cell if isinstance(cell, list) else []:
                if isinstance(item, dict) and item.get("ref"):
                    pool.setdefault(item["ref"], price)
    return pool


def shop_pool(session: Session) -> dict[str, int | None]:
    global _shop_pool
    snapshot = datatables.snapshot(session)
    current = _shop_pool
    if current is not None and current[0] == snapshot.version:
        return current[1]
    with _shop_pool_loading:
        current = _shop_pool
        if current is None or current[0] != snapshot.version:
            current = _shop_pool = (snapshot.version, _read_shop_pool(snapshot))
    return current[1]


def _public_entities(session: Session, keys: set[str]) -> dict[str, Entity]:
    if not keys:
        return {}
    rows = session.scalars(select(Entity).where(Entity.key.in_(keys), public_condition()))
    return {entity.key: entity for entity in rows}


def catalog(session: Session) -> dict[str, Any]:
    pool = shop_pool(session)
    sold = _public_entities(session, set(pool))
    return {
        "crops": [
            {"id": entity.key, "min": low, "max": high} for entity, (low, high) in _crops(session)
        ],
        "shop": [{"id": key, "price": price} for key, price in pool.items() if key in sold],
        "limits": {"crops": MAX_CROPS, "shop": MAX_SHOP_ITEMS, "hours": LISTING_HOURS},
        "servers": {
            server: {
                "utcOffset": offset,
                "resetHours": list(RESET_LOCAL_HOURS),
                "priceChangeHours": list(PRICE_CHANGE_LOCAL_HOURS),
            }
            for server, offset in SERVER_UTC_OFFSET.items()
        },
    }


def _name_of(entity: Entity | None, key: str) -> str:
    return ((entity.name or {}).get("eng") if entity else None) or key


def _checked_crops(session: Session, crops: list[tuple[str, int]]) -> list[dict[str, Any]]:
    if len(crops) > MAX_CROPS:
        raise Invalid(f"A listing can have up to {MAX_CROPS} crop prices.")
    keys = [key for key, _price in crops]
    if len(set(keys)) != len(keys):
        raise Invalid("Each crop can be listed once.")
    ranges = {entity.key: (entity, bounds) for entity, bounds in _crops(session, set(keys))}
    checked = []
    for key, price in crops:
        if key not in ranges:
            raise Invalid(f"'{key}' is not a crop the Greenmarket buys.")
        entity, (low, high) = ranges[key]
        if not low <= price <= high:
            raise Invalid(
                f"The Greenmarket pays {low} to {high} for {_name_of(entity, key)}, not {price}."
            )
        checked.append({"id": key, "price": price})
    return checked


def _checked_shop(session: Session, shop: list[str]) -> list[str]:
    if len(shop) > MAX_SHOP_ITEMS:
        raise Invalid(f"A listing can have up to {MAX_SHOP_ITEMS} shop items.")
    if len(set(shop)) != len(shop):
        raise Invalid("Each shop item can be listed once.")
    pool = shop_pool(session)
    sold = _public_entities(session, {key for key in shop if key in pool})
    for key in shop:
        if key not in sold:
            raise Invalid(f"'{key}' is not in the daily stock of Glenn's Goods.")
    return list(shop)


def check_listing(
    session: Session,
    *,
    star_code: str,
    server: str,
    name: str,
    crops: list[tuple[str, int]],
    shop: list[str],
) -> CheckedListing:
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    checked = CheckedListing(
        star_code=clean_star_code(star_code),
        server=server,
        name=clean_text(name, NAME_MAX, "name"),
        crops=_checked_crops(session, crops),
        shop=_checked_shop(session, shop),
    )
    if not checked.crops and not checked.shop:
        raise Invalid("Add at least one crop price or shop item.")
    return checked


def _owned_by(owner: Owner) -> Any:
    if owner.user_id is not None:
        return MarketListing.user_id == owner.user_id
    if owner.ref_hash is not None:
        return MarketListing.owner_ref_hash == owner.ref_hash
    return MarketListing.token_hash == owner.token_hash


def find_listing(session: Session, owner: Owner, *, lock: bool = False) -> MarketListing | None:
    query = select(MarketListing).where(_owned_by(owner))
    return session.scalar(query.with_for_update() if lock else query)


def live_listing(session: Session, owners: list[Owner]) -> MarketListing | None:
    now = datetime.now(UTC)
    for owner in owners:
        listing = find_listing(session, owner)
        if listing is not None and listing.expires_at > now:
            return listing
    return None


def store_listing(session: Session, owner: Owner, checked: CheckedListing) -> MarketListing:
    now = datetime.now(UTC)
    session.execute(delete(MarketListing).where(MarketListing.expires_at <= now))
    listing = find_listing(session, owner, lock=True)
    if listing is None:
        listing = MarketListing(
            id=uuid.uuid4(),
            user_id=owner.user_id,
            token_hash=owner.token_hash,
            owner_ref_hash=owner.ref_hash,
        )
        session.add(listing)
    listing.star_code = checked.star_code
    listing.server = checked.server
    listing.name = checked.name
    listing.crops = checked.crops
    listing.shop = checked.shop
    listing.saved_at = now
    listing.expires_at = now + timedelta(hours=LISTING_HOURS)
    session.flush()
    return listing


def delete_listings(session: Session, owners: list[Owner]) -> None:
    if owners:
        session.execute(delete(MarketListing).where(or_(*(_owned_by(owner) for owner in owners))))


def _stamp(moment: datetime) -> str:
    return moment.astimezone(UTC).isoformat()


def _shop_is_current(listing: MarketListing, now: datetime) -> bool:
    return listing.saved_at >= last_reset(listing.server, now)


def _prices_are_current(listing: MarketListing, now: datetime) -> bool:
    return listing.saved_at >= last_price_change(listing.server, now)


def listing_payload(listing: MarketListing, now: datetime | None = None) -> dict[str, Any]:
    now = now or datetime.now(UTC)
    return {
        "id": str(listing.id),
        "starCode": listing.star_code,
        "name": listing.name,
        "server": listing.server,
        "crops": listing.crops if _prices_are_current(listing, now) else [],
        "shop": listing.shop if _shop_is_current(listing, now) else [],
        "savedAt": _stamp(listing.saved_at),
        "expiresAt": _stamp(listing.expires_at),
    }


def own_payload(listing: MarketListing) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        **listing_payload(listing, now),
        "cropsExpired": bool(listing.crops) and not _prices_are_current(listing, now),
        "shopExpired": bool(listing.shop) and not _shop_is_current(listing, now),
    }


def _live(session: Session, server: str | None, now: datetime) -> Any:
    query = select(MarketListing).where(MarketListing.expires_at > now)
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
    listings = []
    for listing in session.scalars(query.limit(SCAN_LIMIT)):
        payload = listing_payload(listing, now)
        if entity is None or _mentions(payload, entity):
            listings.append(payload)
        if len(listings) >= limit:
            break
    return {"listings": listings, "limit": limit, "now": _stamp(now)}


def _newest_per_planet(session: Session, server: str, now: datetime) -> list[MarketListing]:
    seen: set[str] = set()
    newest = []
    for listing in session.scalars(_live(session, server, now).limit(SCAN_LIMIT)):
        if listing.star_code not in seen:
            seen.add(listing.star_code)
            newest.append(listing)
    return newest


def _planet(listing: MarketListing) -> dict[str, Any]:
    return {
        "listingId": str(listing.id),
        "starCode": listing.star_code,
        "name": listing.name,
        "savedAt": _stamp(listing.saved_at),
    }


def _described(entity: Entity) -> dict[str, Any]:
    described: dict[str, Any] = {
        "id": entity.key,
        "kind": entity.kind,
        "slug": entity.slug or "",
        "name": entity.name,
    }
    if entity.icon:
        described["icon"] = entity.icon
    return described


def board(session: Session, server: str) -> dict[str, Any]:
    now = datetime.now(UTC)
    reset = last_reset(server, now)
    priced = last_price_change(server, now)
    listings = _newest_per_planet(session, server, now)
    paying: dict[str, list[dict[str, Any]]] = {}
    selling: dict[str, list[dict[str, Any]]] = {}
    for listing in listings:
        for crop in listing.crops if listing.saved_at >= priced else []:
            paying.setdefault(crop["id"], []).append({**_planet(listing), "price": crop["price"]})
        if listing.saved_at >= reset:
            for key in listing.shop:
                selling.setdefault(key, []).append(_planet(listing))

    ranges = {entity.key: (entity, bounds) for entity, bounds in _crops(session, set(paying))}
    crops = []
    for key, offers in paying.items():
        if key not in ranges:
            continue
        entity, (low, high) = ranges[key]
        offers.sort(key=lambda offer: -offer["price"])
        crops.append(
            {
                **_described(entity),
                "min": low,
                "max": high,
                "best": offers[0]["price"],
                "planets": len(offers),
                "offers": offers[:CROP_OFFERS],
            }
        )
    crops.sort(key=lambda crop: (-crop["best"] / max(crop["max"], 1), -crop["best"], crop["id"]))

    pool = shop_pool(session)
    sold = _public_entities(session, {key for key in selling if key in pool})
    shop = [
        {
            **_described(sold[key]),
            "price": pool[key],
            "planets": len(offers),
            "offers": offers[:SHOP_OFFERS],
        }
        for key, offers in selling.items()
        if key in sold
    ]
    shop.sort(key=lambda item: (-item["planets"], item["id"]))
    return {
        "server": server,
        "now": _stamp(now),
        "cropsSince": _stamp(priced),
        "cropsUntil": _stamp(next_turn(server, PRICE_CHANGE_LOCAL_HOURS, now)),
        "shopSince": _stamp(reset),
        "shopUntil": _stamp(next_turn(server, RESET_LOCAL_HOURS, now)),
        "planets": len(listings),
        "crops": crops,
        "shop": shop,
    }


def remove_listing(session: Session, actor: Actor, listing_id: uuid.UUID) -> None:
    require_admin(actor)
    listing = session.get(MarketListing, listing_id)
    if listing is None:
        raise NotFound("No such listing.")
    owner = Owner(listing.user_id, listing.token_hash, listing.owner_ref_hash)
    account = f" {listing.user_id}" if listing.user_id else ""
    star_code = listing.star_code
    session.delete(listing)
    session.flush()
    logger.warning(
        "market listing %s (Star Code %s, owned by %s%s) removed by admin %s at %s",
        listing_id,
        star_code,
        owner.kind,
        account,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )
