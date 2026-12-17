import base64
import binascii
import time
import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import GAME_LOCALES
from app.db import get_session
from app.deps import (
    Principal,
    get_principal,
    refund_scan,
    require_actor,
    require_writer_request,
    write_limiter,
)
from app.routes.blueprints import read_check
from app.services import blueprint_scan, blueprint_social, blueprints, scan_stats
from app.services.editing import Actor, Invalid

LOCALES = frozenset(GAME_LOCALES.split(","))

router = APIRouter(prefix="/api/editor/blueprints", tags=["blueprints"])


class ProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    handle: str = Field(max_length=40)
    name: str = Field(max_length=200)
    bio: str = Field("", max_length=1000)
    greeting: str = Field("", max_length=300)
    server: str = Field("", max_length=20)
    galaxy: str = Field("", max_length=20)
    planet_name: str = Field("", alias="planetName", max_length=200)
    home_level: int | None = Field(None, alias="homeLevel")
    languages: list[str] = Field(default_factory=list, max_length=20)
    looking_for: list[str] = Field(default_factory=list, alias="lookingFor", max_length=20)
    play_time: str = Field("", alias="playTime", max_length=20)
    adult: bool = False
    neighbors: list[str] = Field(default_factory=list, max_length=20)


class WearingIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pieces: list[str] = Field(max_length=60)


class NeighborsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    neighbors: list[str] = Field(max_length=20)


class FollowIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    following: bool


class CollectionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(max_length=200)
    note: str = Field("", max_length=1000)
    public: bool = True


class CollectIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    blueprint_id: uuid.UUID = Field(alias="blueprintId")
    collection_id: uuid.UUID | None = Field(None, alias="collectionId")
    keep: bool


class CommentIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    body: str = Field(max_length=2000)
    parent_id: uuid.UUID | None = Field(None, alias="parentId")


class OrderIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    order: list[int] = Field(max_length=blueprints.IMAGES_MAX)


class ScanIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: str = Field(max_length=12_000_000)
    locale: str = Field("eng", max_length=3)
    kind: Literal["blueprint", "outfit"] = "blueprint"


def picture_bytes(data: str) -> bytes:
    payload = data.split(",", 1)[1] if data.startswith("data:") else data
    try:
        return base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as wrong:
        raise Invalid("The picture could not be read.") from wrong


@router.post("/scan")
def scan(
    body: ScanIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"blueprint-scan:{actor.user_id}", 5)
    write_limiter.check(f"blueprint-scan-hour:{actor.user_id}", 30, window=3600)
    raw = picture_bytes(body.data)
    locale = body.locale if body.locale in LOCALES else "eng"
    source = "outfit-post" if body.kind == "outfit" else "blueprint"
    started = time.monotonic()
    try:
        found = blueprint_scan.scan(db, actor, raw, locale, body.kind)
    except blueprint_scan.ScanUnavailable as off:
        refund_scan(
            off,
            [f"blueprint-scan:{actor.user_id}", f"blueprint-scan-hour:{actor.user_id}"],
            str(actor.user_id),
        )
        scan_stats.record_now(db, source, True, "error")
        raise HTTPException(503, "Scanning is not available right now.") from off
    scan_stats.record(
        db,
        source,
        True,
        "shown",
        {
            "pictures": 1,
            "dress_up": 0,
            "ordinary": 1,
            "by_name": 0,
            "by_icon": 0,
            "by_visual": len(found["pieces"]),
            "found_nothing": len(found["unmatched"]),
            "skipped_covered": 0,
            "confidence": None,
        },
        round((time.monotonic() - started) * 1000),
    )
    return found


@router.get("/picks")
def picks(
    request: Request,
    kind: Literal["blueprint", "outfit"] = "blueprint",
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    read_check(request)
    return {"blueprints": blueprints.picks(db, kind)}


@router.get("/feed")
def feed(
    page: int = Query(1, ge=1, le=500),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return blueprint_social.feed(db, actor, page)


@router.get("/me")
def me(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return {
        "profile": blueprint_social.my_profile(db, actor),
        "following": blueprint_social.following_handles(db, actor),
        "unread": blueprint_social.unread_count(db, actor),
    }


@router.post("/me")
def save_me(
    body: ProfileIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"creator:{actor.user_id}", 6)
    return {
        "profile": blueprint_social.save_profile(db, actor, body.model_dump(exclude_unset=True))
    }


@router.post("/me/wearing")
def save_wearing(
    body: WearingIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"creator-wearing:{actor.user_id}", 20)
    return {"profile": blueprint_social.set_wearing(db, actor, body.pieces)}


@router.post("/me/neighbors")
def save_neighbors(
    body: NeighborsIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"creator-neighbors:{actor.user_id}", 20)
    return {"profile": blueprint_social.set_neighbors(db, actor, body.neighbors)}


@router.get("/creators/{handle}")
def creator(handle: str, request: Request, db: Session = Depends(get_session)) -> dict[str, Any]:
    read_check(request)
    return blueprint_social.creator_page(db, handle[:40])


@router.post("/creators/{handle}/follow")
def follow(
    handle: str,
    body: FollowIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"follow:{actor.user_id}", 30)
    return blueprint_social.follow(db, actor, handle[:40], body.following)


@router.get("/notifications")
def notifications(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)):
    return blueprint_social.inbox(db, actor)


@router.post("/notifications/read")
def read_notifications(
    actor: Actor = Depends(require_writer_request), db: Session = Depends(get_session)
) -> dict[str, Any]:
    blueprint_social.mark_read(db, actor)
    return {"unread": 0}


@router.get("/collections/mine")
def my_collections(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)):
    return blueprint_social.my_collections(db, actor)


@router.post("/collections")
def create_collection(
    body: CollectionIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"collection:{actor.user_id}", 10)
    return {"collection": blueprint_social.create_collection(db, actor, body.model_dump())}


@router.post("/collect")
def collect(
    body: CollectIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"collect:{actor.user_id}", 60)
    return blueprint_social.collect(db, actor, body.collection_id, body.blueprint_id, body.keep)


@router.get("/collections/{collection_id}")
def collection(
    collection_id: uuid.UUID,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    read_check(request)
    actor = principal.actor if principal else None
    return blueprint_social.collection_page(db, actor, collection_id)


@router.post("/collections/{collection_id}")
def update_collection(
    collection_id: uuid.UUID,
    body: CollectionIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    saved = blueprint_social.update_collection(db, actor, collection_id, body.model_dump())
    return {"collection": saved}


@router.post("/collections/{collection_id}/delete")
def delete_collection(
    collection_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    blueprint_social.delete_collection(db, actor, collection_id)
    return {"deleted": str(collection_id)}


@router.post("/comments/{comment_id}/delete")
def delete_comment(
    comment_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    blueprint_social.delete_comment(db, actor, comment_id)
    return {"deleted": str(comment_id)}


@router.post("/comments/{comment_id}/report")
def report_comment(
    comment_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"comment-report:{actor.user_id}", 5)
    blueprint_social.report_comment(db, actor, comment_id)
    return {"reported": str(comment_id)}


@router.get("/{blueprint_id}/comments")
def comments(
    blueprint_id: uuid.UUID, request: Request, db: Session = Depends(get_session)
) -> dict[str, Any]:
    read_check(request)
    return {"comments": blueprint_social.comments(db, blueprint_id)}


@router.post("/{blueprint_id}/comments")
def add_comment(
    blueprint_id: uuid.UUID,
    body: CommentIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"comment:{actor.user_id}", 6)
    saved = blueprint_social.add_comment(
        db,
        actor,
        blueprint_id,
        {"body": body.body, "parentId": str(body.parent_id) if body.parent_id else None},
    )
    return {"comment": saved}


@router.post("/{blueprint_id}/images")
def arrange_images(
    blueprint_id: uuid.UUID,
    body: OrderIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    saved = blueprints.arrange_images(db, actor, blueprint_id, body.order)
    return {"blueprint": blueprints.own_payload(db, saved)}
