import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    client_address,
    get_principal,
    read_limiter,
    require_actor,
    require_writer_request,
    write_limiter,
)
from app.services import market, notify, trades
from app.services.editing import Actor, Forbidden
from app.services.search_text import TypedQuery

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


class ReportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Literal["not_in_game", "rude_note", "wrong_code", "other"]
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
    q: Annotated[TypedQuery | None, Query(max_length=80)] = None,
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


@router.post(
    "/{listing_id}/report",
    description="Report a trade listing for a reason. Three reports from different people hide it "
    "until an admin reviews it. Signed-in people and visitors can report, once per listing.",
)
def report(
    listing_id: uuid.UUID,
    body: ReportIn,
    request: Request,
    tasks: BackgroundTasks,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    owner_id = None
    if principal is not None:
        if principal.actor.is_bot:
            raise Forbidden("Trade reports are for people, not bots.")
        check_csrf(request, principal)
        reporter = f"user:{principal.actor.user_id}"
        owner_id = principal.actor.user_id
    else:
        reporter = f"ip:{client_address(request)}"
    key = trades.reporter_hash(reporter)
    write_limiter.check(f"trade-report:{key}", market.REPORTS_PER_MINUTE)
    write_limiter.check(
        f"trade-report-day:{key}", market.REPORTS_PER_DAY, window=market.DAY_SECONDS
    )
    summary = trades.report_listing(
        db, listing_id, reporter=reporter, owner_id=owner_id, reason=body.reason, note=body.note
    )
    tasks.add_task(
        notify.send_market, notify.trade_report_message(summary, get_settings().frontend_url)
    )
    return {"reported": str(listing_id)}


@router.get("/reports")
def reports(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return trades.open_reports(db, actor)


@router.post("/{listing_id}/dismiss-reports")
def dismiss_reports(
    listing_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    trades.dismiss_reports(db, actor, listing_id)
    return {"dismissed": str(listing_id)}
