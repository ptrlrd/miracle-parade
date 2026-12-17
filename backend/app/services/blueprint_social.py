import logging
import re
import secrets
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import plaintext
from app.models import (
    Blueprint,
    BlueprintCollection,
    BlueprintCollectionItem,
    BlueprintComment,
    BlueprintCommentReport,
    BlueprintCreator,
    BlueprintFollow,
    Entity,
    Notification,
    User,
)
from app.serialize import public_condition
from app.services import player_fields
from app.services.blueprints import (
    HIDE_AT_REPORTS,
    creator_card,
    creators_of,
    detail,
    payloads,
)
from app.services.editing import Actor, Forbidden, Invalid, NotFound
from app.services.friends import GALAXIES, SERVERS, clean_text
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.blueprints")

HANDLE = re.compile(r"[a-z0-9][a-z0-9_-]{2,19}")
RESERVED_HANDLES = frozenset(
    {"admin", "mods", "moderator", "miracleparade", "staff", "share", "me"}
)
NAME_MAX = 30
BIO_MAX = 160
PLANET_MAX = 20
GREETING_MAX = 60
NEIGHBORS_MAX = 3
WEARING_MAX = 20
HOME_LEVELS = range(1, 6)
COLLECTION_TITLE_MAX = 40
COLLECTION_NOTE_MAX = 200
COLLECTIONS_MAX = 50
COLLECTION_ITEMS_MAX = 500
COMMENT_MAX = 500
COMMENTS_SHOWN = 200
FOLLOWERS_NOTIFIED = 2000
INBOX_SIZE = 40
INBOX_KEEP = 300
SAVED_TITLE = "Saved"


def _person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("This is for people, not bots.")


def profile_payload(creator: BlueprintCreator) -> dict[str, Any]:
    return {
        "handle": creator.handle,
        "name": creator.name,
        "bio": creator.bio,
        "greeting": creator.greeting,
        "server": creator.server,
        "galaxy": creator.galaxy,
        "planetName": creator.planet_name,
        "homeLevel": creator.home_level,
        "languages": list(creator.languages),
        "lookingFor": list(creator.looking_for),
        "playTime": creator.play_time,
        "adult": creator.adult,
        "neighbors": list(creator.neighbors),
        "wearing": list(creator.wearing),
    }


BODY_LOOK_SLOTS = ("hair", "eyes", "eyebrows", "brows", "face", "blush")
BODY_LOOK_COLORS = ("skin", "hair_color", "eye_color")


def body_look(session: Session, creator: BlueprintCreator) -> dict[str, Any] | None:
    user = session.get(User, creator.user_id)
    saved = ((user.planet if user else None) or {}).get("character")
    if not isinstance(saved, dict):
        return None
    worn = saved.get("pieces") if isinstance(saved.get("pieces"), dict) else {}
    look: dict[str, Any] = {
        "pieces": {slot: worn[slot] for slot in BODY_LOOK_SLOTS if isinstance(worn.get(slot), int)}
    }
    for key in BODY_LOOK_COLORS:
        if isinstance(saved.get(key), str) and saved[key]:
            look[key] = saved[key]
    return look if look["pieces"] or len(look) > 1 else None


def _public_refs(session: Session, refs: Any, kind: str, most: int, label: str) -> list[str]:
    if refs is None:
        return []
    if not isinstance(refs, list) or not all(isinstance(each, str) for each in refs):
        raise Invalid(f"The {label} must be a list.")
    unique = list(dict.fromkeys(refs))
    if len(unique) > most:
        raise Invalid(f"Pick up to {most} for {label}.")
    if unique:
        known = set(
            session.scalars(
                select(Entity.key).where(
                    Entity.key.in_(unique), Entity.kind == kind, public_condition()
                )
            )
        )
        if missing := [ref for ref in unique if ref not in known]:
            raise Invalid(f"Unknown {kind}: {missing[0][:60]}.")
    return unique


def _choice(value: Any, allowed: tuple[str, ...], label: str) -> str:
    text = value or ""
    if text and text not in allowed:
        raise Invalid(f"Pick a {label} from the list.")
    return text


def _home_level(value: Any) -> int | None:
    if value is None or value == "":
        return None
    if not isinstance(value, int) or isinstance(value, bool) or value not in HOME_LEVELS:
        raise Invalid("Home level is a number from 1 to 5.")
    return value


def set_wearing(session: Session, actor: Actor, pieces: Any) -> dict[str, Any]:
    creator = _require_profile(session, actor)
    creator.wearing = _public_refs(session, pieces, "clothing", WEARING_MAX, "clothing")
    session.flush()
    return profile_payload(creator)


def checked_neighbors(session: Session, neighbors: Any) -> list[str]:
    return _public_refs(session, neighbors, "neighbor", NEIGHBORS_MAX, "neighbors")


NEEDS_IN_GAME_NAME = "no-in-game-name"
GENERATED_HANDLE_PREFIX = "player"
HANDLE_MAX = 20
SUFFIX_LIMIT = 1000
STEM_MAX = HANDLE_MAX - len(str(SUFFIX_LIMIT - 1))
HANDLE_ATTEMPTS = 5


class NeedsInGameName(Invalid):
    reason = NEEDS_IN_GAME_NAME


def _handle_stem(name: str) -> str:
    stem = re.sub(r"[^a-z0-9_-]", "", name.lower()).lstrip("_-")[:STEM_MAX].strip("_-")
    return stem if len(stem) >= 3 and stem not in RESERVED_HANDLES else ""


def _free_handle(session: Session, name: str, avoid: set[str]) -> str:
    def taken(handle: str) -> bool:
        return (
            handle in RESERVED_HANDLES
            or handle in avoid
            or session.scalar(
                select(BlueprintCreator.user_id).where(BlueprintCreator.handle == handle)
            )
            is not None
        )

    stem = _handle_stem(name)
    if stem and not taken(stem):
        return stem
    for number in range(2, SUFFIX_LIMIT) if stem else ():
        candidate = f"{stem}{number}"
        if not taken(candidate):
            return candidate
    while True:
        candidate = f"{GENERATED_HANDLE_PREFIX}{secrets.randbelow(900000) + 100000}"
        if not taken(candidate):
            return candidate


def _fitted(value: Any, limit: int, label: str) -> str:
    text = plaintext.tidy(value if isinstance(value, str) else "")[:limit].rstrip()
    try:
        return clean_text(text, limit, label)
    except Invalid:
        return ""


def creator_from_game_profile(session: Session, actor: Actor) -> BlueprintCreator:
    _person(actor)
    creator = session.get(BlueprintCreator, actor.user_id)
    if creator is not None:
        return creator
    user = session.get(User, actor.user_id)
    saved = ((user.planet if user else None) or {}).get("player")
    saved = saved if isinstance(saved, dict) else {}
    name = _fitted(saved.get("name"), NAME_MAX, "name")
    if not name:
        raise NeedsInGameName("Save your in-game name first, then pick your best friends.")
    planet = _fitted(((user.planet if user else None) or {}).get("name"), PLANET_MAX, "planet name")
    server = saved.get("server") or ""
    tried: set[str] = set()
    for _ in range(HANDLE_ATTEMPTS):
        handle = _free_handle(session, name, tried)
        creator = BlueprintCreator(
            user_id=actor.user_id,
            handle=handle,
            name=name,
            bio="",
            wearing=[],
            server=server if server in SERVERS else "",
            planet_name=planet,
            neighbors=[],
        )
        try:
            with session.begin_nested():
                session.add(creator)
                session.flush()
        except IntegrityError:
            if (existing := session.get(BlueprintCreator, actor.user_id)) is not None:
                return existing
            tried.add(handle)
            continue
        return creator
    raise Invalid("That name is busy right now. Try again in a moment.")


def set_neighbors(session: Session, actor: Actor, neighbors: Any) -> dict[str, Any]:
    refs = checked_neighbors(session, neighbors)
    creator = creator_from_game_profile(session, actor)
    creator.neighbors = refs
    session.flush()
    return profile_payload(creator)


def my_profile(session: Session, actor: Actor) -> dict[str, Any] | None:
    _person(actor)
    creator = session.get(BlueprintCreator, actor.user_id)
    return profile_payload(creator) if creator else None


def _require_profile(session: Session, actor: Actor) -> BlueprintCreator:
    _person(actor)
    creator = session.get(BlueprintCreator, actor.user_id)
    if creator is None:
        raise Invalid("Pick a creator name first.")
    return creator


def save_profile(session: Session, actor: Actor, body: dict[str, Any]) -> dict[str, Any]:
    _person(actor)
    handle = str(body.get("handle", "")).strip().lower()
    if not HANDLE.fullmatch(handle):
        raise Invalid(
            "A handle is 3 to 20 letters, numbers, - or _, starting with a letter or number."
        )
    if handle in RESERVED_HANDLES:
        raise Invalid("That handle is taken.")
    name = clean_text(body.get("name", ""), NAME_MAX, "name")
    if not name:
        raise Invalid("Give your creator profile a name.")
    creator = session.get(BlueprintCreator, actor.user_id)

    def given(field: str, default: Any) -> Any:
        if field in body:
            return body[field]
        return getattr(creator, field) if creator is not None else default

    bio = clean_text(given("bio", ""), BIO_MAX, "bio")
    details = {
        "greeting": clean_text(given("greeting", "") or "", GREETING_MAX, "greeting"),
        "server": _choice(given("server", ""), SERVERS, "server"),
        "galaxy": _choice(given("galaxy", ""), GALAXIES, "galaxy"),
        "planet_name": clean_text(given("planet_name", "") or "", PLANET_MAX, "planet name"),
        "home_level": _home_level(given("home_level", None)),
        "languages": player_fields.languages(given("languages", [])),
        "looking_for": player_fields.looking_for(given("looking_for", [])),
        "play_time": player_fields.play_time(given("play_time", "")),
        "adult": bool(given("adult", False)),
        "neighbors": _public_refs(
            session, given("neighbors", []), "neighbor", NEIGHBORS_MAX, "neighbors"
        ),
    }
    taken = session.scalar(
        select(BlueprintCreator.user_id).where(
            BlueprintCreator.handle == handle, BlueprintCreator.user_id != actor.user_id
        )
    )
    if taken:
        raise Invalid("That handle is taken.")
    if creator is None:
        creator = BlueprintCreator(
            user_id=actor.user_id, handle=handle, name=name, bio=bio, wearing=[], **details
        )
        session.add(creator)
    else:
        creator.handle, creator.name, creator.bio = handle, name, bio
        for field, value in details.items():
            setattr(creator, field, value)
    session.flush()
    return profile_payload(creator)


def _creator_by_handle(session: Session, handle: str) -> BlueprintCreator:
    creator = session.scalar(
        select(BlueprintCreator).where(BlueprintCreator.handle == handle.strip().lower())
    )
    if creator is None:
        raise NotFound("No such creator.")
    return creator


def creator_page(session: Session, handle: str) -> dict[str, Any]:
    creator = _creator_by_handle(session, handle)
    shown = (Blueprint.user_id == creator.user_id, Blueprint.hidden.is_(False))
    count, likes = session.execute(
        select(func.count(), func.coalesce(func.sum(Blueprint.likes), 0)).where(*shown)
    ).one()
    outfits = session.scalar(
        select(func.count()).select_from(Blueprint).where(*shown, Blueprint.kind == "outfit")
    )
    followers = session.scalar(
        select(func.count())
        .select_from(BlueprintFollow)
        .where(BlueprintFollow.creator_id == creator.user_id)
    )
    collections = session.scalars(
        select(BlueprintCollection)
        .where(
            BlueprintCollection.user_id == creator.user_id,
            BlueprintCollection.public.is_(True),
            BlueprintCollection.is_saved.is_(False),
        )
        .order_by(BlueprintCollection.updated_at.desc())
    ).all()
    return {
        "creator": profile_payload(creator),
        "look": body_look(session, creator),
        "since": creator.created_at.astimezone(UTC).date().isoformat(),
        "blueprints": (count or 0) - (outfits or 0),
        "outfits": outfits or 0,
        "likes": int(likes or 0),
        "followers": followers or 0,
        "collections": [_collection_summary(session, each) for each in collections],
    }


def follow(session: Session, actor: Actor, handle: str, following: bool) -> dict[str, Any]:
    _person(actor)
    creator = _creator_by_handle(session, handle)
    if creator.user_id == actor.user_id:
        raise Invalid("You can't follow yourself.")
    if following:
        added = session.execute(
            insert(BlueprintFollow)
            .values(follower_id=actor.user_id, creator_id=creator.user_id)
            .on_conflict_do_nothing()
        )
        if added.rowcount:
            notify(session, creator.user_id, "follow", actor.user_id)
    else:
        session.execute(
            delete(BlueprintFollow).where(
                BlueprintFollow.follower_id == actor.user_id,
                BlueprintFollow.creator_id == creator.user_id,
            )
        )
    session.flush()
    followers = session.scalar(
        select(func.count())
        .select_from(BlueprintFollow)
        .where(BlueprintFollow.creator_id == creator.user_id)
    )
    return {"following": following, "followers": followers or 0}


def following_ids(session: Session, actor: Actor) -> list[uuid.UUID]:
    _person(actor)
    return list(
        session.scalars(
            select(BlueprintFollow.creator_id).where(BlueprintFollow.follower_id == actor.user_id)
        )
    )


def following_handles(session: Session, actor: Actor) -> list[str]:
    ids = following_ids(session, actor)
    return [creator.handle for creator in creators_of(session, set(ids)).values()]


def announce_post(session: Session, blueprint: Blueprint) -> None:
    followers = session.scalars(
        select(BlueprintFollow.follower_id)
        .where(BlueprintFollow.creator_id == blueprint.user_id)
        .limit(FOLLOWERS_NOTIFIED)
    ).all()
    for follower in followers:
        notify(session, follower, "post", blueprint.user_id, blueprint_id=blueprint.id)
    if blueprint.remix_of:
        source = session.get(Blueprint, blueprint.remix_of)
        if source is not None:
            notify(session, source.user_id, "remix", blueprint.user_id, blueprint_id=blueprint.id)


def notify(
    session: Session,
    user_id: uuid.UUID,
    kind: str,
    actor_id: uuid.UUID | None,
    *,
    blueprint_id: uuid.UUID | None = None,
    comment_id: uuid.UUID | None = None,
) -> None:
    if actor_id is not None and actor_id == user_id:
        return
    if kind in ("like", "follow"):
        repeat = select(Notification.id).where(
            Notification.user_id == user_id,
            Notification.kind == kind,
            Notification.actor_id == actor_id,
            Notification.blueprint_id.is_(None)
            if blueprint_id is None
            else Notification.blueprint_id == blueprint_id,
        )
        if session.scalar(repeat.limit(1)) is not None:
            return
    session.add(
        Notification(
            user_id=user_id,
            kind=kind,
            actor_id=actor_id,
            blueprint_id=blueprint_id,
            comment_id=comment_id,
        )
    )


def inbox(session: Session, actor: Actor) -> dict[str, Any]:
    _person(actor)
    found = session.scalars(
        select(Notification)
        .where(Notification.user_id == actor.user_id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(INBOX_SIZE)
    ).all()
    unread = session.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == actor.user_id, Notification.read_at.is_(None))
    )
    creators = creators_of(session, {each.actor_id for each in found if each.actor_id})
    titles = dict(
        session.execute(
            select(Blueprint.id, Blueprint.title).where(
                Blueprint.id.in_({each.blueprint_id for each in found if each.blueprint_id})
            )
        ).all()
    )
    snippets = dict(
        session.execute(
            select(BlueprintComment.id, BlueprintComment.body).where(
                BlueprintComment.id.in_({each.comment_id for each in found if each.comment_id})
            )
        ).all()
    )
    return {
        "unread": unread or 0,
        "items": [
            {
                "id": each.id,
                "kind": each.kind,
                "by": creator_card(creators.get(each.actor_id)) if each.actor_id else None,
                "blueprint": {"id": str(each.blueprint_id), "title": titles[each.blueprint_id]}
                if each.blueprint_id in titles
                else None,
                "comment": snippets.get(each.comment_id, "")[:120] if each.comment_id else "",
                "at": each.created_at.astimezone(UTC).isoformat(),
                "read": each.read_at is not None,
            }
            for each in found
        ],
    }


def unread_count(session: Session, actor: Actor) -> int:
    _person(actor)
    return (
        session.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == actor.user_id, Notification.read_at.is_(None))
        )
        or 0
    )


def mark_read(session: Session, actor: Actor) -> None:
    _person(actor)
    session.execute(
        update(Notification)
        .where(Notification.user_id == actor.user_id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    keep = (
        select(Notification.id)
        .where(Notification.user_id == actor.user_id)
        .order_by(Notification.created_at.desc())
        .limit(INBOX_KEEP)
    )
    session.execute(
        delete(Notification).where(
            Notification.user_id == actor.user_id, Notification.id.not_in(keep)
        )
    )
    session.flush()


def _collection_summary(session: Session, collection: BlueprintCollection) -> dict[str, Any]:
    count = session.scalar(
        select(func.count())
        .select_from(BlueprintCollectionItem)
        .join(Blueprint, Blueprint.id == BlueprintCollectionItem.blueprint_id)
        .where(BlueprintCollectionItem.collection_id == collection.id, Blueprint.hidden.is_(False))
    )
    cover = session.scalar(
        select(Blueprint.images[1])
        .join(BlueprintCollectionItem, BlueprintCollectionItem.blueprint_id == Blueprint.id)
        .where(
            BlueprintCollectionItem.collection_id == collection.id,
            Blueprint.hidden.is_(False),
            func.cardinality(Blueprint.images) > 0,
        )
        .order_by(BlueprintCollectionItem.added_at.desc())
        .limit(1)
    )
    from app.services import uploads

    return {
        "id": str(collection.id),
        "title": SAVED_TITLE if collection.is_saved else collection.title,
        "note": collection.note,
        "public": collection.public,
        "saved": collection.is_saved,
        "count": count or 0,
        "cover": uploads.public_url(cover, "-640") if cover else None,
    }


def _saved_list(session: Session, actor: Actor) -> BlueprintCollection:
    found = session.scalar(
        select(BlueprintCollection).where(
            BlueprintCollection.user_id == actor.user_id, BlueprintCollection.is_saved.is_(True)
        )
    )
    if found is None:
        found = BlueprintCollection(
            id=uuid.uuid4(), user_id=actor.user_id, title=SAVED_TITLE, public=False, is_saved=True
        )
        session.add(found)
        session.flush()
    return found


def my_collections(session: Session, actor: Actor) -> dict[str, Any]:
    _person(actor)
    _saved_list(session, actor)
    found = session.scalars(
        select(BlueprintCollection)
        .where(BlueprintCollection.user_id == actor.user_id)
        .order_by(BlueprintCollection.is_saved.desc(), BlueprintCollection.updated_at.desc())
    ).all()
    members = session.execute(
        select(BlueprintCollectionItem.collection_id, BlueprintCollectionItem.blueprint_id).where(
            BlueprintCollectionItem.collection_id.in_([each.id for each in found])
        )
    ).all()
    holds: dict[str, list[str]] = {str(each.id): [] for each in found}
    for collection_id, blueprint_id in members:
        holds[str(collection_id)].append(str(blueprint_id))
    return {
        "collections": [
            {**_collection_summary(session, each), "holds": holds[str(each.id)]} for each in found
        ],
        "max": COLLECTIONS_MAX,
    }


def _collection_fields(body: dict[str, Any]) -> dict[str, Any]:
    title = clean_text(body.get("title", ""), COLLECTION_TITLE_MAX, "title")
    if not title:
        raise Invalid("Give the collection a name.")
    return {
        "title": title,
        "note": clean_text(body.get("note", ""), COLLECTION_NOTE_MAX, "note"),
        "public": bool(body.get("public", True)),
    }


def create_collection(session: Session, actor: Actor, body: dict[str, Any]) -> dict[str, Any]:
    _person(actor)
    owned = session.scalar(
        select(func.count())
        .select_from(BlueprintCollection)
        .where(BlueprintCollection.user_id == actor.user_id)
    )
    if (owned or 0) >= COLLECTIONS_MAX + 1:
        raise Invalid(f"You can have up to {COLLECTIONS_MAX} collections.")
    collection = BlueprintCollection(
        id=uuid.uuid4(), user_id=actor.user_id, **_collection_fields(body)
    )
    session.add(collection)
    session.flush()
    return _collection_summary(session, collection)


def _own_collection(
    session: Session, actor: Actor, collection_id: uuid.UUID
) -> BlueprintCollection:
    _person(actor)
    collection = session.get(BlueprintCollection, collection_id)
    if collection is None or collection.user_id != actor.user_id:
        raise NotFound("No such collection of yours.")
    return collection


def update_collection(
    session: Session, actor: Actor, collection_id: uuid.UUID, body: dict[str, Any]
) -> dict[str, Any]:
    collection = _own_collection(session, actor, collection_id)
    if collection.is_saved:
        raise Invalid("Your Saved list can't be renamed or shared.")
    for name, value in _collection_fields(body).items():
        setattr(collection, name, value)
    collection.updated_at = datetime.now(UTC)
    session.flush()
    return _collection_summary(session, collection)


def delete_collection(session: Session, actor: Actor, collection_id: uuid.UUID) -> None:
    collection = _own_collection(session, actor, collection_id)
    if collection.is_saved:
        raise Invalid("Your Saved list can't be deleted.")
    session.delete(collection)
    session.flush()


def collect(
    session: Session,
    actor: Actor,
    collection_id: uuid.UUID | None,
    blueprint_id: uuid.UUID,
    keep: bool,
) -> dict[str, Any]:
    collection = (
        _saved_list(session, actor)
        if collection_id is None
        else _own_collection(session, actor, collection_id)
    )
    if keep:
        detail(session, blueprint_id)
        held = session.scalar(
            select(func.count())
            .select_from(BlueprintCollectionItem)
            .where(BlueprintCollectionItem.collection_id == collection.id)
        )
        if (held or 0) >= COLLECTION_ITEMS_MAX:
            raise Invalid(f"A collection can hold up to {COLLECTION_ITEMS_MAX} blueprints.")
        session.execute(
            insert(BlueprintCollectionItem)
            .values(collection_id=collection.id, blueprint_id=blueprint_id)
            .on_conflict_do_nothing()
        )
    else:
        session.execute(
            delete(BlueprintCollectionItem).where(
                BlueprintCollectionItem.collection_id == collection.id,
                BlueprintCollectionItem.blueprint_id == blueprint_id,
            )
        )
    collection.updated_at = datetime.now(UTC)
    session.flush()
    return {"collection": str(collection.id), "kept": keep}


def collection_page(
    session: Session, actor: Actor | None, collection_id: uuid.UUID
) -> dict[str, Any]:
    collection = session.get(BlueprintCollection, collection_id)
    mine = actor is not None and collection is not None and collection.user_id == actor.user_id
    if collection is None or not (collection.public or mine):
        raise NotFound("No such collection.")
    found = session.scalars(
        select(Blueprint)
        .join(BlueprintCollectionItem, BlueprintCollectionItem.blueprint_id == Blueprint.id)
        .where(BlueprintCollectionItem.collection_id == collection.id, Blueprint.hidden.is_(False))
        .order_by(BlueprintCollectionItem.added_at.desc())
    ).all()
    owner = session.get(BlueprintCreator, collection.user_id)
    return {
        **_collection_summary(session, collection),
        "by": creator_card(owner),
        "mine": mine,
        "blueprints": payloads(session, list(found)),
    }


def comment_payload(comment: BlueprintComment, by: BlueprintCreator | None) -> dict[str, Any]:
    return {
        "id": str(comment.id),
        "parentId": str(comment.parent_id) if comment.parent_id else None,
        "body": comment.body,
        "by": creator_card(by),
        "at": comment.created_at.astimezone(UTC).isoformat(),
    }


def comments(session: Session, blueprint_id: uuid.UUID) -> list[dict[str, Any]]:
    detail(session, blueprint_id)
    found = session.scalars(
        select(BlueprintComment)
        .where(BlueprintComment.blueprint_id == blueprint_id, BlueprintComment.hidden.is_(False))
        .order_by(BlueprintComment.created_at)
        .limit(COMMENTS_SHOWN)
    ).all()
    creators = creators_of(session, {each.user_id for each in found})
    return [comment_payload(each, creators.get(each.user_id)) for each in found]


def _recount(session: Session, blueprint: Blueprint) -> None:
    blueprint.comments = (
        session.scalar(
            select(func.count())
            .select_from(BlueprintComment)
            .where(
                BlueprintComment.blueprint_id == blueprint.id, BlueprintComment.hidden.is_(False)
            )
        )
        or 0
    )


def add_comment(
    session: Session, actor: Actor, blueprint_id: uuid.UUID, body: dict[str, Any]
) -> dict[str, Any]:
    author = _require_profile(session, actor)
    blueprint = detail(session, blueprint_id)
    text = clean_text(body.get("body", ""), COMMENT_MAX, "comment")
    if not text:
        raise Invalid("Write something first.")
    parent = None
    if body.get("parentId"):
        try:
            parent = session.get(BlueprintComment, uuid.UUID(str(body["parentId"])))
        except ValueError:
            parent = None
        if parent is None or parent.blueprint_id != blueprint.id or parent.hidden:
            raise Invalid("The comment you replied to is gone.")
        if parent.parent_id is not None:
            parent = session.get(BlueprintComment, parent.parent_id)
    comment = BlueprintComment(
        id=uuid.uuid4(),
        blueprint_id=blueprint.id,
        user_id=actor.user_id,
        parent_id=parent.id if parent else None,
        body=text,
    )
    session.add(comment)
    session.flush()
    session.refresh(comment)
    _recount(session, blueprint)
    notify(
        session,
        blueprint.user_id,
        "comment",
        actor.user_id,
        blueprint_id=blueprint.id,
        comment_id=comment.id,
    )
    if parent is not None and parent.user_id != blueprint.user_id:
        notify(
            session,
            parent.user_id,
            "reply",
            actor.user_id,
            blueprint_id=blueprint.id,
            comment_id=comment.id,
        )
    session.flush()
    return comment_payload(comment, author)


def delete_comment(session: Session, actor: Actor, comment_id: uuid.UUID) -> None:
    _person(actor)
    comment = session.get(BlueprintComment, comment_id)
    if comment is None:
        raise NotFound("No such comment.")
    blueprint = session.get(Blueprint, comment.blueprint_id)
    allowed = actor.user_id in (comment.user_id, blueprint.user_id if blueprint else None)
    if not allowed:
        require_admin(actor)
    session.delete(comment)
    session.flush()
    if blueprint is not None:
        _recount(session, blueprint)
        session.flush()


def report_comment(session: Session, actor: Actor, comment_id: uuid.UUID) -> None:
    _person(actor)
    comment = session.get(BlueprintComment, comment_id)
    if comment is None or comment.hidden:
        raise NotFound("No such comment.")
    if comment.user_id == actor.user_id:
        raise Invalid("You can delete your own comment instead.")
    session.execute(
        insert(BlueprintCommentReport)
        .values(comment_id=comment.id, user_id=actor.user_id)
        .on_conflict_do_nothing()
    )
    comment.reports = (
        session.scalar(
            select(func.count())
            .select_from(BlueprintCommentReport)
            .where(BlueprintCommentReport.comment_id == comment.id)
        )
        or 0
    )
    if comment.reports >= HIDE_AT_REPORTS and not comment.hidden:
        comment.hidden = True
        logger.warning("comment %s hidden after %s reports", comment.id, comment.reports)
        blueprint = session.get(Blueprint, comment.blueprint_id)
        if blueprint is not None:
            _recount(session, blueprint)
    session.flush()


def feed(session: Session, actor: Actor, page: int) -> dict[str, Any]:
    from app.services.blueprints import listing

    return listing(session, sort="new", page=page, owners=following_ids(session, actor), kind=None)
