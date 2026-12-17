import logging
import re
import uuid
from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, literal, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import (
    Blueprint,
    BlueprintCreator,
    BlueprintLike,
    BlueprintReport,
    Entity,
    StudioCard,
)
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
KINDS = ("blueprint", "outfit")
OUTFIT_PIECE_KINDS = ("clothing",)
OUTFIT_PIECES_MAX = 30
LOOK = re.compile(r"[A-Za-z0-9_-]{8,400}")
QTY_MAX = 999
TITLE_MAX = 60
NOTE_MAX = 200
CREATOR_MAX = 30
OWN_MAX = 100
PAGE_SIZE = 24
USING_MAX = 12
HIDE_AT_REPORTS = 3
SIZES = {"small": (0, 15), "medium": (16, 35), "large": (36, None)}
SORTS = ("liked", "new", "trending")
IMAGES_MAX = 6
REMIXES_SHOWN = 12
PICKS_MAX = 6
PICKS_DAYS = 7
TRENDING_DAYS = 14
TRENDING_HALF_LIFE_HOURS = 72
QUERY_MAX = 60
SAVES_PER_MINUTE = 6
REF = re.compile(r"[a-z-]{2,20}\.[A-Za-z0-9_-]{1,40}")


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Blueprints are shared by people, not bots.")


def _picture(key: str) -> dict[str, str]:
    return {"large": uploads.public_url(key), "small": uploads.public_url(key, "-640")}


def creator_card(creator: BlueprintCreator | None) -> dict[str, str] | None:
    if creator is None:
        return None
    return {"handle": creator.handle, "name": creator.name}


def creators_of(session: Session, user_ids: set[uuid.UUID]) -> dict[uuid.UUID, BlueprintCreator]:
    if not user_ids:
        return {}
    found = session.scalars(select(BlueprintCreator).where(BlueprintCreator.user_id.in_(user_ids)))
    return {creator.user_id: creator for creator in found}


def look_cards(session: Session, found: list[Blueprint]) -> dict[str, str]:
    codes = {blueprint.look for blueprint in found if blueprint.look and not blueprint.images}
    if not codes:
        return {}
    cards = session.scalars(
        select(StudioCard).where(StudioCard.code.in_(codes), StudioCard.removed.is_(False))
    )
    return {card.code: uploads.object_url(card.key) for card in cards}


def payloads(session: Session, found: list[Blueprint]) -> list[dict[str, Any]]:
    creators = creators_of(session, {blueprint.user_id for blueprint in found})
    cards = look_cards(session, found)
    return [
        payload(blueprint, creators.get(blueprint.user_id), cards.get(blueprint.look))
        for blueprint in found
    ]


def payload(
    blueprint: Blueprint, by: BlueprintCreator | None = None, look_card: str | None = None
) -> dict[str, Any]:
    return {
        "lookCard": look_card,
        "id": str(blueprint.id),
        "kind": blueprint.kind,
        "look": blueprint.look,
        "server": blueprint.server,
        "title": blueprint.title,
        "code": blueprint.code,
        "note": blueprint.note,
        "creator": blueprint.creator,
        "placeTags": list(blueprint.place_tags),
        "styleTags": list(blueprint.style_tags),
        "pieces": list(blueprint.pieces),
        "pieceCount": blueprint.piece_count,
        "image": _picture(blueprint.images[0]) if blueprint.images else None,
        "images": [_picture(key) for key in blueprint.images],
        "by": creator_card(by),
        "remixOf": str(blueprint.remix_of) if blueprint.remix_of else None,
        "comments": blueprint.comments,
        "likes": blueprint.likes,
        "sharedOn": blueprint.created_at.astimezone(UTC).date().isoformat(),
    }


def own_payload(session: Session, blueprint: Blueprint) -> dict[str, Any]:
    return {**payloads(session, [blueprint])[0], "hidden": blueprint.hidden}


def detail_payload(session: Session, blueprint: Blueprint) -> dict[str, Any]:
    source = session.get(Blueprint, blueprint.remix_of) if blueprint.remix_of else None
    remixes = session.scalars(
        select(Blueprint)
        .where(Blueprint.remix_of == blueprint.id, Blueprint.hidden.is_(False))
        .order_by(Blueprint.likes.desc(), Blueprint.created_at.desc())
        .limit(REMIXES_SHOWN)
    ).all()
    return {
        **payloads(session, [blueprint])[0],
        "remixSource": payloads(session, [source])[0] if source and not source.hidden else None,
        "remixes": payloads(session, list(remixes)),
    }


def _tags(values: list[int], allowed: frozenset[int], most: int, label: str) -> list[int]:
    tags = list(dict.fromkeys(values))
    if len(tags) > most:
        raise Invalid(f"Pick up to {most} {label}.")
    if any(tag not in allowed for tag in tags):
        raise Invalid(f"One of the {label} is not a MiniCorner tag.")
    return tags


def clean_pieces(
    session: Session,
    pieces: list[dict[str, Any]],
    kinds: tuple[str, ...] = PIECE_KINDS,
    most: int = PIECES_MAX,
) -> list[dict[str, Any]]:
    outfit = kinds == OUTFIT_PIECE_KINDS
    counts: dict[str, int] = {}
    for piece in pieces:
        ref = str(piece.get("ref", ""))
        qty = piece.get("qty")
        if not REF.fullmatch(ref) or ref.split(".", 1)[0] not in kinds:
            raise Invalid(
                "A piece is not clothing."
                if outfit
                else "A piece is not furniture, a plant or an item."
            )
        if not isinstance(qty, int) or isinstance(qty, bool) or not 1 <= qty <= QTY_MAX:
            raise Invalid(f"Each piece needs a count from 1 to {QTY_MAX}.")
        counts[ref] = 1 if outfit else min(counts.get(ref, 0) + qty, QTY_MAX)
    if len(counts) > most:
        raise Invalid(
            f"An outfit can list up to {most} pieces."
            if outfit
            else f"A blueprint can list up to {most} different pieces."
        )
    if counts:
        known = set(
            session.scalars(
                select(Entity.key).where(
                    Entity.key.in_(counts), Entity.kind.in_(kinds), public_condition()
                )
            )
        )
        if missing := [ref for ref in counts if ref not in known]:
            raise Invalid(f"Unknown piece: {missing[0]}.")
    return [{"ref": ref, "qty": qty} for ref, qty in counts.items()]


def kind_of(body: dict[str, Any]) -> str:
    kind = body.get("kind") or "blueprint"
    if kind not in KINDS:
        raise Invalid("A post is a blueprint or an outfit.")
    return kind


def _outfit_fields(session: Session, body: dict[str, Any]) -> dict[str, Any]:
    title = clean_text(body.get("title", ""), TITLE_MAX, "title")
    if not title:
        raise Invalid("Give the outfit a name.")
    if body.get("code"):
        raise Invalid("An outfit has no blueprint code.")
    server = body.get("server") or ""
    if server and server not in SERVERS:
        raise Invalid("That server is not one of the game's servers.")
    if body.get("placeTags"):
        raise Invalid("Places and rooms are for blueprints.")
    look = str(body.get("look") or "").strip()
    if look and not LOOK.fullmatch(look):
        raise Invalid("That Outfit studio look could not be read.")
    pieces = clean_pieces(session, body.get("pieces", []), OUTFIT_PIECE_KINDS, OUTFIT_PIECES_MAX)
    if not look and not pieces:
        raise Invalid("Add an Outfit studio look or at least one piece of clothing.")
    return {
        "kind": "outfit",
        "look": look,
        "remix_of": _remix_source(session, body.get("remixOf"), "outfit"),
        "server": server,
        "title": title,
        "code": "",
        "note": clean_text(body.get("note", ""), NOTE_MAX, "note"),
        "creator": clean_text(body.get("creator", ""), CREATOR_MAX, "creator name"),
        "place_tags": [],
        "style_tags": _tags(body.get("styleTags", []), STYLE_TAGS, STYLES_MAX, "styles"),
        "pieces": pieces,
        "piece_count": len(pieces),
    }


def _fields(session: Session, body: dict[str, Any]) -> dict[str, Any]:
    if kind_of(body) == "outfit":
        return _outfit_fields(session, body)
    if body.get("look"):
        raise Invalid("Only outfits carry an Outfit studio look.")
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
        "kind": "blueprint",
        "look": "",
        "remix_of": _remix_source(session, body.get("remixOf"), "blueprint"),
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


def _remix_source(session: Session, value: Any, kind: str) -> uuid.UUID | None:
    if not value:
        return None
    try:
        source_id = uuid.UUID(str(value))
    except ValueError as wrong:
        raise Invalid("The blueprint this remixes was not found.") from wrong
    source = session.get(Blueprint, source_id)
    if source is None or source.hidden:
        raise Invalid("The blueprint this remixes was not found.")
    if source.kind != kind:
        raise Invalid("A remix has to be the same kind of post as the original.")
    return source.id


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
    from app.services import blueprint_social

    blueprint_social.announce_post(session, blueprint)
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
    fields = _fields(session, {**body, "kind": body.get("kind") or blueprint.kind})
    if fields["kind"] != blueprint.kind:
        raise Invalid("A post can't change between blueprint and outfit.")
    if fields["remix_of"] == blueprint.id:
        raise Invalid("A blueprint can't be a remix of itself.")
    for name, value in fields.items():
        setattr(blueprint, name, value)
    blueprint.updated_at = datetime.now(UTC)
    session.flush()
    return blueprint


def delete_own(session: Session, actor: Actor, blueprint_id: uuid.UUID) -> None:
    session.delete(_own(session, actor, blueprint_id))
    session.flush()


def _set_images(blueprint: Blueprint, keys: list[str]) -> None:
    blueprint.images = keys
    blueprint.image = keys[0] if keys else ""
    blueprint.updated_at = datetime.now(UTC)


def set_image(session: Session, actor: Actor, blueprint_id: uuid.UUID, raw: bytes) -> Blueprint:
    blueprint = _own(session, actor, blueprint_id)
    if len(blueprint.images) >= IMAGES_MAX:
        raise Invalid(f"A blueprint can have up to {IMAGES_MAX} pictures.")
    key = uploads.store_screenshot(f"blueprints/{blueprint.id}", raw)
    if key not in blueprint.images:
        _set_images(blueprint, [*blueprint.images, key])
    session.flush()
    return blueprint


def arrange_images(
    session: Session, actor: Actor, blueprint_id: uuid.UUID, order: list[int]
) -> Blueprint:
    blueprint = _own(session, actor, blueprint_id)
    keys = list(blueprint.images)
    if len(set(order)) != len(order) or any(not 0 <= at < len(keys) for at in order):
        raise Invalid("The picture order does not match this blueprint's pictures.")
    _set_images(blueprint, [keys[at] for at in order])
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
    q: str | None = None,
    creator: str | None = None,
    owners: list[uuid.UUID] | None = None,
    kind: str | None = "blueprint",
) -> dict[str, Any]:
    query = select(Blueprint).where(Blueprint.hidden.is_(False))
    if kind is not None:
        query = query.where(Blueprint.kind == kind)
    if q and (words := q.strip()[:QUERY_MAX]):
        escaped = words.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(Blueprint.title.ilike(f"%{escaped}%", escape="\\"))
    if creator:
        query = query.where(
            Blueprint.user_id.in_(
                select(BlueprintCreator.user_id).where(BlueprintCreator.handle == creator.lower())
            )
        )
    if owners is not None:
        query = query.where(Blueprint.user_id.in_(owners) if owners else literal(False))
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
    page = max(1, page)
    if sort == "trending":
        heat = trending_heat()
        query = query.outerjoin(heat, heat.c.blueprint_id == Blueprint.id)
        order = (
            func.coalesce(heat.c.heat, 0).desc(),
            Blueprint.likes.desc(),
            Blueprint.created_at.desc(),
        )
    elif sort == "new":
        order = (Blueprint.created_at.desc(),)
    else:
        order = (Blueprint.likes.desc(), Blueprint.created_at.desc())
    found = session.scalars(
        query.order_by(*order, Blueprint.id).offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
    ).all()
    return {
        "items": payloads(session, list(found)),
        "total": total,
        "page": page,
        "pageSize": PAGE_SIZE,
    }


def trending_heat():
    age_hours = func.extract("epoch", func.now() - BlueprintLike.created_at) / 3600
    return (
        select(
            BlueprintLike.blueprint_id,
            func.sum(func.power(0.5, age_hours / TRENDING_HALF_LIFE_HOURS)).label("heat"),
        )
        .where(BlueprintLike.created_at > func.now() - timedelta(days=TRENDING_DAYS))
        .group_by(BlueprintLike.blueprint_id)
        .subquery()
    )


def picks(session: Session, kind: str = "blueprint") -> list[dict[str, Any]]:
    recent = (
        select(BlueprintLike.blueprint_id, func.count().label("fresh"))
        .where(BlueprintLike.created_at > func.now() - timedelta(days=PICKS_DAYS))
        .group_by(BlueprintLike.blueprint_id)
        .subquery()
    )
    found = list(
        session.scalars(
            select(Blueprint)
            .join(recent, recent.c.blueprint_id == Blueprint.id)
            .where(Blueprint.hidden.is_(False), Blueprint.kind == kind)
            .order_by(recent.c.fresh.desc(), Blueprint.likes.desc(), Blueprint.created_at.desc())
            .limit(PICKS_MAX)
        ).all()
    )
    if len(found) < PICKS_MAX:
        seen = {blueprint.id for blueprint in found}
        found += [
            blueprint
            for blueprint in session.scalars(
                select(Blueprint)
                .where(Blueprint.hidden.is_(False), Blueprint.kind == kind)
                .order_by(Blueprint.likes.desc(), Blueprint.created_at.desc())
                .limit(PICKS_MAX * 2)
            ).all()
            if blueprint.id not in seen
        ][: PICKS_MAX - len(found)]
    return payloads(session, found)


def facets(session: Session, server: str | None = None) -> dict[str, Any]:
    query = select(Blueprint.place_tags, Blueprint.style_tags, Blueprint.piece_count).where(
        Blueprint.hidden.is_(False), Blueprint.kind == "blueprint"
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
        .where(
            Blueprint.hidden.is_(False),
            Blueprint.kind == "blueprint",
            Blueprint.pieces.contains([{"ref": ref}]),
        )
        .order_by(Blueprint.likes.desc(), Blueprint.created_at.desc())
        .limit(USING_MAX)
    ).all()
    return payloads(session, list(found))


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
        "blueprints": [own_payload(session, blueprint) for blueprint in found],
        "liked": [str(blueprint_id) for blueprint_id in liked],
        "max": OWN_MAX,
        "imagesMax": IMAGES_MAX,
        "uploads": uploads.enabled(),
    }


def like(session: Session, actor: Actor, blueprint_id: uuid.UUID, liked: bool) -> int:
    _require_person(actor)
    blueprint = detail(session, blueprint_id)
    if liked:
        added = session.execute(
            insert(BlueprintLike)
            .values(blueprint_id=blueprint.id, user_id=actor.user_id)
            .on_conflict_do_nothing()
        )
        if added.rowcount:
            from app.services import blueprint_social

            blueprint_social.notify(
                session, blueprint.user_id, "like", actor.user_id, blueprint_id=blueprint.id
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
