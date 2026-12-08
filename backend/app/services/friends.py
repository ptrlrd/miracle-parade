import logging
import re
import unicodedata
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import FriendCard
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

STAR_CODE = re.compile(r"[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]")
TLDS = (
    "com|net|org|gg|io|me|co|xyz|ru|cn|jp|kr|de|fr|uk|tv|ly|app|dev|info|link|site|top|club|"
    "shop|online|biz|cc|to|us|eu|tw|hk|id|vn|th|br|es|it|tr|in|live|fun|vip|page|store"
)
LINK = re.compile(rf"https?:|://|www\.|discord\.gg|discord\.com|[a-z0-9]\.(?:{TLDS})(?![a-z0-9])")
HIDDEN_CATEGORIES = ("Cc", "Cf", "Zl", "Zp", "Co", "Cs", "Cn")
STACKED_MARKS = re.compile(
    "[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{2,}"
)
DOT_LOOKALIKES = str.maketrans(dict.fromkeys("\u3002\uff61\u2024\u00b7\u2027", "."))


def clean_star_code(value: str) -> str:
    code = value.strip().upper()
    if not STAR_CODE.fullmatch(code):
        raise Invalid("A Star Code is 4 to 24 letters, digits or dashes.")
    return code


def clean_text(value: str, limit: int, label: str) -> str:
    text = " ".join(unicodedata.normalize("NFKC", value).split())
    hidden = any(unicodedata.category(char) in HIDDEN_CATEGORIES for char in text)
    if hidden or STACKED_MARKS.search(text):
        raise Invalid(f"The {label} has characters that cannot be used.")
    if len(text) > limit:
        raise Invalid(f"The {label} can be up to {limit} characters.")
    if "@" in text:
        raise Invalid(f"The {label} cannot have an @ mention.")
    if LINK.search(text.lower().translate(DOT_LOOKALIKES)):
        raise Invalid(f"The {label} cannot have a link or a web address.")
    return text


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Friend cards are for people, not bots.")


def card_payload(card: FriendCard) -> dict[str, Any]:
    return {
        "id": str(card.id),
        "starCode": card.star_code,
        "name": card.name,
        "server": card.server,
        "galaxy": card.galaxy,
        "note": card.note,
        "postedOn": card.saved_at.astimezone(UTC).date().isoformat(),
    }


def own_payload(card: FriendCard) -> dict[str, Any]:
    return {**card_payload(card), "expiresOn": card.expires_at.astimezone(UTC).date().isoformat()}


def list_cards(session: Session, server: str | None, galaxy: str | None) -> dict[str, Any]:
    query = select(FriendCard).where(FriendCard.expires_at > datetime.now(UTC))
    if server:
        query = query.where(FriendCard.server == server)
    if galaxy:
        query = query.where(FriendCard.galaxy == galaxy)
    cards = session.scalars(query.order_by(FriendCard.saved_at.desc()).limit(LIST_LIMIT)).all()
    return {"cards": [card_payload(card) for card in cards], "limit": LIST_LIMIT}


def _own(session: Session, actor: Actor) -> FriendCard | None:
    return session.scalar(
        select(FriendCard).where(
            FriendCard.user_id == actor.user_id, FriendCard.expires_at > datetime.now(UTC)
        )
    )


def my_card(session: Session, actor: Actor) -> dict[str, Any]:
    _require_person(actor)
    card = _own(session, actor)
    return {"card": own_payload(card) if card else None}


def save_card(
    session: Session,
    actor: Actor,
    *,
    star_code: str,
    name: str,
    server: str,
    galaxy: str,
    note: str,
) -> FriendCard:
    _require_person(actor)
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    if galaxy not in GALAXIES:
        raise Invalid("Pick a galaxy.")
    now = datetime.now(UTC)
    fields = {
        "star_code": clean_star_code(star_code),
        "name": clean_text(name, NAME_MAX, "name"),
        "server": server,
        "galaxy": galaxy,
        "note": clean_text(note, NOTE_MAX, "note"),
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
