import uuid
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import read_limiter, require_actor, require_writer_request, write_limiter
from app.services import friends, notify
from app.services.editing import Actor

router = APIRouter(prefix="/api/editor/friends", tags=["friends"])

Server = Literal["america", "europe", "asia", "tw"]
Galaxy = Literal["hexia", "taffeh"]


class CardIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    star_code: str = Field(alias="starCode", max_length=60)
    name: str = Field("", max_length=200)
    server: Server
    galaxy: Galaxy
    note: str = Field("", max_length=600)


@router.get(
    "/cards",
    description="The newest friend cards that have not expired, at most 100, "
    "optionally for one server or galaxy.",
)
def cards(
    request: Request,
    server: Server | None = None,
    galaxy: Galaxy | None = None,
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|friends", get_settings().read_rate_limit_per_minute)
    return friends.list_cards(db, server, galaxy)


@router.get("/mine")
def mine(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return friends.my_card(db, actor)


@router.post("/mine")
def save(
    body: CardIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"friend-card:{actor.user_id}", friends.SAVES_PER_MINUTE)
    card = friends.save_card(
        db,
        actor,
        star_code=body.star_code,
        name=body.name,
        server=body.server,
        galaxy=body.galaxy,
        note=body.note,
    )
    payload = friends.own_payload(card)
    tasks.add_task(notify.send, notify.friend_card_message(payload, get_settings().frontend_url))
    return {"card": payload}


@router.post("/mine/delete")
def delete_mine(
    actor: Actor = Depends(require_writer_request), db: Session = Depends(get_session)
) -> dict[str, Any]:
    friends.delete_own_card(db, actor)
    return {"card": None}


@router.post("/cards/{card_id}/remove")
def remove(
    card_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    friends.remove_card(db, actor, card_id)
    return {"removed": str(card_id)}
