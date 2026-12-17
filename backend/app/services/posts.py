import logging
import re
import uuid
from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import CommunityPost
from app.services.editing import Actor, Forbidden, Invalid, NotFound
from app.services.friends import SERVERS, clean_star_code, clean_text
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.posts")

KINDS = ("event", "team")
POST_DAYS = {"event": 14, "team": 7}
EVENT_AHEAD_DAYS = 90
EVENT_GRACE = timedelta(hours=12)
LIST_LIMIT = 100
TITLE_MAX = 60
NOTE_MAX = 120
LINK_MAX = 200
SAVES_PER_MINUTE = 5

CODE = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{2,38}[A-Za-z0-9]")
HOST = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}")
UNSAFE_IN_LINK = re.compile(r"[\s<>\"'`\\^{}|\x00-\x1f\x7f]")


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Posts are for people, not bots.")


def clean_code(value: str, label: str = "code") -> str:
    code = value.strip()
    if not CODE.fullmatch(code):
        raise Invalid(f"The {label} is 4 to 40 letters, digits or dashes.")
    return code


def clean_link(value: str) -> str:
    link = value.strip()
    if len(link) > LINK_MAX:
        raise Invalid(f"The link can be up to {LINK_MAX} characters.")
    if UNSAFE_IN_LINK.search(link) or not link.isascii():
        raise Invalid("The link has characters that cannot be used.")
    try:
        parts = urlsplit(link)
        port = parts.port
    except ValueError as wrong:
        raise Invalid("The link is not a web address.") from wrong
    if parts.scheme != "https":
        raise Invalid("The link must start with https://.")
    if parts.username is not None or parts.password is not None or port is not None:
        raise Invalid("The link cannot carry a sign-in or a port.")
    if not HOST.fullmatch((parts.hostname or "").lower()):
        raise Invalid("The link is not a web address.")
    return link


def post_payload(post: CommunityPost) -> dict[str, Any]:
    return {
        "id": str(post.id),
        "kind": post.kind,
        "title": post.title,
        "code": post.code,
        "link": post.link,
        "server": post.server,
        "starCode": post.star_code,
        "note": post.note,
        "endsOn": post.ends_on.isoformat() if post.ends_on else None,
        "postedOn": post.saved_at.astimezone(UTC).date().isoformat(),
    }


def own_payload(post: CommunityPost) -> dict[str, Any]:
    return {**post_payload(post), "expiresOn": post.expires_at.astimezone(UTC).date().isoformat()}


def list_posts(session: Session, kind: str | None, server: str | None) -> dict[str, Any]:
    query = select(CommunityPost).where(CommunityPost.expires_at > datetime.now(UTC))
    if kind:
        query = query.where(CommunityPost.kind == kind)
    if server:
        query = query.where(CommunityPost.server == server)
    posts = session.scalars(query.order_by(CommunityPost.saved_at.desc()).limit(LIST_LIMIT)).all()
    return {"posts": [post_payload(post) for post in posts], "limit": LIST_LIMIT}


def my_posts(session: Session, actor: Actor) -> dict[str, Any]:
    _require_person(actor)
    found = session.scalars(
        select(CommunityPost).where(
            CommunityPost.user_id == actor.user_id, CommunityPost.expires_at > datetime.now(UTC)
        )
    ).all()
    by_kind = {post.kind: own_payload(post) for post in found}
    return {"posts": {kind: by_kind.get(kind) for kind in KINDS}}


def _event_end(ends_on: date | None, now: datetime) -> datetime:
    if ends_on is None:
        return now + timedelta(days=POST_DAYS["event"])
    today = now.date()
    if ends_on < today:
        raise Invalid("The end date has already passed.")
    if ends_on > today + timedelta(days=EVENT_AHEAD_DAYS):
        raise Invalid(f"The end date can be up to {EVENT_AHEAD_DAYS} days ahead.")
    return datetime.combine(ends_on + timedelta(days=1), time(0), UTC) + EVENT_GRACE


def save_post(
    session: Session,
    actor: Actor,
    *,
    kind: str,
    title: str,
    code: str = "",
    link: str = "",
    server: str = "",
    star_code: str = "",
    note: str = "",
    ends_on: date | None = None,
) -> CommunityPost:
    _require_person(actor)
    if kind not in KINDS:
        raise Invalid("Pick what kind of post this is.")
    now = datetime.now(UTC)
    cleaned = clean_text(title, TITLE_MAX, "title")
    if not cleaned:
        raise Invalid("Give the post a title.")
    fields: dict[str, Any] = {
        "title": cleaned,
        "code": "",
        "link": "",
        "server": "",
        "star_code": "",
        "note": clean_text(note, NOTE_MAX, "note"),
        "ends_on": None,
        "saved_at": now,
        "expires_at": now + timedelta(days=POST_DAYS[kind]),
    }
    if kind == "event":
        if bool(link.strip()) == bool(code.strip()):
            raise Invalid("Give an https link or an invite code, one of the two.")
        if link.strip():
            fields["link"] = clean_link(link)
        else:
            fields["code"] = clean_code(code, "invite code")
        fields["ends_on"] = ends_on
        fields["expires_at"] = _event_end(ends_on, now)
    else:
        if server not in SERVERS:
            raise Invalid("Pick a server.")
        fields["server"] = server
        current = session.scalar(
            select(CommunityPost.star_code).where(
                CommunityPost.user_id == actor.user_id, CommunityPost.kind == kind
            )
        )
        fields["star_code"] = clean_star_code(star_code, server, current)
    session.execute(delete(CommunityPost).where(CommunityPost.expires_at <= now))
    session.execute(
        insert(CommunityPost)
        .values(id=uuid.uuid4(), user_id=actor.user_id, kind=kind, **fields)
        .on_conflict_do_update(
            index_elements=[CommunityPost.user_id, CommunityPost.kind], set_=fields
        )
    )
    return session.scalars(
        select(CommunityPost)
        .where(CommunityPost.user_id == actor.user_id, CommunityPost.kind == kind)
        .execution_options(populate_existing=True)
    ).one()


def delete_own_post(session: Session, actor: Actor, kind: str) -> None:
    _require_person(actor)
    if kind not in KINDS:
        raise Invalid("Pick what kind of post this is.")
    session.execute(
        delete(CommunityPost).where(
            CommunityPost.user_id == actor.user_id, CommunityPost.kind == kind
        )
    )


def remove_post(session: Session, actor: Actor, post_id: uuid.UUID) -> None:
    require_admin(actor)
    post = session.get(CommunityPost, post_id)
    if post is None:
        raise NotFound("No such post.")
    owner = post.user_id
    session.delete(post)
    session.flush()
    logger.warning(
        "community post %s of account %s removed by admin %s at %s",
        post_id,
        owner,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )
