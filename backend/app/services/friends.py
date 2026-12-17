import logging
import re
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import plaintext
from app.models import BlueprintCreator, FriendCard
from app.services import player_fields
from app.services.editing import Actor, Forbidden, Invalid, NotFound
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.friends")

SERVERS = ("america", "europe", "asia", "tw")
GALAXIES = ("hexia", "taffeh")
CARD_DAYS = 14
LIST_LIMIT = 100
NAME_MAX = 20
NOTE_MAX = 120
SAVES_PER_MINUTE = 5

STAR_CODE_PREFIXES = {"america": "USA", "europe": "EUR", "asia": "ASIA", "tw": "THM"}
STAR_CODE_TAIL_MIN = 6
STAR_CODE_TAIL_MAX = 10
STAR_CODE = re.compile(
    rf"({'|'.join(STAR_CODE_PREFIXES.values())})-[A-Z0-9]{{{STAR_CODE_TAIL_MIN},{STAR_CODE_TAIL_MAX}}}"
)
STAR_CODE_HELP = (
    "A Star Code starts with USA, EUR, ASIA or THM, then a dash and 6 to 10 letters or digits, "
    "like USA-1234567908."
)


def star_code_server(code: str) -> str | None:
    prefix = code.strip().upper().split("-", 1)[0]
    for server, known in STAR_CODE_PREFIXES.items():
        if known == prefix:
            return server
    return None


def clean_star_code(value: str, server: str | None = None, stored: str | None = None) -> str:
    code = value.strip().upper()
    if stored is not None and code == stored.strip().upper():
        return code
    if not STAR_CODE.fullmatch(code):
        raise Invalid(STAR_CODE_HELP)
    if server and star_code_server(code) != server:
        raise Invalid(
            f"A Star Code for the {server} server starts with {STAR_CODE_PREFIXES[server]}-."
        )
    return code


def clean_text(value: str, limit: int, label: str) -> str:
    text = plaintext.tidy(value)
    if plaintext.has_unusable_characters(text):
        raise Invalid(f"The {label} has characters that cannot be used.")
    if len(text) > limit:
        raise Invalid(f"The {label} can be up to {limit} characters.")
    if objection := plaintext.contact_objection(text):
        raise Invalid(f"The {label} {objection}.")
    return text


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Friend cards are for people, not bots.")


def card_payload(card: FriendCard, profile: str | None = None) -> dict[str, Any]:
    return {
        "id": str(card.id),
        "starCode": card.star_code,
        "name": card.name,
        "server": card.server,
        "galaxy": card.galaxy,
        "note": card.note,
        "languages": list(card.languages),
        "lookingFor": list(card.looking_for),
        "playTime": card.play_time,
        "adult": card.adult,
        "profile": profile,
        "postedOn": card.saved_at.astimezone(UTC).date().isoformat(),
    }


def profile_handles(session: Session, cards: list[FriendCard]) -> dict[Any, str]:
    if not cards:
        return {}
    return dict(
        session.execute(
            select(BlueprintCreator.user_id, BlueprintCreator.handle).where(
                BlueprintCreator.user_id.in_([card.user_id for card in cards])
            )
        ).all()
    )


def own_payload(card: FriendCard, profile: str | None = None) -> dict[str, Any]:
    return {
        **card_payload(card, profile),
        "expiresOn": card.expires_at.astimezone(UTC).date().isoformat(),
    }


def list_cards(
    session: Session,
    server: str | None,
    galaxy: str | None,
    language: str | None = None,
    looking: str | None = None,
    time: str | None = None,
    adults: bool = False,
) -> dict[str, Any]:
    query = select(FriendCard).where(FriendCard.expires_at > datetime.now(UTC))
    if server:
        query = query.where(FriendCard.server == server)
    if galaxy:
        query = query.where(FriendCard.galaxy == galaxy)
    if language:
        query = query.where(FriendCard.languages.contains([language]))
    if looking:
        query = query.where(FriendCard.looking_for.contains([looking]))
    if time:
        query = query.where(FriendCard.play_time == time)
    if adults:
        query = query.where(FriendCard.adult.is_(True))
    cards = list(session.scalars(query.order_by(FriendCard.saved_at.desc()).limit(LIST_LIMIT)))
    handles = profile_handles(session, cards)
    return {
        "cards": [card_payload(card, handles.get(card.user_id)) for card in cards],
        "limit": LIST_LIMIT,
    }


def _own(session: Session, actor: Actor) -> FriendCard | None:
    return session.scalar(
        select(FriendCard).where(
            FriendCard.user_id == actor.user_id, FriendCard.expires_at > datetime.now(UTC)
        )
    )


def my_card(session: Session, actor: Actor) -> dict[str, Any]:
    _require_person(actor)
    card = _own(session, actor)
    handles = profile_handles(session, [card]) if card else {}
    return {"card": own_payload(card, handles.get(actor.user_id)) if card else None}


def save_card(
    session: Session,
    actor: Actor,
    *,
    star_code: str,
    name: str,
    server: str,
    galaxy: str,
    note: str,
    languages: list[str] | None = None,
    looking_for: list[str] | None = None,
    play_time: str = "",
    adult: bool = False,
) -> FriendCard:
    _require_person(actor)
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    if galaxy not in GALAXIES:
        raise Invalid("Pick a galaxy.")
    current = _own(session, actor)
    now = datetime.now(UTC)
    fields = {
        "star_code": clean_star_code(star_code, server, current.star_code if current else None),
        "name": clean_text(name, NAME_MAX, "name"),
        "server": server,
        "galaxy": galaxy,
        "note": clean_text(note, NOTE_MAX, "note"),
        "languages": player_fields.languages(languages),
        "looking_for": player_fields.looking_for(looking_for),
        "play_time": player_fields.play_time(play_time),
        "adult": bool(adult),
        "saved_at": now,
        "expires_at": now + timedelta(days=CARD_DAYS),
    }
    session.execute(delete(FriendCard).where(FriendCard.expires_at <= now))
    session.execute(
        insert(FriendCard)
        .values(id=uuid.uuid4(), user_id=actor.user_id, **fields)
        .on_conflict_do_update(index_elements=[FriendCard.user_id], set_=fields)
    )
    return session.scalars(
        select(FriendCard)
        .where(FriendCard.user_id == actor.user_id)
        .execution_options(populate_existing=True)
    ).one()


def delete_own_card(session: Session, actor: Actor) -> None:
    _require_person(actor)
    session.execute(delete(FriendCard).where(FriendCard.user_id == actor.user_id))


def remove_card(session: Session, actor: Actor, card_id: uuid.UUID) -> None:
    require_admin(actor)
    card = session.get(FriendCard, card_id)
    if card is None:
        raise NotFound("No such card.")
    owner = card.user_id
    session.delete(card)
    session.flush()
    logger.warning(
        "friend card %s of account %s removed by admin %s at %s",
        card_id,
        owner,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )
