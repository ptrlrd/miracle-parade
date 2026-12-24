import base64
import binascii
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import read_limiter, require_actor, require_writer_request, write_limiter
from app.services import blueprints, uploads
from app.services.editing import Actor, Invalid
from app.services.search_text import TypedQuery

router = APIRouter(prefix="/api/editor/blueprints", tags=["blueprints"])

Server = Literal["america", "europe", "asia", "tw"]
Size = Literal["small", "medium", "large"]
Sort = Literal["liked", "new", "trending"]
Kind = Literal["blueprint", "outfit"]
IMAGE_CHARS = 2_000_000


class PieceIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ref: str = Field(max_length=80)
    qty: int


class BlueprintIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    kind: Kind | None = None
    look: str = Field("", max_length=500)
    server: Server | Literal[""] | None = None
    title: str = Field(max_length=300)
    code: str = Field("", max_length=80)
    note: str = Field("", max_length=1000)
    creator: str = Field("", max_length=200)
    place_tags: list[int] = Field(default_factory=list, alias="placeTags", max_length=10)
    style_tags: list[int] = Field(default_factory=list, alias="styleTags", max_length=10)
    pieces: list[PieceIn] = Field(default_factory=list, max_length=400)
    remix_of: uuid.UUID | None = Field(None, alias="remixOf")

    def as_body(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "look": self.look,
            "server": self.server,
            "title": self.title,
            "code": self.code,
            "note": self.note,
            "creator": self.creator,
            "placeTags": self.place_tags,
            "styleTags": self.style_tags,
            "pieces": [piece.model_dump() for piece in self.pieces],
            "remixOf": str(self.remix_of) if self.remix_of else None,
        }


class ImageIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: str = Field(max_length=IMAGE_CHARS)


class LikeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    liked: bool


def read_check(request: Request) -> None:
    caller = request.headers.get("x-real-ip")
    if caller:
        read_limiter.check(f"{caller}|blueprints", get_settings().read_rate_limit_per_minute)


@router.get("/list")
def listing(
    request: Request,
    server: Server | None = None,
    place: int | None = None,
    style: int | None = None,
    piece: str | None = Query(None, max_length=80),
    size: Size | None = None,
    sort: Sort = "liked",
    page: int = Query(1, ge=1, le=500),
    q: Annotated[TypedQuery | None, Query(max_length=60)] = None,
    creator: str | None = Query(None, max_length=40),
    kind: Kind = "blueprint",
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    read_check(request)
    found = blueprints.listing(
        db,
        server=server,
        place=place,
        style=style,
        piece=piece,
        size=size,
        sort=sort,
        page=page,
        q=q,
        creator=creator,
        kind=kind,
    )
    return {**found, "facets": blueprints.facets(db, server)}


@router.get("/using/{ref}")
def using(ref: str, request: Request, db: Session = Depends(get_session)) -> dict[str, Any]:
    read_check(request)
    return {"blueprints": blueprints.using(db, ref)}


@router.get("/mine")
def mine(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return blueprints.mine(db, actor)


@router.get("/{blueprint_id}")
def detail(
    blueprint_id: uuid.UUID, request: Request, db: Session = Depends(get_session)
) -> dict[str, Any]:
    read_check(request)
    return {"blueprint": blueprints.detail_payload(db, blueprints.detail(db, blueprint_id))}


@router.post("")
def create(
    body: BlueprintIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"blueprint:{actor.user_id}", blueprints.SAVES_PER_MINUTE)
    return {"blueprint": blueprints.own_payload(db, blueprints.create(db, actor, body.as_body()))}


@router.post("/{blueprint_id}")
def update(
    blueprint_id: uuid.UUID,
    body: BlueprintIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"blueprint:{actor.user_id}", blueprints.SAVES_PER_MINUTE)
    saved = blueprints.update(db, actor, blueprint_id, body.as_body())
    return {"blueprint": blueprints.own_payload(db, saved)}


@router.post("/{blueprint_id}/image")
def image(
    blueprint_id: uuid.UUID,
    body: ImageIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"blueprint-image:{actor.user_id}", blueprints.SAVES_PER_MINUTE)
    data = body.data.split(",", 1)[1] if body.data.startswith("data:") else body.data
    try:
        raw = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError) as wrong:
        raise Invalid("The picture could not be read.") from wrong
    try:
        saved = blueprints.set_image(db, actor, blueprint_id, raw)
    except uploads.UploadsOff as off:
        raise HTTPException(503, "Picture uploads are not available right now.") from off
    return {"blueprint": blueprints.own_payload(db, saved)}


@router.post("/{blueprint_id}/delete")
def delete_own(
    blueprint_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    blueprints.delete_own(db, actor, blueprint_id)
    return {"deleted": str(blueprint_id)}


@router.post("/{blueprint_id}/like")
def like(
    blueprint_id: uuid.UUID,
    body: LikeIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"blueprint-like:{actor.user_id}", 30)
    return {"likes": blueprints.like(db, actor, blueprint_id, body.liked), "liked": body.liked}


@router.post("/{blueprint_id}/report")
def report(
    blueprint_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"blueprint-report:{actor.user_id}", 5)
    blueprints.report(db, actor, blueprint_id)
    return {"reported": str(blueprint_id)}


@router.post("/{blueprint_id}/remove")
def remove(
    blueprint_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    blueprints.remove(db, actor, blueprint_id)
    return {"removed": str(blueprint_id)}
