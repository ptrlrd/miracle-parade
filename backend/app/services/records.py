import logging
import uuid
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import CatchRecord, Entity, User
from app.serialize import public_condition
from app.services import datatables
from app.services.editing import SCOPE_RECORDS, Actor, Forbidden, Invalid, NotFound
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.records")

CATEGORIES = ("fish", "bug", "critter")
SIZE_TABLE = "creature-sizes"
SIZE_MAX = Decimal("9999.99")
CENT = Decimal("0.01")
TOP_PER_CREATURE = 10
SAVES_PER_MINUTE = 6
USERNAME_MAX = 80

_ranges: tuple[Any, dict[str, tuple[Decimal, Decimal]]] | None = None


def require_records_bot(actor: Actor) -> None:
    if not actor.is_bot or SCOPE_RECORDS not in actor.scopes:
        raise Forbidden("This API key lacks the records:write scope.")


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Catch records are for people, not bots.")


def _number(value: Any) -> Decimal | None:
    if isinstance(value, bool) or not isinstance(value, int | float | str):
        return None
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        return None
    return number if number.is_finite() else None


def size_ranges(session: Session) -> dict[str, tuple[Decimal, Decimal]]:
    global _ranges
    current = datatables.snapshot(session)
    if _ranges is not None and _ranges[0] == current.version:
        return _ranges[1]
    found: dict[str, tuple[Decimal, Decimal]] = {}
    table = next((each for each in current.tables if each.key == SIZE_TABLE), None)
    for section in (table.data.get("sections") or []) if table else []:
        for row in section.get("rows") or []:
            low, high = _number(row.get("min")), _number(row.get("max"))
            cells = row.get("creature")
            if low is None or high is None or low > high or not isinstance(cells, list):
                continue
            for cell in cells:
                if isinstance(cell, dict) and isinstance(cell.get("ref"), str):
                    found[cell["ref"]] = (low, high)
    _ranges = (current.version, found)
    return found


def clean_size(value: Any) -> Decimal:
    size = _number(value)
    if size is None:
        raise Invalid("Give the size in centimeters.")
    if size != size.quantize(CENT):
        raise Invalid("Give the size to two decimals at most.")
    if size <= 0 or size > SIZE_MAX:
        raise Invalid("That size is not possible.")
    return size.quantize(CENT, rounding=ROUND_HALF_UP)


def _creature(session: Session, key: str) -> Entity:
    entity = session.scalar(
        select(Entity).where(Entity.key == key, Entity.kind == "critter", public_condition())
    )
    if entity is None:
        raise Invalid("Pick a creature from the list.")
    return entity


def _range_payload(session: Session, key: str) -> dict[str, float] | None:
    bounds = size_ranges(session).get(key)
    return {"min": float(bounds[0]), "max": float(bounds[1])} if bounds else None


def _record_payload(record: CatchRecord, username: str | None) -> dict[str, Any]:
    return {
        "id": str(record.id),
        "sizeCm": float(record.size_cm),
        "name": None if record.anonymous else username,
        "caughtOn": record.saved_at.astimezone(UTC).date().isoformat(),
        "caughtAt": record.saved_at.astimezone(UTC).isoformat(),
    }


def _creature_payload(entity: Entity) -> dict[str, Any]:
    return {
        "id": entity.key,
        "slug": entity.slug or "",
        "name": entity.name,
        "category": (entity.game or {}).get("category") or "",
        "icon": entity.icon,
    }


def own_payload(session: Session, record: CatchRecord) -> dict[str, Any]:
    return {
        "id": str(record.id),
        "creature": record.creature,
        "sizeCm": float(record.size_cm),
        "anonymous": record.anonymous,
        "caughtOn": record.saved_at.astimezone(UTC).date().isoformat(),
        "caughtAt": record.saved_at.astimezone(UTC).isoformat(),
    }


def save_record(
    session: Session, user_id: uuid.UUID, *, creature: str, size_cm: Any, anonymous: bool | None
) -> dict[str, Any]:
    entity = _creature(session, creature)
    size = clean_size(size_cm)
    bounds = size_ranges(session).get(entity.key)
    if bounds is not None:
        low, high = bounds
        if size > high:
            raise Invalid(f"The biggest this creature gets is {high.normalize():f} cm.")
        if size < low:
            raise Invalid(f"The smallest this creature gets is {low.normalize():f} cm.")
    now = datetime.now(UTC)
    record = session.scalar(
        select(CatchRecord).where(
            CatchRecord.user_id == user_id, CatchRecord.creature == entity.key
        )
    )
    improved = record is None or size > record.size_cm
    if record is None:
        record = CatchRecord(
            id=uuid.uuid4(),
            user_id=user_id,
            creature=entity.key,
            size_cm=size,
            anonymous=bool(anonymous),
            saved_at=now,
        )
        session.add(record)
    elif size >= record.size_cm:
        if anonymous is not None:
            record.anonymous = anonymous
        if improved:
            record.size_cm = size
            record.saved_at = now
    session.flush()
    return {"record": own_payload(session, record), "improved": improved}


def save_own(
    session: Session, actor: Actor, *, creature: str, size_cm: Any, anonymous: bool | None
) -> dict[str, Any]:
    _require_person(actor)
    return save_record(
        session, actor.user_id, creature=creature, size_cm=size_cm, anonymous=anonymous
    )


def save_for_discord(
    session: Session,
    actor: Actor,
    discord_id: str,
    *,
    username: str,
    creature: str,
    size_cm: Any,
    anonymous: bool | None,
) -> dict[str, Any]:
    require_records_bot(actor)
    _creature(session, creature)
    user = session.scalar(select(User).where(User.discord_id == discord_id, User.is_bot.is_(False)))
    if user is None:
        user = User(discord_id=discord_id, username=username, role="member", planet={})
        session.add(user)
        session.flush()
    return save_record(session, user.id, creature=creature, size_cm=size_cm, anonymous=anonymous)


def my_records(session: Session, actor: Actor) -> dict[str, Any]:
    _require_person(actor)
    records = session.scalars(
        select(CatchRecord)
        .where(CatchRecord.user_id == actor.user_id)
        .order_by(CatchRecord.saved_at.desc())
    ).all()
    return {"records": [own_payload(session, record) for record in records]}


def delete_own(session: Session, actor: Actor, creature: str) -> None:
    _require_person(actor)
    session.execute(
        delete(CatchRecord).where(
            CatchRecord.user_id == actor.user_id, CatchRecord.creature == creature
        )
    )


def _ranked() -> Any:
    place = (
        func.row_number()
        .over(
            partition_by=CatchRecord.creature,
            order_by=(CatchRecord.size_cm.desc(), CatchRecord.saved_at, CatchRecord.id),
        )
        .label("place")
    )
    return select(CatchRecord.id, place).subquery()


def top_records(session: Session, category: str | None) -> dict[str, Any]:
    if category is not None and category not in CATEGORIES:
        raise Invalid("Pick fish, bugs or animals.")
    ranked = _ranked()
    query = (
        select(CatchRecord, Entity, User.username)
        .join(ranked, ranked.c.id == CatchRecord.id)
        .join(Entity, Entity.key == CatchRecord.creature)
        .join(User, User.id == CatchRecord.user_id)
        .where(ranked.c.place == 1, Entity.kind == "critter", public_condition())
        .order_by(Entity.catalog_no, Entity.key)
    )
    if category:
        query = query.where(Entity.game["category"].astext == category)
    return {
        "records": [
            {**_record_payload(record, username), "creature": _creature_payload(entity)}
            for record, entity, username in session.execute(query)
        ]
    }


def creature_records(session: Session, creature: str) -> dict[str, Any]:
    entity = session.scalar(
        select(Entity).where(Entity.key == creature, Entity.kind == "critter", public_condition())
    )
    if entity is None:
        raise NotFound("No such creature.")
    rows = session.execute(
        select(CatchRecord, User.username)
        .join(User, User.id == CatchRecord.user_id)
        .where(CatchRecord.creature == entity.key)
        .order_by(CatchRecord.size_cm.desc(), CatchRecord.saved_at, CatchRecord.id)
        .limit(TOP_PER_CREATURE)
    ).all()
    return {
        "creature": _creature_payload(entity),
        "range": _range_payload(session, entity.key),
        "records": [_record_payload(record, username) for record, username in rows],
    }


def remove_record(session: Session, actor: Actor, record_id: uuid.UUID) -> None:
    require_admin(actor)
    record = session.get(CatchRecord, record_id)
    if record is None:
        raise NotFound("No such record.")
    owner = record.user_id
    session.delete(record)
    session.flush()
    logger.warning(
        "catch record %s of account %s removed by admin %s at %s",
        record_id,
        owner,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )
