import uuid
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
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
    languages: list[str] = Field(default_factory=list, max_length=20)
    looking_for: list[str] = Field(default_factory=list, alias="lookingFor", max_length=20)
    play_time: str = Field("", alias="playTime", max_length=20)
    adult: bool = False


@router.get(
    "/cards",
    description="The newest friend cards that have not expired, at most 100, "
    "optionally for one server, galaxy, language, looking-for tag or play time, or only "
    "the cards of adults.",
)
def cards(
    request: Request,
    server: Server | None = None,
    galaxy: Galaxy | None = None,
    language: str | None = Query(None, max_length=3),
    looking: str | None = Query(None, max_length=20),
    time: str | None = Query(None, max_length=20),
    adults: bool = False,
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|friends", get_settings().read_rate_limit_per_minute)
    return friends.list_cards(db, server, galaxy, language, looking, time, adults)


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
        languages=body.languages,
        looking_for=body.looking_for,
        play_time=body.play_time,
        adult=body.adult,
    )
    payload = friends.own_payload(card, friends.profile_handles(db, [card]).get(actor.user_id))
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
