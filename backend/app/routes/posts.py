import uuid
from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import read_limiter, require_actor, require_writer_request, write_limiter
from app.services import notify, posts
from app.services.editing import Actor

router = APIRouter(prefix="/api/editor/posts", tags=["posts"])

Kind = Literal["blueprint", "event", "team"]
Server = Literal["america", "europe", "asia", "tw"]


class PostIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    kind: Kind
    title: str = Field(max_length=300)
    code: str = Field("", max_length=80)
    link: str = Field("", max_length=400)
    server: Server | Literal[""] = ""
    star_code: str = Field("", alias="starCode", max_length=60)
    note: str = Field("", max_length=600)
    ends_on: date | None = Field(None, alias="endsOn")


class KindIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Kind


@router.get(
    "/list",
    description="The newest community posts that have not expired, at most 100, "
    "optionally of one kind or for one server.",
)
def listing(
    request: Request,
    kind: Kind | None = None,
    server: Server | None = None,
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|posts", get_settings().read_rate_limit_per_minute)
    return posts.list_posts(db, kind, server)


@router.get("/mine")
def mine(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return posts.my_posts(db, actor)


@router.post("/mine")
def save(
    body: PostIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"community-post:{actor.user_id}", posts.SAVES_PER_MINUTE)
    post = posts.save_post(
        db,
        actor,
        kind=body.kind,
        title=body.title,
        code=body.code,
        link=body.link,
        server=body.server,
        star_code=body.star_code,
        note=body.note,
        ends_on=body.ends_on,
    )
    payload = posts.own_payload(post)
    tasks.add_task(notify.send, notify.community_post_message(payload, get_settings().frontend_url))
    return {"post": payload}


@router.post("/mine/delete")
def delete_mine(
    body: KindIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    posts.delete_own_post(db, actor, body.kind)
    return {"post": None}


@router.post("/{post_id}/remove")
def remove(
    post_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    posts.remove_post(db, actor, post_id)
    return {"removed": str(post_id)}
