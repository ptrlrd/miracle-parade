import hashlib
import hmac
import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import String, cast, delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Entity, TradeListing, TradeReport
from app.serialize import public_condition
from app.services.editing import Actor, Conflict, Forbidden, Invalid, NotFound
from app.services.friends import SERVERS, clean_star_code, clean_text
from app.services.market import REPORTS_TO_HIDE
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
REPORT_REASONS = ("not_in_game", "rude_note", "wrong_code", "other")
REPORT_NOTE_MAX = 200
REPORT_LIST_LIMIT = 200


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
        "expiresOn": listing.expires_at.astimezone(UTC).date().isoformat(),
    }


def own_payload(listing: TradeListing, entity: Entity, hidden: bool = False) -> dict[str, Any]:
    return {
        **listing_payload(listing, entity),
        "hidden": hidden,
    }


def _hidden_listings() -> Any:
    return (
        select(TradeReport.listing_id)
        .group_by(TradeReport.listing_id)
        .having(func.count() >= REPORTS_TO_HIDE)
    )


def _joined(*, hide_reported: bool = True) -> Any:
    query = (
        select(TradeListing, Entity)
        .join(Entity, Entity.key == TradeListing.item)
        .where(TradeListing.expires_at > datetime.now(UTC), public_condition())
    )
    if hide_reported:
        query = query.where(TradeListing.id.not_in(_hidden_listings()))
    return query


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
        _joined(hide_reported=False)
        .where(TradeListing.user_id == actor.user_id)
        .order_by(TradeListing.saved_at.desc())
    ).all()
    counts = report_counts(session, [listing.id for listing, _entity in rows])
    return {
        "listings": [
            own_payload(listing, entity, counts.get(listing.id, 0) >= REPORTS_TO_HIDE)
            for listing, entity in rows
        ],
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


def reporter_hash(key: str) -> str:
    secret = get_settings().secret_key.encode()
    return hmac.new(secret, f"trade-report:{key}".encode(), hashlib.sha256).hexdigest()


def report_counts(session: Session, listing_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not listing_ids:
        return {}
    rows = session.execute(
        select(TradeReport.listing_id, func.count())
        .where(TradeReport.listing_id.in_(listing_ids))
        .group_by(TradeReport.listing_id)
    ).all()
    return {listing_id: count for listing_id, count in rows}


def report_listing(
    session: Session,
    listing_id: uuid.UUID,
    *,
    reporter: str,
    owner_id: uuid.UUID | None,
    reason: str,
    note: str,
) -> dict[str, Any]:
    if reason not in REPORT_REASONS:
        raise Invalid("Pick a reason.")
    cleaned = clean_text(note, REPORT_NOTE_MAX, "note")
    row = session.execute(_joined(hide_reported=False).where(TradeListing.id == listing_id)).first()
    if row is None:
        raise NotFound("No such listing.")
    listing, entity = row
    if owner_id is not None and listing.user_id == owner_id:
        raise Invalid("You cannot report your own listing.")
    key = reporter_hash(reporter)
    known = session.scalar(
        select(TradeReport.id).where(
            TradeReport.listing_id == listing_id, TradeReport.reporter_hash == key
        )
    )
    if known is not None:
        raise Conflict("You already reported this listing.")
    session.add(
        TradeReport(
            id=uuid.uuid4(),
            listing_id=listing_id,
            reason=reason,
            note=cleaned,
            reporter_hash=key,
            created_at=datetime.now(UTC),
        )
    )
    session.flush()
    count = report_counts(session, [listing_id])[listing_id]
    return {
        "listingId": str(listing.id),
        "reason": reason,
        "note": cleaned,
        "kind": listing.kind,
        "item": _item_payload(entity),
        "quantity": listing.quantity,
        "starCode": listing.star_code,
        "server": listing.server,
        "reports": count,
        "hidden": count >= REPORTS_TO_HIDE,
    }


def open_reports(session: Session, actor: Actor) -> dict[str, Any]:
    require_admin(actor)
    rows = session.execute(
        select(TradeReport, TradeListing, Entity)
        .join(TradeListing, TradeListing.id == TradeReport.listing_id)
        .join(Entity, Entity.key == TradeListing.item)
        .where(TradeListing.expires_at > datetime.now(UTC))
        .order_by(TradeReport.created_at.desc())
        .limit(REPORT_LIST_LIMIT)
    ).all()
    grouped: dict[uuid.UUID, dict[str, Any]] = {}
    for report, listing, entity in rows:
        entry = grouped.get(listing.id)
        if entry is None:
            entry = grouped[listing.id] = {
                **listing_payload(listing, entity),
                "listingId": str(listing.id),
                "reports": [],
            }
        entry["reports"].append(
            {
                "reason": report.reason,
                "note": report.note,
                "createdAt": report.created_at.astimezone(UTC).isoformat(timespec="seconds"),
            }
        )
    listings = list(grouped.values())
    for entry in listings:
        entry["hidden"] = len(entry["reports"]) >= REPORTS_TO_HIDE
    return {"listings": listings, "hideAt": REPORTS_TO_HIDE}


def dismiss_reports(session: Session, actor: Actor, listing_id: uuid.UUID) -> None:
    require_admin(actor)
    if session.get(TradeListing, listing_id) is None:
        raise NotFound("No such listing.")
    session.execute(delete(TradeReport).where(TradeReport.listing_id == listing_id))
    logger.warning(
        "reports on trade listing %s dismissed by admin %s at %s",
        listing_id,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )
