import uuid
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    get_principal,
    read_limiter,
    require_actor,
    require_writer_request,
    write_limiter,
)
from app.services import notify, planet_shares
from app.services.editing import Actor, Invalid

router = APIRouter(prefix="/api/editor/planets", tags=["planets"])

Server = Literal["america", "europe", "asia", "tw"]
Variant = Literal["original", "preview", "thumb"]
PRIVATE_CACHE = "private, no-store"
PUBLIC_CACHE = "public, max-age=86400"


def _limit_reads(request: Request) -> None:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|planets", get_settings().read_rate_limit_per_minute * 4)


def _viewer(principal: Principal | None) -> Actor | None:
    return principal.actor if principal else None


@router.get(
    "/list",
    description="Approved planet shares, newest first, at most 60, optionally for one server.",
)
def listing(
    request: Request, server: Server | None = None, db: Session = Depends(get_session)
) -> dict[str, Any]:
    _limit_reads(request)
    return planet_shares.list_shares(db, server)


@router.get("/mine")
def mine(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return planet_shares.my_shares(db, actor)


@router.get("/queue")
def queue(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return planet_shares.queue(db, actor)


async def _body(request: Request) -> bytes:
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > planet_shares.MAX_BYTES:
        raise Invalid("The image can be up to 8 MB.")
    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > planet_shares.MAX_BYTES:
            raise Invalid("The image can be up to 8 MB.")
        chunks.append(chunk)
    return b"".join(chunks)


@router.post(
    "/upload",
    description="Share a planet: the request body is the image file itself (PNG, JPEG or WebP, "
    "at most 8 MB) and the details go in the query string.",
)
async def upload(
    request: Request,
    tasks: BackgroundTasks,
    title: str = Query(max_length=300),
    server: Server = Query(),
    note: str = Query("", max_length=900),
    anonymous: bool = False,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"planet-share:{actor.user_id}", planet_shares.UPLOADS_PER_MINUTE)
    write_limiter.check(
        f"planet-share-day:{actor.user_id}",
        planet_shares.UPLOADS_PER_DAY,
        window=planet_shares.DAY_SECONDS,
    )
    data = await _body(request)
    saved = await run_in_threadpool(
        planet_shares.upload,
        db,
        actor,
        data=data,
        title=title,
        note=note,
        server=server,
        anonymous=anonymous,
    )
    await run_in_threadpool(db.commit)
    tasks.add_task(notify.send, notify.planet_share_message(saved, get_settings().frontend_url))
    return {"share": {key: value for key, value in saved.items() if key != "uploader"}}


@router.get("/{share_id}", description="One planet share.")
def read(
    share_id: uuid.UUID,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return planet_shares.read_share(db, share_id, _viewer(principal))


@router.get(
    "/{share_id}/{variant}",
    description="A file of one planet share: the small thumbnail, the larger preview, "
    "or the original exactly as uploaded, which is always sent as a download.",
)
def file(
    share_id: uuid.UUID,
    variant: Variant,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> Response:
    _limit_reads(request)
    share, data = planet_shares.read_file(db, share_id, variant, _viewer(principal))
    headers = {
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": PUBLIC_CACHE if share.status == "approved" else PRIVATE_CACHE,
    }
    if variant != "original":
        return Response(data, media_type="image/webp", headers=headers)
    name = f"planet-{str(share.id)[:8]}.{share.extension}"
    headers["Content-Disposition"] = f'attachment; filename="{name}"'
    headers["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return Response(data, media_type="application/octet-stream", headers=headers)


@router.post("/{share_id}/delete")
def delete_mine(
    share_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    planet_shares.delete_own(db, actor, share_id)
    return {"deleted": str(share_id)}


@router.post("/{share_id}/approve")
def approve(
    share_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return {"share": planet_shares.approve(db, actor, share_id)}


@router.post("/{share_id}/remove")
def remove(
    share_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    planet_shares.remove(db, actor, share_id)
    return {"removed": str(share_id)}
