import uuid
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import read_limiter, require_actor, require_writer_request, write_limiter
from app.services import notify, trades
from app.services.editing import Actor

router = APIRouter(prefix="/api/editor/trades", tags=["trades"])

Kind = Literal["sell", "wanted"]
Server = Literal["america", "europe", "asia", "tw"]
ENTITY_ID = r"^[a-z0-9][a-z0-9._-]{0,119}$"


class ListingIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    kind: Kind
    item: str = Field(pattern=ENTITY_ID)
    quantity: StrictInt = 1
    price: StrictInt | None = None
    server: Server
    star_code: str = Field(alias="starCode", max_length=60)
    note: str = Field("", max_length=600)


@router.get(
    "/list",
    description="The newest trade listings that have not expired, at most 100, "
    "optionally selling or wanted only, for one server, or matching an item name.",
)
def listing(
    request: Request,
    kind: Kind | None = None,
    server: Server | None = None,
    q: str | None = Query(None, max_length=80),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|trades", get_settings().read_rate_limit_per_minute)
    return trades.list_listings(db, kind, server, q)


@router.get("/mine")
def mine(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return trades.my_listings(db, actor)


@router.post("/mine")
def add(
    body: ListingIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"trade-listing:{actor.user_id}", trades.SAVES_PER_MINUTE)
    payload = trades.add_listing(
        db,
        actor,
        kind=body.kind,
        item=body.item,
        quantity=body.quantity,
        price=body.price,
        server=body.server,
        star_code=body.star_code,
        note=body.note,
    )
    tasks.add_task(notify.send, notify.trade_listing_message(payload, get_settings().frontend_url))
    return {"listing": payload}


@router.post("/mine/{listing_id}/delete")
def delete_mine(
    listing_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    trades.delete_own(db, actor, listing_id)
    return {"deleted": str(listing_id)}


@router.post("/{listing_id}/remove")
def remove(
    listing_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    trades.remove_listing(db, actor, listing_id)
    return {"removed": str(listing_id)}
