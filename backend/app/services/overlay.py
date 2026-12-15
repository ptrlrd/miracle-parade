import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.kinds import ENTITY_KINDS
from app.models import OverlayLink, OverlayToken, User
from app.security import new_token, same, sha256
from app.services.editing import Conflict, Forbidden, Invalid, NotFound

TOKEN_PREFIX = "mpo_"
LINK_LIFETIME = timedelta(minutes=10)
REDELIVERY_WINDOW = timedelta(seconds=60)
TOKEN_IDLE_LIFETIME = timedelta(days=90)
TOKEN_MAX_LIFETIME = timedelta(days=365)
MAX_CODE_ATTEMPTS = 5
MIN_PORT = 1024
MAX_PORT = 65535
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_HALF = 3
MAX_FOUND = 10_000
MAX_FOUND_CHANGES = 2_000
MAX_ID = 120


def _now() -> datetime:
    return datetime.now(UTC)


def _code() -> str:
    letters = [secrets.choice(CODE_ALPHABET) for _ in range(CODE_HALF * 2)]
    return "".join(letters[:CODE_HALF]) + "-" + "".join(letters[CODE_HALF:])


def _plain_code(value: str) -> str:
    return "".join(c for c in value.upper() if c.isalnum())


def _link(session: Session, link_id: str, *, lock: bool = False) -> OverlayLink:
    try:
        key = uuid.UUID(link_id)
    except ValueError as exc:
        raise NotFound("This sign-in link does not exist.") from exc
    link = session.get(OverlayLink, key, with_for_update=lock)
    if link is None:
        raise NotFound("This sign-in link does not exist.")
    return link


def _expired(link: OverlayLink, now: datetime) -> bool:
    return link.expires_at <= now


def start_link(session: Session, port: int | None = None) -> tuple[OverlayLink, str]:
    if port is not None and not MIN_PORT <= port <= MAX_PORT:
        raise Invalid("Unknown port.")
    now = _now()
    session.execute(delete(OverlayLink).where(OverlayLink.expires_at < now - LINK_LIFETIME))
    secret = new_token()
    link = OverlayLink(
        poll_hash=sha256(secret),
        code=_code(),
        created_at=now,
        expires_at=now + LINK_LIFETIME,
        attempts=0,
        port=port,
    )
    session.add(link)
    session.flush()
    return link, secret


def link_view(session: Session, link_id: str) -> dict[str, str | bool]:
    link = _link(session, link_id)
    if link.claimed_at is not None:
        status = "claimed"
    elif link.approved_at is not None:
        status = "approved"
    elif _expired(link, _now()):
        status = "expired"
    else:
        status = "pending"
    return {
        "status": status,
        "expiresAt": link.expires_at.isoformat(),
        "handoff": link.port is not None,
    }


def approve(
    session: Session, link_id: str, user: User, code: str | None
) -> tuple[bool, dict[str, str | int] | None]:
    if user.is_bot:
        raise Forbidden("Bot accounts cannot link an overlay.")
    link = _link(session, link_id, lock=True)
    if link.approved_at is not None and link.user_id != user.id:
        raise Conflict("This sign-in link was already used.")
    now = _now()
    if link.approved_at is None and _expired(link, now):
        raise Invalid("This sign-in link has expired. Start again from the overlay.")
    if link.claimed_at is not None:
        if link.user_id == user.id:
            return True, None
        raise Conflict("This sign-in link was already used.")
    if link.port is not None and code is None:
        grant = new_token()
        link.grant_hash = sha256(grant)
        link.user_id = user.id
        link.approved_at = link.approved_at or now
        return True, {"port": link.port, "grant": grant}
    if link.approved_at is not None and link.grant_hash is None:
        return True, None
    if not secrets.compare_digest(_plain_code(code or ""), _plain_code(link.code)):
        link.attempts += 1
        if link.attempts >= MAX_CODE_ATTEMPTS:
            link.expires_at = now
        return False, None
    link.user_id = user.id
    link.grant_hash = None
    link.approved_at = link.approved_at or now
    return True, None


def _mint(session: Session, user: User, now: datetime) -> tuple[OverlayToken, str]:
    token = TOKEN_PREFIX + new_token()
    row = OverlayToken(
        user_id=user.id,
        token_hash=sha256(token),
        created_at=now,
        expires_at=now + TOKEN_IDLE_LIFETIME,
    )
    session.add(row)
    session.flush()
    return row, token


def _claim(
    session: Session, link: OverlayLink, now: datetime
) -> tuple[str, str | None, User | None]:
    if link.claimed_at is not None and now - link.claimed_at > REDELIVERY_WINDOW:
        return "expired", None, None
    user = session.get(User, link.user_id) if link.user_id else None
    if user is None:
        return "expired", None, None
    if link.token_id is not None:
        session.execute(
            update(OverlayToken)
            .where(OverlayToken.id == link.token_id, OverlayToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
    row, token = _mint(session, user, now)
    link.claimed_at = link.claimed_at or now
    link.token_id = row.id
    return "done", token, user


def poll(session: Session, link_id: str, secret: str) -> tuple[str, str | None, User | None]:
    link = _link(session, link_id, lock=True)
    if not same(link.poll_hash, sha256(secret)):
        raise NotFound("This sign-in link does not exist.")
    now = _now()
    if link.approved_at is None or link.user_id is None:
        return ("expired" if _expired(link, now) else "pending"), None, None
    if link.grant_hash is not None:
        return "approved", None, None
    return _claim(session, link, now)


def redeem(
    session: Session, link_id: str, secret: str, grant: str
) -> tuple[str, str | None, User | None]:
    link = _link(session, link_id, lock=True)
    if not same(link.poll_hash, sha256(secret)):
        raise NotFound("This sign-in link does not exist.")
    if link.port is None or link.grant_hash is None or not same(link.grant_hash, sha256(grant)):
        raise NotFound("This sign-in link does not exist.")
    return _claim(session, link, _now())


def _token_row(session: Session, token: str) -> OverlayToken | None:
    if not token.startswith(TOKEN_PREFIX):
        return None
    return session.scalar(select(OverlayToken).where(OverlayToken.token_hash == sha256(token)))


def user_for_token(session: Session, token: str) -> User | None:
    row = _token_row(session, token)
    now = _now()
    if (
        row is None
        or row.revoked_at is not None
        or row.expires_at <= now
        or row.created_at + TOKEN_MAX_LIFETIME <= now
    ):
        return None
    row.expires_at = min(now + TOKEN_IDLE_LIFETIME, row.created_at + TOKEN_MAX_LIFETIME)
    return row.user


def revoke(session: Session, token: str) -> None:
    row = _token_row(session, token)
    if row is not None and row.revoked_at is None:
        row.revoked_at = _now()


def active_tokens(session: Session, user: User) -> int:
    now = _now()
    return (
        session.scalar(
            select(func.count())
            .select_from(OverlayToken)
            .where(
                OverlayToken.user_id == user.id,
                OverlayToken.revoked_at.is_(None),
                OverlayToken.expires_at > now,
            )
        )
        or 0
    )


def revoke_all(session: Session, user: User) -> None:
    session.execute(
        update(OverlayToken)
        .where(OverlayToken.user_id == user.id, OverlayToken.revoked_at.is_(None))
        .values(revoked_at=_now())
    )


def update_found(
    session: Session, user: User, add: dict[str, str], remove: list[str]
) -> dict[str, str]:
    if len(add) + len(remove) > MAX_FOUND_CHANGES:
        raise Invalid("Too many changes at once.")
    for entry, kind in add.items():
        if not entry or len(entry) > MAX_ID or kind not in ENTITY_KINDS:
            raise Invalid("Unknown entry.")
    session.refresh(user, with_for_update=True)
    planet = dict(user.planet or {})
    found = dict(planet.get("found") or {})
    for entry in remove:
        found.pop(entry, None)
    found.update(add)
    if len(found) > MAX_FOUND:
        raise Invalid("Too many entries.")
    planet["found"] = found
    user.planet = planet
    return found
