import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import null, select
from sqlalchemy.orm import Session

from app import db as database
from app.models import (
    AnonymousPassport,
    AnonymousPassportReport,
    BlueprintCreator,
    MarketListing,
    MarketReport,
    User,
)
from app.security import new_token
from app.services import market, players, studio_look, uploads
from app.services.activities import checked_activities
from app.services.blueprint_social import (
    NEEDS_IN_GAME_NAME,
    NeedsInGameName,
    checked_neighbors,
    creator_from_game_profile,
)
from app.services.editing import Actor, Conflict, Forbidden, Invalid, NotFound
from app.services.friends import clean_text
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.anonymous_passport")

PASSPORT_DAYS = 30
PASSPORT_MAX_DAYS = 90
PURGE_BATCH = 10
CLEANUP_TIMEOUT = 5
ADMIN_LIST_LIMIT = 200
SAVES_PER_MINUTE = 6
SAVES_PER_DAY = 40
APPEARANCE_PER_MINUTE = 30
APPEARANCE_PER_DAY = 500
NEW_PER_DAY = 20


@dataclass(frozen=True)
class Details:
    player: dict[str, str]
    planet_name: str
    friends: list[str]
    show_uid: bool
    shape: str
    theme: str
    look: dict[str, Any] | None = None
    prices: dict[str, Any] | None = None
    prices_given: bool = False
    activities: list[str] | None = None
    frame: bool | None = None
    clear_look: bool = False


def checked_look(raw: dict[str, Any] | None) -> dict[str, Any] | None:
    if not raw or not raw.get("pieces"):
        return None
    try:
        studio = studio_look.manifest()
    except studio_look.LookUnavailable:
        return None
    if not studio_look.known_picks(studio, dict(raw["pieces"])):
        return None
    look = studio_look.with_starter(studio, {"pieces": dict(raw["pieces"])})
    look["pieces"] = studio_look.known_picks(studio, look["pieces"])
    skin = raw.get("skin")
    if isinstance(skin, str) and skin in studio.skins:
        look["skin"] = skin
    for key in ("hair_color", "eye_color"):
        value = raw.get(key)
        if isinstance(value, str) and value:
            look[key] = value
    return look


def check_details(
    session: Session,
    *,
    player: dict[str, str],
    planet_name: str,
    friends: list[str],
    show_uid: bool,
    shape: str,
    theme: str,
    look: dict[str, Any] | None = None,
    prices: tuple[str, list[tuple[str, int]]] | None = None,
    activities: list[str] | None = None,
    frame: bool | None = None,
    clear_look: bool = False,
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
        look=checked_look(look),
        prices=market.checked_passport_prices(session, *prices) if prices else None,
        prices_given=prices is not None,
        activities=checked_activities(activities) if activities is not None else None,
        frame=frame,
        clear_look=clear_look,
    )


def find(session: Session, token_hash: str, *, lock: bool = False) -> AnonymousPassport | None:
    query = select(AnonymousPassport).where(AnonymousPassport.token_hash == token_hash)
    return session.scalar(query.with_for_update() if lock else query)


def live(session: Session, token_hash: str) -> AnonymousPassport | None:
    row = find(session, token_hash)
    return row if row is not None and row.expires_at > datetime.now(UTC) else None


def purge_expired(batch: int | None = None) -> int:
    now = datetime.now(UTC)
    with database.SessionLocal() as session:
        rows = session.scalars(
            select(AnonymousPassport)
            .where(AnonymousPassport.expires_at <= now)
            .order_by(AnonymousPassport.expires_at)
            .limit(batch or PURGE_BATCH)
            .with_for_update(skip_locked=True)
        ).all()
        for row in rows:
            session.delete(row)
        session.commit()
    return len(rows)


def appearance_only(
    row: AnonymousPassport | None,
    *,
    player: dict[str, str],
    planet_name: str,
    friends: list[str],
    look: dict[str, Any] | None,
    prices_given: bool = False,
    activities: list[str] | None = None,
) -> bool:
    return (
        row is not None
        and row.expires_at > datetime.now(UTC)
        and look is None
        and not prices_given
        and (activities is None or activities == list(row.activities or []))
        and row.name == (player.get("name") or "").strip()
        and row.uid == (player.get("uid") or "").strip()
        and row.server == (player.get("server") or "")
        and row.star_code == (player.get("starCode") or "").strip()
        and row.neighbor == (player.get("neighbor") or "").strip()
        and row.planet_name == planet_name.strip()
        and list(row.friends) == friends
    )


def exists(session: Session, token_hash: str) -> bool:
    return live(session, token_hash) is not None


def store(session: Session, token_hash: str, details: Details) -> tuple[AnonymousPassport, bool]:
    now = datetime.now(UTC)
    row = find(session, token_hash, lock=True)
    if row is not None and (
        row.expires_at <= now or row.created_at + timedelta(days=PASSPORT_MAX_DAYS) <= now
    ):
        session.delete(row)
        session.flush()
        row = None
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
    row.expires_at = min(
        now + timedelta(days=PASSPORT_DAYS),
        row.created_at + timedelta(days=PASSPORT_MAX_DAYS),
    )
    if details.look is not None:
        row.look = details.look
    elif changed_uid or details.clear_look:
        row.look = None
    if details.activities is not None:
        row.activities = details.activities
    if details.frame is not None:
        row.frame = details.frame
    if details.prices_given:
        row.prices = details.prices
    elif changed_uid:
        row.prices = None
    session.flush()
    return row, created


def remove(session: Session, row: AnonymousPassport) -> None:
    session.delete(row)
    session.flush()


def clear_stored_photos(session: Session) -> int:
    rows = session.scalars(select(AnonymousPassport).where(AnonymousPassport.photo != "")).all()
    cleared = 0
    for row in rows:
        try:
            uploads.delete_object(f"{row.photo}.jpg", timeout=CLEANUP_TIMEOUT)
        except (uploads.UploadsOff, httpx.HTTPError):
            logger.warning("passport photo %s could not be deleted from storage", row.photo)
            continue
        row.photo, row.recipe = "", null()
        session.flush()
        cleared += 1
    return cleared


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
        "look": row.look,
        "frame": row.frame,
        "prices": market.passport_prices_state(session, row.prices),
        "activities": list(row.activities or []),
        "showUid": row.show_uid,
        "shape": "wide" if owner.kind == "minimal" else row.shape,
        "theme": market.shown_anonymous_theme(row),
        "hasUid": bool(row.uid),
        "kind": owner.kind,
        "expiresAt": row.expires_at.isoformat(),
        "hidden": market.anonymous_hidden(session, row),
    }


def account_has_passport(session: Session, user: User) -> bool:
    creator = session.get(BlueprintCreator, user.id)
    return bool(players.stored_player(user.planet) or (creator is not None and creator.neighbors))


def claim(
    session: Session, actor: Actor, user: User, row: AnonymousPassport, overwrite: bool
) -> dict[str, Any]:
    if actor.is_bot:
        raise Forbidden("Only a signed-in member claims a passport.")
    if market.anonymous_hidden(session, row):
        raise Forbidden("This passport is hidden after reports and cannot be claimed.")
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
    saved_look = (user.planet or {}).get("character") or {}
    if row.look and (overwrite or not saved_look.get("pieces")):
        planet["character"] = row.look
    user.planet = planet
    user.passport_show_uid = row.show_uid and bool(row.uid)
    user.passport_shape = row.shape
    user.passport_theme = row.theme
    if row.activities and (overwrite or not user.passport_activities):
        user.passport_activities = list(row.activities)
    if row.prices and (overwrite or not user.passport_prices):
        user.passport_prices = row.prices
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
    answer = {
        **market.passport_state(session, user),
        "player": players.stored_player(user.planet),
        "planetName": (user.planet or {}).get("name") or "",
        "character": (user.planet or {}).get("character") or None,
    }
    if refused:
        answer["friendsRefused"] = refused
    return answer


def missing() -> NotFound:
    return NotFound("There is no passport on this device.")


def hash_token(token: str | None) -> str | None:
    owner = market.token_owner(token)
    return owner.token_hash if owner else None


def by_reference(session: Session, reference: str) -> AnonymousPassport | None:
    try:
        wanted = AnonymousPassport.id == uuid.UUID(reference)
    except ValueError:
        wanted = AnonymousPassport.public_token == reference
    return session.scalar(select(AnonymousPassport).where(wanted))


def admin_list(session: Session, actor: Actor) -> dict[str, Any]:
    require_admin(actor)
    now = datetime.now(UTC)
    rows = session.scalars(
        select(AnonymousPassport)
        .where(AnonymousPassport.expires_at > now)
        .order_by(AnonymousPassport.saved_at.desc())
        .limit(ADMIN_LIST_LIMIT)
    ).all()
    return {
        "passports": [
            {
                "id": str(row.id),
                "token": row.public_token,
                "name": row.name,
                "starCode": row.star_code,
                "server": row.server,
                "createdAt": row.created_at.isoformat(),
                "savedAt": row.saved_at.isoformat(),
                "expiresAt": row.expires_at.isoformat(),
                "reports": market.anonymous_report_count(session, row.id),
                "hidden": market.anonymous_hidden(session, row),
            }
            for row in rows
        ],
        "hideAt": market.REPORTS_TO_HIDE,
    }


def admin_delete(session: Session, actor: Actor, reference: str) -> None:
    require_admin(actor)
    row = by_reference(session, reference)
    if row is None:
        raise NotFound("No such passport.")
    passport_id = row.id
    remove(session, row)
    logger.warning(
        "anonymous passport %s deleted by admin %s at %s",
        passport_id,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )


def _add_report(session: Session, row: AnonymousPassport, key: str, reason: str, note: str) -> None:
    known = session.scalar(
        select(AnonymousPassportReport.id).where(
            AnonymousPassportReport.passport_id == row.id,
            AnonymousPassportReport.reporter_hash == key,
        )
    )
    if known is None:
        session.add(
            AnonymousPassportReport(
                id=uuid.uuid4(),
                passport_id=row.id,
                reason=reason,
                note=note,
                reporter_hash=key,
                created_at=datetime.now(UTC),
            )
        )


def _mirror_to_listing(
    session: Session, row: AnonymousPassport, key: str, reason: str, note: str
) -> None:
    listing = session.scalar(
        select(MarketListing).where(
            MarketListing.token_hash == row.token_hash,
            MarketListing.expires_at > datetime.now(UTC),
        )
    )
    if listing is None:
        return
    known = session.scalar(
        select(MarketReport.id).where(
            MarketReport.listing_id == listing.id, MarketReport.reporter_hash == key
        )
    )
    if known is None:
        session.add(
            MarketReport(
                id=uuid.uuid4(),
                listing_id=listing.id,
                reason=reason,
                note=note,
                reporter_hash=key,
                source="site",
                created_at=datetime.now(UTC),
            )
        )


def report_with_listing(
    session: Session, listing_id: uuid.UUID, *, reporter: str, reason: str, note: str
) -> None:
    listing = session.get(MarketListing, listing_id)
    if listing is None or listing.token_hash is None:
        return
    row = find(session, listing.token_hash)
    if row is None or row.expires_at <= datetime.now(UTC):
        return
    _add_report(session, row, market.reporter_hash(reporter), reason, note)
    session.flush()


def report(
    session: Session, token: str, *, reporter: str, reason: str, note: str
) -> dict[str, Any]:
    if reason not in market.REPORT_REASONS:
        raise Invalid("Pick a reason.")
    cleaned = clean_text(note, market.REPORT_NOTE_MAX, "note")
    row = session.scalar(select(AnonymousPassport).where(AnonymousPassport.public_token == token))
    if row is None or row.expires_at <= datetime.now(UTC):
        raise NotFound("No such passport.")
    key = market.reporter_hash(reporter)
    known = session.scalar(
        select(AnonymousPassportReport.id).where(
            AnonymousPassportReport.passport_id == row.id,
            AnonymousPassportReport.reporter_hash == key,
        )
    )
    if known is not None:
        raise Conflict("You already reported this passport.")
    _add_report(session, row, key, reason, cleaned)
    _mirror_to_listing(session, row, key, reason, cleaned)
    session.flush()
    count = market.anonymous_report_count(session, row.id)
    return {
        "name": row.name,
        "reason": reason,
        "note": cleaned,
        "reports": count,
        "hidden": count >= market.REPORTS_TO_HIDE,
    }
