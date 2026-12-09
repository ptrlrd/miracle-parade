import io
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import storage
from app.models import PlanetShare, User
from app.services.editing import Actor, Forbidden, Invalid, NotFound, ServiceError
from app.services.friends import SERVERS, clean_text
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.planets")

MAX_BYTES = 8 * 1024 * 1024
MAX_SIDE = 8192
MAX_PIXELS = 40_000_000
PREVIEW_SIDE = 1280
THUMB_SIDE = 400
TITLE_MAX = 60
NOTE_MAX = 200
PER_MEMBER = 3
LIST_LIMIT = 60
UPLOADS_PER_MINUTE = 3
UPLOADS_PER_DAY = 10
DAY_SECONDS = 86_400
FORMATS = {
    "PNG": ("png", "image/png"),
    "JPEG": ("jpg", "image/jpeg"),
    "WEBP": ("webp", "image/webp"),
}
VARIANTS = ("original", "preview", "thumb")

Image.MAX_IMAGE_PIXELS = MAX_PIXELS


class Unavailable(ServiceError):
    status = 503


@dataclass(frozen=True)
class Picture:
    extension: str
    content_type: str
    width: int
    height: int
    preview: bytes
    thumb: bytes


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Planet shares are for people, not bots.")


def _store() -> storage.Storage:
    try:
        return storage.get_storage()
    except storage.StorageError as wrong:
        raise Unavailable("Planet sharing is not set up yet.") from wrong


def _webp(image: Image.Image, side: int, quality: int) -> bytes:
    copy = image.copy()
    copy.thumbnail((side, side), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    copy.save(out, "WEBP", quality=quality, method=4)
    return out.getvalue()


def read_picture(data: bytes) -> Picture:
    if not data:
        raise Invalid("Choose an image to upload.")
    if len(data) > MAX_BYTES:
        raise Invalid("The image can be up to 8 MB.")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            kind = probe.format
            width, height = probe.size
            probe.verify()
        if kind not in FORMATS:
            raise Invalid("Upload a PNG, JPEG or WebP image.")
        too_big = width > MAX_SIDE or height > MAX_SIDE or width * height > MAX_PIXELS
        if width < 16 or height < 16 or too_big:
            raise Invalid("That image is too small or too large.")
        with Image.open(io.BytesIO(data)) as opened:
            opened.seek(0)
            opened.load()
            clear = "A" in opened.getbands() or "transparency" in opened.info
            flat = opened.convert("RGBA" if clear else "RGB")
    except Invalid:
        raise
    except (Image.DecompressionBombError, OSError, ValueError, SyntaxError) as wrong:
        raise Invalid("That file is not an image we can read.") from wrong
    extension, content_type = FORMATS[kind]
    return Picture(
        extension=extension,
        content_type=content_type,
        width=width,
        height=height,
        preview=_webp(flat, PREVIEW_SIDE, 82),
        thumb=_webp(flat, THUMB_SIDE, 78),
    )


def object_key(share_id: uuid.UUID, variant: str, extension: str) -> str:
    name = f"original.{extension}" if variant == "original" else f"{variant}.webp"
    return f"planets/{share_id}/{name}"


def share_payload(share: PlanetShare, username: str | None) -> dict[str, Any]:
    return {
        "id": str(share.id),
        "title": share.title,
        "note": share.note,
        "server": share.server,
        "name": None if share.anonymous else username,
        "sharedOn": share.created_at.astimezone(UTC).date().isoformat(),
        "width": share.width,
        "height": share.height,
        "bytes": share.size_bytes,
        "format": share.extension,
    }


def own_payload(share: PlanetShare, username: str | None) -> dict[str, Any]:
    return {**share_payload(share, username), "status": share.status, "anonymous": share.anonymous}


def _with_names(query: Any) -> Any:
    return query.add_columns(User.username).join(User, User.id == PlanetShare.user_id)


def list_shares(session: Session, server: str | None) -> dict[str, Any]:
    query = _with_names(select(PlanetShare)).where(PlanetShare.status == "approved")
    if server:
        query = query.where(PlanetShare.server == server)
    rows = session.execute(query.order_by(PlanetShare.approved_at.desc()).limit(LIST_LIMIT)).all()
    return {"shares": [share_payload(share, name) for share, name in rows], "limit": LIST_LIMIT}


def my_shares(session: Session, actor: Actor) -> dict[str, Any]:
    _require_person(actor)
    rows = session.execute(
        _with_names(select(PlanetShare))
        .where(PlanetShare.user_id == actor.user_id)
        .order_by(PlanetShare.created_at.desc())
    ).all()
    return {
        "shares": [own_payload(share, name) for share, name in rows],
        "max": PER_MEMBER,
        "available": storage.storage_available(),
    }


def queue(session: Session, actor: Actor) -> dict[str, Any]:
    require_admin(actor)
    rows = session.execute(
        _with_names(select(PlanetShare))
        .where(PlanetShare.status == "pending")
        .order_by(PlanetShare.created_at)
    ).all()
    return {"shares": [{**own_payload(share, name), "uploader": name} for share, name in rows]}


def _visible(session: Session, share_id: uuid.UUID, viewer: Actor | None) -> PlanetShare:
    share = session.get(PlanetShare, share_id)
    if share is None:
        raise NotFound("No such planet share.")
    if share.status == "approved":
        return share
    allowed = viewer is not None and not viewer.is_bot
    if allowed and (viewer.user_id == share.user_id or viewer.role == "admin"):
        return share
    raise NotFound("No such planet share.")


def read_share(session: Session, share_id: uuid.UUID, viewer: Actor | None) -> dict[str, Any]:
    share = _visible(session, share_id, viewer)
    name = session.scalar(select(User.username).where(User.id == share.user_id))
    mine = viewer is not None and viewer.user_id == share.user_id
    return {**share_payload(share, name), "status": share.status, "mine": mine}


def read_file(
    session: Session, share_id: uuid.UUID, variant: str, viewer: Actor | None
) -> tuple[PlanetShare, bytes]:
    if variant not in VARIANTS:
        raise NotFound("No such file.")
    share = _visible(session, share_id, viewer)
    try:
        return share, _store().get(object_key(share.id, variant, share.extension))
    except storage.MissingObject as missing:
        raise NotFound("That file is gone.") from missing
    except storage.StorageError as wrong:
        raise Unavailable("The file could not be read right now.") from wrong


def upload(
    session: Session,
    actor: Actor,
    *,
    data: bytes,
    title: str,
    note: str,
    server: str,
    anonymous: bool,
) -> dict[str, Any]:
    _require_person(actor)
    store = _store()
    if server not in SERVERS:
        raise Invalid("Pick a server.")
    cleaned = clean_text(title, TITLE_MAX, "title")
    if not cleaned:
        raise Invalid("Give your planet a title.")
    remark = clean_text(note, NOTE_MAX, "note")
    held = session.scalar(
        select(func.count()).select_from(PlanetShare).where(PlanetShare.user_id == actor.user_id)
    )
    if (held or 0) >= PER_MEMBER:
        raise Invalid(f"You can share {PER_MEMBER} planets. Delete one first.")
    picture = read_picture(data)
    share = PlanetShare(
        id=uuid.uuid4(),
        user_id=actor.user_id,
        title=cleaned,
        note=remark,
        server=server,
        anonymous=anonymous,
        status="pending",
        extension=picture.extension,
        content_type=picture.content_type,
        size_bytes=len(data),
        width=picture.width,
        height=picture.height,
        created_at=datetime.now(UTC),
    )
    written: list[str] = []
    try:
        for variant, body, kind in (
            ("original", data, picture.content_type),
            ("preview", picture.preview, "image/webp"),
            ("thumb", picture.thumb, "image/webp"),
        ):
            key = object_key(share.id, variant, picture.extension)
            store.put(key, body, kind)
            written.append(key)
    except storage.StorageError as wrong:
        for key in written:
            _forget(store, key)
        raise Unavailable("The image could not be stored right now.") from wrong
    session.add(share)
    session.flush()
    name = session.scalar(select(User.username).where(User.id == actor.user_id))
    return {**own_payload(share, name), "uploader": name}


def _forget(store: storage.Storage, key: str) -> None:
    try:
        store.delete(key)
    except storage.StorageError as wrong:
        logger.warning("could not delete stored object %s: %s", key, wrong)


def _drop(session: Session, share: PlanetShare) -> None:
    keys = [object_key(share.id, variant, share.extension) for variant in VARIANTS]
    session.delete(share)
    session.flush()
    try:
        store = storage.get_storage()
    except storage.StorageError:
        return
    for key in keys:
        _forget(store, key)


def delete_own(session: Session, actor: Actor, share_id: uuid.UUID) -> None:
    _require_person(actor)
    share = session.get(PlanetShare, share_id)
    if share is None or share.user_id != actor.user_id:
        raise NotFound("No such planet share.")
    _drop(session, share)


def approve(session: Session, actor: Actor, share_id: uuid.UUID) -> dict[str, Any]:
    require_admin(actor)
    share = session.get(PlanetShare, share_id)
    if share is None:
        raise NotFound("No such planet share.")
    if share.status != "approved":
        share.status = "approved"
        share.approved_at = datetime.now(UTC)
        session.flush()
    name = session.scalar(select(User.username).where(User.id == share.user_id))
    return own_payload(share, name)


def remove(session: Session, actor: Actor, share_id: uuid.UUID) -> None:
    require_admin(actor)
    share = session.get(PlanetShare, share_id)
    if share is None:
        raise NotFound("No such planet share.")
    owner = share.user_id
    _drop(session, share)
    logger.warning(
        "planet share %s of account %s removed by admin %s at %s",
        share_id,
        owner,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )
