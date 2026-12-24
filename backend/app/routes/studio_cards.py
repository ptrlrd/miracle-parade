from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Path, Request
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import read_limiter, require_writer_request, write_limiter
from app.services import studio_cards, uploads
from app.services.editing import Actor

router = APIRouter(prefix="/api/editor/studio-cards", tags=["studio-cards"])

CODE = Path(pattern=r"^(?:n[0-9]{1,6}\.)?[A-Za-z0-9_-]{1,512}$")
IMAGE_TYPES = {"image/png", "image/webp", "image/jpeg"}


def _caller(request: Request) -> str:
    peer = request.client.host if request.client else "?"
    return request.headers.get("x-real-ip") or peer


@router.get("/{code}")
def card(request: Request, code: str = CODE, db: Session = Depends(get_session)) -> dict:
    caller = request.headers.get("x-real-ip")
    if caller:
        read_limiter.check(f"{caller}|studio-cards", get_settings().read_rate_limit_per_minute)
    return {"card": studio_cards.shown(db, code)}


async def card_body(request: Request) -> bytes:
    kind = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if kind not in IMAGE_TYPES:
        raise HTTPException(415, "Send the card as a PNG, WebP or JPEG.")
    length = request.headers.get("content-length", "")
    if length.isdigit() and int(length) > studio_cards.MAX_BYTES:
        raise HTTPException(413, "The picture can be up to 1.5 MB.")
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > studio_cards.MAX_BYTES:
            raise HTTPException(413, "The picture can be up to 1.5 MB.")
    return bytes(raw)


@router.post("/{code}")
def upload(
    request: Request,
    code: str = CODE,
    raw: bytes = Depends(card_body),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    studio_cards.require_code(code)
    found = studio_cards.existing(db, code)
    if found is not None:
        return {"card": studio_cards.payload(found), "stored": False}
    if not uploads.enabled():
        raise HTTPException(503, "Picture uploads are not available right now.")
    uploader = f"ip:{_caller(request)}"
    write_limiter.check(
        f"studio-card:{studio_cards.uploader_hash(uploader)}",
        studio_cards.UPLOADS_PER_HOUR,
        window=studio_cards.HOUR_SECONDS,
    )
    try:
        stored = studio_cards.store(db, code, raw, uploader=uploader)
    except uploads.UploadsOff as off:
        raise HTTPException(503, "Picture uploads are not available right now.") from off
    return {"card": studio_cards.payload(stored), "stored": True}


@router.post("/{code}/remove")
def remove(
    code: str = CODE,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    try:
        studio_cards.remove(db, actor, code)
    except uploads.UploadsOff as off:
        raise HTTPException(503, "Storage did not answer. Try again.") from off
    return {"removed": code}
