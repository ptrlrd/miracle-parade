import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import String, cast, delete, func, select
from sqlalchemy.orm import Session

from app.models import Entity, TradeListing
from app.serialize import public_condition
from app.services.editing import Actor, Forbidden, Invalid, NotFound
from app.services.friends import SERVERS, clean_star_code, clean_text
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.trades")

KINDS = ("sell", "wanted")
ITEM_KINDS = ("critter", "crop", "forage", "furniture", "clothing", "item", "recipe")
LISTING_DAYS = 7
PER_KIND = 5
LIST_LIMIT = 100
QUANTITY_MAX = 9999
PRICE_MAX = 9_999_999
NOTE_MAX = 120
SEARCH_MAX = 40
SAVES_PER_MINUTE = 5


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Trade listings are for people, not bots.")


def _item_payload(entity: Entity) -> dict[str, Any]:
    return {
        "id": entity.key,
        "kind": entity.kind,
        "slug": entity.slug or "",
        "name": entity.name,
        "icon": entity.icon,
    }


def listing_payload(listing: TradeListing, entity: Entity) -> dict[str, Any]:
    return {
        "id": str(listing.id),
        "kind": listing.kind,
        "item": _item_payload(entity),
        "quantity": listing.quantity,
        "price": listing.price,
        "server": listing.server,
        "starCode": listing.star_code,
        "note": listing.note,
        "postedOn": listing.saved_at.astimezone(UTC).date().isoformat(),
    }


def own_payload(listing: TradeListing, entity: Entity) -> dict[str, Any]:
    return {
        **listing_payload(listing, entity),
        "expiresOn": listing.expires_at.astimezone(UTC).date().isoformat(),
    }


def _joined() -> Any:
    return (
        select(TradeListing, Entity)
        .join(Entity, Entity.key == TradeListing.item)
        .where(TradeListing.expires_at > datetime.now(UTC), public_condition())
    )


def list_listings(
    session: Session, kind: str | None, server: str | None, search: str | None
) -> dict[str, Any]:
    query = _joined()
    if kind:
        query = query.where(TradeListing.kind == kind)
    if server:
        query = query.where(TradeListing.server == server)
    words = " ".join((search or "").split())[:SEARCH_MAX]
    if words:
        escaped = words.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(cast(Entity.name, String).ilike(f"%{escaped}%", escape="\\"))
    rows = session.execute(query.order_by(TradeListing.saved_at.desc()).limit(LIST_LIMIT)).all()
    return {
        "listings": [listing_payload(listing, entity) for listing, entity in rows],
        "limit": LIST_LIMIT,
    }


def my_listings(session: Session, actor: Actor) -> dict[str, Any]:
    _require_person(actor)
    rows = session.execute(
        _joined()
        .where(TradeListing.user_id == actor.user_id)
        .order_by(TradeListing.saved_at.desc())
    ).all()
    return {
        "listings": [own_payload(listing, entity) for listing, entity in rows],
        "perKind": PER_KIND,
    }


def add_listing(
    session: Session,
    actor: Actor,
    *,
    kind: str,
    item: str,
    quantity: int,
    price: int | None,
    server: str,
    star_code: str,
    note: str,
) -> dict[str, Any]:
    _require_person(actor)
    if kind not in KINDS:
        raise Invalid("Pick selling or wanted.")
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    if not 1 <= quantity <= QUANTITY_MAX:
        raise Invalid(f"The quantity is 1 to {QUANTITY_MAX}.")
    if price is not None and not 1 <= price <= PRICE_MAX:
        raise Invalid("That price is not possible.")
    entity = session.scalar(
        select(Entity).where(Entity.key == item, Entity.kind.in_(ITEM_KINDS), public_condition())
    )
    if entity is None:
        raise Invalid("Pick an item from the list.")
    code = clean_star_code(star_code, server)
    cleaned = clean_text(note, NOTE_MAX, "note")
    now = datetime.now(UTC)
    session.execute(delete(TradeListing).where(TradeListing.expires_at <= now))
    active = session.scalar(
        select(func.count())
        .select_from(TradeListing)
        .where(TradeListing.user_id == actor.user_id, TradeListing.kind == kind)
    )
    if (active or 0) >= PER_KIND:
        raise Invalid(f"You can have {PER_KIND} listings of this kind. Delete one first.")
    listing = TradeListing(
        id=uuid.uuid4(),
        user_id=actor.user_id,
        kind=kind,
        item=entity.key,
        quantity=quantity,
        price=price,
        server=server,
        star_code=code,
        note=cleaned,
        saved_at=now,
        expires_at=now + timedelta(days=LISTING_DAYS),
    )
    session.add(listing)
    session.flush()
    return own_payload(listing, entity)


def delete_own(session: Session, actor: Actor, listing_id: uuid.UUID) -> None:
    _require_person(actor)
    listing = session.get(TradeListing, listing_id)
    if listing is None or listing.user_id != actor.user_id:
        raise NotFound("No such listing.")
    session.delete(listing)


def remove_listing(session: Session, actor: Actor, listing_id: uuid.UUID) -> None:
    require_admin(actor)
    listing = session.get(TradeListing, listing_id)
    if listing is None:
        raise NotFound("No such listing.")
    owner = listing.user_id
    session.delete(listing)
    session.flush()
    logger.warning(
        "trade listing %s of account %s removed by admin %s at %s",
        listing_id,
        owner,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )
