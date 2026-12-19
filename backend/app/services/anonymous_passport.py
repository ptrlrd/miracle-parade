import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AnonymousPassport, BlueprintCreator, User
from app.security import new_token
from app.services import market, players, uploads
from app.services.blueprint_social import (
    NEEDS_IN_GAME_NAME,
    NeedsInGameName,
    checked_neighbors,
    creator_from_game_profile,
)
from app.services.editing import Actor, Conflict, Forbidden, Invalid, NotFound

logger = logging.getLogger("miracleparade.anonymous_passport")

PASSPORT_DAYS = 30
SAVES_PER_MINUTE = 6
SAVES_PER_DAY = 40
NEW_PER_DAY = 3
PHOTOS_PER_HOUR = 3
PHOTOS_PER_DAY = 6
PHOTOS_PER_DAY_TOTAL = 300
PHOTO_PREFIX = "anon-passport"
DEFAULT_RECIPE: dict[str, Any] = {
    "v": 1,
    "bg": "sky",
    "pose": None,
    "at": 0,
    "view": {"turn": 0.41888, "tilt": 1.43117, "zoom": 1, "x": 0, "y": 0, "z": 0},
}


@dataclass(frozen=True)
class Details:
    player: dict[str, str]
    planet_name: str
    friends: list[str]
    show_uid: bool
    shape: str
    theme: str


def check_details(
    session: Session,
    *,
    player: dict[str, str],
    planet_name: str,
    friends: list[str],
    show_uid: bool,
    shape: str,
    theme: str,
    stored: AnonymousPassport | None = None,
) -> Details:
    if not (player.get("name") or "").strip():
        raise Invalid("Add your in-game name.")
    players.check_neighbor(session, player)
    kept = {"starCode": stored.star_code} if stored and stored.star_code else None
    player = players.check_star_code(player, kept)
    if show_uid and not player.get("uid"):
        raise Invalid("Add your UID first.")
    if shape not in market.PASSPORT_SHAPES:
        raise Invalid("Choose wide or tall.")
    if theme not in market.PASSPORT_THEMES:
        raise Invalid("Choose classic, sunset, night, starsea or paper.")
    return Details(
        player={key: player.get(key, "") for key in players.PLAYER_FIELDS},
        planet_name=planet_name.strip(),
        friends=checked_neighbors(session, friends),
        show_uid=show_uid,
        shape=shape,
        theme=theme,
    )


def find(session: Session, token_hash: str, *, lock: bool = False) -> AnonymousPassport | None:
    query = select(AnonymousPassport).where(AnonymousPassport.token_hash == token_hash)
    return session.scalar(query.with_for_update() if lock else query)


def live(session: Session, token_hash: str) -> AnonymousPassport | None:
    row = find(session, token_hash)
    return row if row is not None and row.expires_at > datetime.now(UTC) else None


def purge_expired(session: Session) -> None:
    now = datetime.now(UTC)
    rows = session.scalars(
        select(AnonymousPassport).where(AnonymousPassport.expires_at <= now)
    ).all()
    if not rows:
        return
    session.execute(delete(AnonymousPassport).where(AnonymousPassport.expires_at <= now))
    session.flush()
    for row in rows:
        market.forget_photo(row.photo)


def exists(session: Session, token_hash: str) -> bool:
    return live(session, token_hash) is not None


def store(session: Session, token_hash: str, details: Details) -> tuple[AnonymousPassport, bool]:
    purge_expired(session)
    now = datetime.now(UTC)
    row = find(session, token_hash, lock=True)
    created = row is None
    if row is None:
        row = AnonymousPassport(
            id=uuid.uuid4(),
            token_hash=token_hash,
            public_token=new_token()[:22],
            created_at=now,
        )
        session.add(row)
    changed_uid = row.uid != details.player["uid"]
    row.name = details.player["name"]
    row.uid = details.player["uid"]
    row.server = details.player["server"]
    row.star_code = details.player["starCode"]
    row.neighbor = details.player["neighbor"]
    row.planet_name = details.planet_name
    row.friends = details.friends
    row.show_uid = details.show_uid
    row.shape = details.shape
    row.theme = details.theme
    row.saved_at = now
    row.expires_at = now + timedelta(days=PASSPORT_DAYS)
    previous = ""
    if changed_uid and row.photo:
        previous, row.photo, row.recipe = row.photo, "", None
    session.flush()
    market.forget_photo(previous)
    return row, created


def photos_enabled() -> bool:
    return get_settings().anonymous_passport_photos and uploads.enabled()


def set_photo(session: Session, row: AnonymousPassport, raw: bytes) -> AnonymousPassport:
    if not get_settings().anonymous_passport_photos:
        raise uploads.UploadsOff("Pictures for passports made without an account are off.")
    if not row.uid:
        raise Invalid("Import your player from the UID first.")
    session.refresh(row, with_for_update=True)
    key = uploads.store_photo(f"{PHOTO_PREFIX}/{row.id}", raw)
    previous = row.photo
    row.photo = key
    row.recipe = DEFAULT_RECIPE
    session.flush()
    if previous != key:
        market.forget_photo(previous)
    return row


def clear_photo(session: Session, row: AnonymousPassport) -> AnonymousPassport:
    previous = row.photo
    row.photo = ""
    row.recipe = None
    session.flush()
    market.forget_photo(previous)
    return row


def remove(session: Session, row: AnonymousPassport) -> None:
    photo = row.photo
    session.delete(row)
    session.flush()
    market.forget_photo(photo)


def state(session: Session, row: AnonymousPassport) -> dict[str, Any]:
    owner = market.anonymous_owner(session, row)
    return {
        "token": row.public_token,
        "player": {
            "name": row.name,
            "uid": row.uid,
            "server": row.server,
            "starCode": row.star_code,
            "neighbor": row.neighbor,
        },
        "planetName": row.planet_name,
        "friends": list(row.friends),
        "photo": uploads.photo_url(row.photo) if row.photo else "",
        "recipe": row.recipe if row.photo else None,
        "showUid": row.show_uid,
        "shape": "wide" if owner.kind == "minimal" else row.shape,
        "theme": market.shown_anonymous_theme(row),
        "hasUid": bool(row.uid),
        "kind": owner.kind,
        "expiresAt": row.expires_at.isoformat(),
        "photosAvailable": photos_enabled(),
    }


def account_has_passport(session: Session, user: User) -> bool:
    creator = session.get(BlueprintCreator, user.id)
    return bool(
        players.stored_player(user.planet)
        or user.passport_photo
        or (creator is not None and creator.neighbors)
    )


def claim(
    session: Session, actor: Actor, user: User, row: AnonymousPassport, overwrite: bool
) -> dict[str, Any]:
    if actor.is_bot:
        raise Forbidden("Only a signed-in member claims a passport.")
    session.refresh(user, with_for_update=True)
    if not overwrite and account_has_passport(session, user):
        raise Conflict("Your account already has a passport.")
    planet = players.with_player(
        user.planet,
        {
            **{key: "" for key in players.PLAYER_FIELDS},
            **{
                "name": row.name,
                "uid": row.uid,
                "server": row.server,
                "starCode": row.star_code,
                "neighbor": row.neighbor,
            },
        },
    )
    if row.planet_name:
        planet["name"] = row.planet_name
    user.planet = planet
    user.passport_show_uid = row.show_uid and bool(row.uid)
    user.passport_shape = row.shape
    user.passport_theme = row.theme
    previous = ""
    if row.photo:
        previous = user.passport_photo
        user.passport_photo = row.photo
        user.passport_recipe = row.recipe
    token = row.public_token
    kept_friends = list(row.friends)
    session.delete(row)
    session.flush()
    if not user.passport_token:
        user.passport_token = token
    refused = None
    if kept_friends:
        try:
            creator_from_game_profile(session, Actor(user.id, user.role)).neighbors = kept_friends
        except NeedsInGameName:
            refused = NEEDS_IN_GAME_NAME
    session.flush()
    if previous and previous != user.passport_photo:
        market.forget_photo(previous)
    answer = {
        **market.passport_state(session, user),
        "player": players.stored_player(user.planet),
        "planetName": (user.planet or {}).get("name") or "",
    }
    if refused:
        answer["friendsRefused"] = refused
    return answer


def missing() -> NotFound:
    return NotFound("There is no passport on this device.")


def hash_token(token: str | None) -> str | None:
    owner = market.token_owner(token)
    return owner.token_hash if owner else None
