import logging
import re
import uuid
from collections import Counter
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import Blueprint, BlueprintLike, BlueprintReport, Entity
from app.serialize import public_condition
from app.services import uploads
from app.services.editing import Actor, Forbidden, Invalid, NotFound
from app.services.friends import SERVERS, clean_text
from app.services.posts import clean_code
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.blueprints")

PLACE_TAGS = frozenset([*range(101, 107), *range(1001, 1015), *range(1101, 1105)])
STYLE_TAGS = frozenset(range(1, 20))
PLACES_MAX = 2
STYLES_MAX = 2
PIECE_KINDS = ("furniture", "forage", "crop", "item")
PIECES_MAX = 150
QTY_MAX = 999
TITLE_MAX = 60
NOTE_MAX = 200
CREATOR_MAX = 30
OWN_MAX = 100
PAGE_SIZE = 24
USING_MAX = 12
HIDE_AT_REPORTS = 3
SIZES = {"small": (0, 15), "medium": (16, 35), "large": (36, None)}
SORTS = ("liked", "new")
SAVES_PER_MINUTE = 6
REF = re.compile(r"[a-z-]{2,20}\.[A-Za-z0-9_-]{1,40}")


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Blueprints are shared by people, not bots.")


def payload(blueprint: Blueprint) -> dict[str, Any]:
    return {
        "id": str(blueprint.id),
        "server": blueprint.server,
        "title": blueprint.title,
        "code": blueprint.code,
        "note": blueprint.note,
        "creator": blueprint.creator,
        "placeTags": list(blueprint.place_tags),
        "styleTags": list(blueprint.style_tags),
        "pieces": list(blueprint.pieces),
        "pieceCount": blueprint.piece_count,
        "image": {
            "large": uploads.public_url(blueprint.image),
            "small": uploads.public_url(blueprint.image, "-640"),
        }
        if blueprint.image
        else None,
        "likes": blueprint.likes,
        "sharedOn": blueprint.created_at.astimezone(UTC).date().isoformat(),
    }


def own_payload(blueprint: Blueprint) -> dict[str, Any]:
    return {**payload(blueprint), "hidden": blueprint.hidden}


def _tags(values: list[int], allowed: frozenset[int], most: int, label: str) -> list[int]:
    tags = list(dict.fromkeys(values))
    if len(tags) > most:
        raise Invalid(f"Pick up to {most} {label}.")
    if any(tag not in allowed for tag in tags):
        raise Invalid(f"One of the {label} is not a MiniCorner tag.")
    return tags


def clean_pieces(session: Session, pieces: list[dict[str, Any]]) -> list[dict[str, Any]]:
    counts: dict[str, int] = {}
    for piece in pieces:
        ref = str(piece.get("ref", ""))
        qty = piece.get("qty")
        if not REF.fullmatch(ref) or ref.split(".", 1)[0] not in PIECE_KINDS:
            raise Invalid("A piece is not furniture, a plant or an item.")
        if not isinstance(qty, int) or isinstance(qty, bool) or not 1 <= qty <= QTY_MAX:
            raise Invalid(f"Each piece needs a count from 1 to {QTY_MAX}.")
        counts[ref] = min(counts.get(ref, 0) + qty, QTY_MAX)
    if len(counts) > PIECES_MAX:
        raise Invalid(f"A blueprint can list up to {PIECES_MAX} different pieces.")
    if counts:
        known = set(
            session.scalars(
                select(Entity.key).where(
                    Entity.key.in_(counts), Entity.kind.in_(PIECE_KINDS), public_condition()
                )
            )
        )
        if missing := [ref for ref in counts if ref not in known]:
            raise Invalid(f"Unknown piece: {missing[0]}.")
    return [{"ref": ref, "qty": qty} for ref, qty in counts.items()]


def _fields(session: Session, body: dict[str, Any]) -> dict[str, Any]:
    if body.get("server") not in SERVERS:
        raise Invalid("Pick the server the blueprint was shared on.")
    title = clean_text(body.get("title", ""), TITLE_MAX, "title")
    if not title:
        raise Invalid("Give the blueprint a name.")
    places = _tags(body.get("placeTags", []), PLACE_TAGS, PLACES_MAX, "places")
    if not places:
        raise Invalid("Pick at least one place or room.")
    pieces = clean_pieces(session, body.get("pieces", []))
    return {
        "server": body["server"],
        "title": title,
        "code": clean_code(body.get("code", ""), "blueprint code"),
        "note": clean_text(body.get("note", ""), NOTE_MAX, "note"),
        "creator": clean_text(body.get("creator", ""), CREATOR_MAX, "creator name"),
        "place_tags": places,
        "style_tags": _tags(body.get("styleTags", []), STYLE_TAGS, STYLES_MAX, "styles"),
        "pieces": pieces,
        "piece_count": sum(piece["qty"] for piece in pieces),
    }


def create(session: Session, actor: Actor, body: dict[str, Any]) -> Blueprint:
    _require_person(actor)
    owned = session.scalar(
        select(func.count()).select_from(Blueprint).where(Blueprint.user_id == actor.user_id)
    )
    if (owned or 0) >= OWN_MAX:
        raise Invalid(f"You can share up to {OWN_MAX} blueprints. Delete one to add another.")
    blueprint = Blueprint(id=uuid.uuid4(), user_id=actor.user_id, **_fields(session, body))
    session.add(blueprint)
    session.flush()
    session.refresh(blueprint)
    return blueprint


def _own(session: Session, actor: Actor, blueprint_id: uuid.UUID) -> Blueprint:
    _require_person(actor)
    blueprint = session.get(Blueprint, blueprint_id)
    if blueprint is None or blueprint.user_id != actor.user_id:
        raise NotFound("No such blueprint of yours.")
    return blueprint


def update(
    session: Session, actor: Actor, blueprint_id: uuid.UUID, body: dict[str, Any]
) -> Blueprint:
    blueprint = _own(session, actor, blueprint_id)
    for name, value in _fields(session, body).items():
        setattr(blueprint, name, value)
    blueprint.updated_at = datetime.now(UTC)
    session.flush()
    return blueprint


def delete_own(session: Session, actor: Actor, blueprint_id: uuid.UUID) -> None:
    session.delete(_own(session, actor, blueprint_id))
    session.flush()


def set_image(session: Session, actor: Actor, blueprint_id: uuid.UUID, raw: bytes) -> Blueprint:
    blueprint = _own(session, actor, blueprint_id)
    blueprint.image = uploads.store_screenshot(f"blueprints/{blueprint.id}", raw)
    blueprint.updated_at = datetime.now(UTC)
    session.flush()
    return blueprint


def listing(
    session: Session,
    *,
    server: str | None = None,
    place: int | None = None,
    style: int | None = None,
    piece: str | None = None,
    size: str | None = None,
    sort: str = "liked",
    page: int = 1,
) -> dict[str, Any]:
    query = select(Blueprint).where(Blueprint.hidden.is_(False))
    if server:
        query = query.where(Blueprint.server == server)
    if place is not None:
        query = query.where(Blueprint.place_tags.any(place))
    if style is not None:
        query = query.where(Blueprint.style_tags.any(style))
    if piece:
        query = query.where(Blueprint.pieces.contains([{"ref": piece}]))
    if size in SIZES:
        least, most = SIZES[size]
        query = query.where(Blueprint.piece_count >= least)
        if most is not None:
            query = query.where(Blueprint.piece_count <= most)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    order = (
        (Blueprint.created_at.desc(),)
        if sort == "new"
        else (Blueprint.likes.desc(), Blueprint.created_at.desc())
    )
    page = max(1, page)
    found = session.scalars(
        query.order_by(*order, Blueprint.id).offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
    ).all()
    return {
        "items": [payload(blueprint) for blueprint in found],
        "total": total,
        "page": page,
        "pageSize": PAGE_SIZE,
    }


def facets(session: Session, server: str | None = None) -> dict[str, Any]:
    query = select(Blueprint.place_tags, Blueprint.style_tags, Blueprint.piece_count).where(
        Blueprint.hidden.is_(False)
    )
    if server:
        query = query.where(Blueprint.server == server)
    places: Counter[str] = Counter()
    styles: Counter[str] = Counter()
    sizes = dict.fromkeys(SIZES, 0)
    for place_tags, style_tags, piece_count in session.execute(query):
        places.update(str(tag) for tag in place_tags)
        styles.update(str(tag) for tag in style_tags)
        for name, (least, most) in SIZES.items():
            if piece_count >= least and (most is None or piece_count <= most):
                sizes[name] += 1
    return {"places": dict(places), "styles": dict(styles), "sizes": sizes}


def detail(session: Session, blueprint_id: uuid.UUID) -> Blueprint:
    blueprint = session.get(Blueprint, blueprint_id)
    if blueprint is None or blueprint.hidden:
        raise NotFound("No such blueprint.")
    return blueprint


def using(session: Session, ref: str) -> list[dict[str, Any]]:
    if not REF.fullmatch(ref):
        return []
    found = session.scalars(
        select(Blueprint)
        .where(Blueprint.hidden.is_(False), Blueprint.pieces.contains([{"ref": ref}]))
        .order_by(Blueprint.likes.desc(), Blueprint.created_at.desc())
        .limit(USING_MAX)
    ).all()
    return [payload(blueprint) for blueprint in found]


def mine(session: Session, actor: Actor) -> dict[str, Any]:
    _require_person(actor)
    found = session.scalars(
        select(Blueprint)
        .where(Blueprint.user_id == actor.user_id)
        .order_by(Blueprint.created_at.desc())
    ).all()
    liked = session.scalars(
        select(BlueprintLike.blueprint_id).where(BlueprintLike.user_id == actor.user_id)
    ).all()
    return {
        "blueprints": [own_payload(blueprint) for blueprint in found],
        "liked": [str(blueprint_id) for blueprint_id in liked],
        "max": OWN_MAX,
        "uploads": uploads.enabled(),
    }


def like(session: Session, actor: Actor, blueprint_id: uuid.UUID, liked: bool) -> int:
    _require_person(actor)
    blueprint = detail(session, blueprint_id)
    if liked:
        session.execute(
            insert(BlueprintLike)
            .values(blueprint_id=blueprint.id, user_id=actor.user_id)
            .on_conflict_do_nothing()
        )
    else:
        session.execute(
            delete(BlueprintLike).where(
                BlueprintLike.blueprint_id == blueprint.id,
                BlueprintLike.user_id == actor.user_id,
            )
        )
    blueprint.likes = (
        session.scalar(
            select(func.count())
            .select_from(BlueprintLike)
            .where(BlueprintLike.blueprint_id == blueprint.id)
        )
        or 0
    )
    session.flush()
    return blueprint.likes


def report(session: Session, actor: Actor, blueprint_id: uuid.UUID) -> None:
    _require_person(actor)
    blueprint = detail(session, blueprint_id)
    if blueprint.user_id == actor.user_id:
        raise Invalid("You can delete your own blueprint instead.")
    session.execute(
        insert(BlueprintReport)
        .values(blueprint_id=blueprint.id, user_id=actor.user_id)
        .on_conflict_do_nothing()
    )
    blueprint.reports = (
        session.scalar(
            select(func.count())
            .select_from(BlueprintReport)
            .where(BlueprintReport.blueprint_id == blueprint.id)
        )
        or 0
    )
    if blueprint.reports >= HIDE_AT_REPORTS and not blueprint.hidden:
        blueprint.hidden = True
        logger.warning("blueprint %s hidden after %s reports", blueprint.id, blueprint.reports)
    session.flush()


def remove(session: Session, actor: Actor, blueprint_id: uuid.UUID) -> None:
    require_admin(actor)
    blueprint = session.get(Blueprint, blueprint_id)
    if blueprint is None:
        raise NotFound("No such blueprint.")
    owner = blueprint.user_id
    session.delete(blueprint)
    session.flush()
    logger.warning(
        "blueprint %s of account %s removed by admin %s", blueprint_id, owner, actor.user_id
    )
