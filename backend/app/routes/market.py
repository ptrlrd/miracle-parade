import uuid
from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    Request,
    Response,
)
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    get_principal,
    read_limiter,
    require_actor,
    require_writer_request,
    write_limiter,
)
from app.serialize import only_locales
from app.services import market, notify, planet_lookup
from app.services.editing import Actor, Forbidden

router = APIRouter(prefix="/api/editor/market", tags=["market"])
lookup_router = APIRouter(prefix="/market/planets", tags=["market"])

Server = Literal["america", "europe", "asia", "tw"]
TOKEN_HEADER = "x-market-token"
OWNER_REF = r"^[A-Za-z0-9_-]{2,40}$"
ENTITY_ID = r"^[A-Za-z0-9._-]{1,80}$"


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class CropIn(StrictModel):
    id: str = Field(max_length=80)
    price: int = Field(ge=0, le=10_000_000)


class ShopItemIn(StrictModel):
    id: str = Field(max_length=80)
    price: int | None = Field(None, ge=-10_000_000, le=100_000_000)


class ListingIn(StrictModel):
    star_code: str = Field(alias="starCode", max_length=60)
    server: Server
    name: str = Field("", max_length=200)
    crops: list[CropIn] = Field(default_factory=list, max_length=200)
    shop: list[str | ShopItemIn] = Field(default_factory=list, max_length=200)
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


class ReportIn(StrictModel):
    reason: Literal["wrong_price", "wrong_items", "bad_code", "offensive_name", "other"]
    note: str = Field("", max_length=600)
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


class OwnerIn(StrictModel):
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


class LookupIn(StrictModel):
    code: str = Field(max_length=200)
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


def _caller(request: Request) -> str:
    peer = request.client.host if request.client else "?"
    return request.headers.get("x-real-ip") or peer


def _limit_reads(request: Request) -> None:
    read_limiter.check(f"{_caller(request)}|market", get_settings().read_rate_limit_per_minute)


def _token(request: Request) -> market.Owner | None:
    return market.token_owner(request.headers.get(TOKEN_HEADER))


def _bot_owner(principal: Principal, owner_ref: str | None) -> market.Owner:
    market.require_market_bot(principal.actor)
    if not owner_ref:
        raise Forbidden("An API key posts for a person: send their ownerRef.")
    return market.reference_owner(owner_ref)


def _owners(
    request: Request, principal: Principal | None, owner_ref: str | None
) -> list[market.Owner]:
    if principal is not None and principal.actor.is_bot:
        return [_bot_owner(principal, owner_ref)]
    token = _token(request)
    if principal is not None:
        return [market.account_owner(principal.actor.user_id), *([token] if token else [])]
    return [token] if token else []


def _only(value: Any, langs: str | None) -> Any:
    if not langs:
        return value
    known = get_settings().locale_list
    wanted = [code for code in dict.fromkeys(langs.split(",")) if code in known]
    if "eng" not in wanted:
        wanted.append("eng")
    return only_locales(value, tuple(wanted), frozenset(known))


@router.get(
    "/catalog",
    description="What a listing may contain: every crop the Greenmarket buys with its price "
    "range, and every item in the Glenn's Goods pools with its shop price.",
)
def catalog(request: Request, db: Session = Depends(get_session)) -> dict[str, Any]:
    _limit_reads(request)
    return market.catalog(db)


@router.get(
    "/listings",
    description="Live listings, newest first. Filter by server, by one entity id, and by "
    "`since` (an ISO timestamp) to poll for listings saved after it.",
)
def listings(
    request: Request,
    server: Server | None = None,
    entity: str | None = Query(None, pattern=ENTITY_ID),
    since: datetime | None = None,
    limit: int = Query(market.LIST_LIMIT, ge=1, le=market.LIST_LIMIT),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return market.list_listings(db, server=server, entity=entity, since=_aware(since), limit=limit)


@router.get(
    "/board",
    description="One server's market today: the best posted price for each crop with the "
    "planets paying it, and each Glenn's Goods item with the planets selling it since the "
    "server's last daily reset.",
)
def board(
    request: Request,
    server: Server,
    langs: str | None = Query(None, max_length=80),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return _only(market.board(db, server), langs)


@router.get("/mine")
def mine(
    request: Request,
    owner_ref: str | None = Query(None, alias="ownerRef", pattern=OWNER_REF),
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    listing = market.live_listing(db, _owners(request, principal, owner_ref))
    return {"listing": market.own_payload(db, listing) if listing else None}


def _limit_account_saves(request: Request, principal: Principal) -> None:
    check_csrf(request, principal)
    actor = principal.actor
    write_limiter.check(str(actor.user_id), get_settings().write_rate_limit_per_minute)
    write_limiter.check(f"market:{actor.user_id}", market.SAVES_PER_MINUTE)


def _limit_anonymous_saves(request: Request) -> None:
    caller = _caller(request)
    write_limiter.check(f"market:{caller}", market.SAVES_PER_MINUTE)
    write_limiter.check(
        f"market-day:{caller}", market.ANONYMOUS_SAVES_PER_DAY, window=market.DAY_SECONDS
    )


@router.post("/mine")
def save(
    body: ListingIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    token = _token(request)
    issued: str | None = None
    adopted: list[market.Owner] = []
    if principal is not None and principal.actor.is_bot:
        owner = _bot_owner(principal, body.owner_ref)
        write_limiter.check(f"market:{principal.actor.user_id}", market.BOT_SAVES_PER_MINUTE)
        write_limiter.check(f"market:{owner.ref_hash}", market.SAVES_PER_MINUTE)
    elif body.owner_ref is not None:
        raise Forbidden("Only API keys send an ownerRef.")
    elif principal is not None:
        _limit_account_saves(request, principal)
        owner = market.account_owner(principal.actor.user_id)
        adopted = [token] if token else []
    else:
        _limit_anonymous_saves(request)
        owner = token

    checked = market.check_listing(
        db,
        star_code=body.star_code,
        server=body.server,
        name=body.name,
        crops=[(crop.id, crop.price) for crop in body.crops],
        shop=[
            (item, None) if isinstance(item, str) else (item.id, item.price) for item in body.shop
        ],
    )
    if owner is None or (principal is None and market.find_listing(db, owner) is None):
        write_limiter.check(
            f"market-new:{_caller(request)}",
            market.ANONYMOUS_NEW_PER_DAY,
            window=market.DAY_SECONDS,
        )
        issued, owner = market.new_token_owner()
    listing = market.store_listing(db, owner, checked)
    market.delete_listings(db, adopted)
    return {"listing": market.own_payload(db, listing), "token": issued}


@router.post("/mine/delete")
def delete_mine(
    request: Request,
    body: OwnerIn | None = None,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal is not None and not principal.actor.is_bot:
        _limit_account_saves(request, principal)
    else:
        write_limiter.check(f"market:{_caller(request)}", market.BOT_SAVES_PER_MINUTE)
    owners = _owners(request, principal, body.owner_ref if body else None)
    if not owners:
        raise HTTPException(401, "Send the edit token of the listing.")
    market.delete_listings(db, owners)
    return {"listing": None}


@router.post("/listings/{listing_id}/remove")
def remove(
    listing_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    market.remove_listing(db, actor, listing_id)
    return {"removed": str(listing_id)}


def _aware(moment: datetime | None) -> datetime | None:
    return moment.replace(tzinfo=UTC) if moment is not None and moment.tzinfo is None else moment


@router.get("/history")
def history(
    server: Server | None = None,
    kind: Literal["crop", "shop"] | None = None,
    item: str | None = Query(None, pattern=ENTITY_ID),
    since: datetime | None = Query(None, alias="from"),
    until: datetime | None = Query(None, alias="to"),
    limit: int = Query(market.HISTORY_LIMIT, ge=1, le=market.HISTORY_MAX),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return market.history(
        db,
        actor,
        server=server,
        kind=kind,
        item=item,
        since=_aware(since),
        until=_aware(until),
        limit=limit,
    )


@router.post("/listings/{listing_id}/report")
def report(
    listing_id: uuid.UUID,
    body: ReportIn,
    request: Request,
    tasks: BackgroundTasks,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal is not None and principal.actor.is_bot:
        owner = _bot_owner(principal, body.owner_ref)
        reporter = f"ref:{body.owner_ref}"
    elif body.owner_ref is not None:
        raise Forbidden("Only API keys send an ownerRef.")
    elif principal is not None:
        check_csrf(request, principal)
        reporter = f"user:{principal.actor.user_id}"
    else:
        reporter = f"ip:{_caller(request)}"
    key = market.reporter_hash(reporter)
    write_limiter.check(f"market-report:{key}", market.REPORTS_PER_MINUTE)
    write_limiter.check(
        f"market-report-day:{key}", market.REPORTS_PER_DAY, window=market.DAY_SECONDS
    )
    owners = (
        [owner]
        if principal is not None and principal.actor.is_bot
        else _owners(request, principal, None)
    )
    by_bot = principal is not None and principal.actor.is_bot
    summary = market.report_listing(
        db,
        listing_id,
        reporter=reporter,
        owners=owners,
        reason=body.reason,
        note=body.note,
        source="bot" if by_bot else "site",
    )
    tasks.add_task(
        notify.send_market, notify.market_report_message(summary, get_settings().frontend_url)
    )
    return {"reported": str(listing_id)}


@router.get("/reports/feed")
def report_feed(
    since: datetime | None = None,
    limit: int = Query(market.REPORT_FEED_LIMIT, ge=1, le=market.REPORT_FEED_MAX),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return market.report_feed(db, actor, since=_aware(since), limit=limit)


@router.get("/reports")
def reports(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return market.open_reports(db, actor)


@router.post("/listings/{listing_id}/dismiss-reports")
def dismiss_reports(
    listing_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    market.dismiss_reports(db, actor, listing_id)
    return {"dismissed": str(listing_id)}


@router.get("/dashboard")
def dashboard(
    server: Server = "america",
    crop: str | None = Query(None, pattern=ENTITY_ID),
    days: int = Query(30, ge=0, le=30),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return market.dashboard(db, actor, server=server, crop=crop, days=days)


def _refused(status: int, why: str, headers: dict[str, str] | None = None) -> HTTPException:
    return HTTPException(status, {"status": "failed", "why": why}, headers=headers)


def _lookup_owner(
    request: Request,
    db: Session,
    principal: Principal | None,
    owner_ref: str | None,
    issued: list[str],
) -> market.Owner:
    if principal is not None and principal.actor.is_bot:
        return _bot_owner(principal, owner_ref)
    if principal is not None:
        return market.account_owner(principal.actor.user_id)
    token = _token(request)
    if token is not None and (
        market.find_listing(db, token) is not None or planet_lookup.has_asked(db, token)
    ):
        return token
    write_limiter.check(
        f"market-new:{_caller(request)}", market.ANONYMOUS_NEW_PER_DAY, window=market.DAY_SECONDS
    )
    secret, owner = market.new_token_owner()
    issued.append(secret)
    return owner


def _admit(request: Request) -> None:
    key = f"lookup:{_caller(request)}"
    try:
        write_limiter.check(
            key, planet_lookup.SUBMISSIONS, window=planet_lookup.SUBMISSION_WINDOW, record=False
        )
    except HTTPException as exc:
        raise _refused(429, "cooldown", exc.headers) from exc
    write_limiter.record(key)


def _fresh(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


@lookup_router.post(
    "/job",
    description="Queue a lookup of a planet by its Star Code, for example "
    '`{"code": "EUR-AB23CD34"}`. The code may be typed in any case and with spaces '
    "(`eur ab23cd34`), but its prefix (`USA-`, `EUR-`, `ASIA-` or `THM-`) is required. "
    "The answer is the job: `status` is `queued`, `running`, `ok` or `failed`, `position` "
    "counts the jobs ahead, and `planet` holds the listed planet once the job is `ok`. "
    "A planet already listed with current prices is `ok` at once. Sending the same code "
    "again returns the same job. A code that is not a Star Code answers `failed` with "
    "`why` `shape`. 409 when the queue is full; 429 after 10 new lookups from one address "
    "in 10 minutes.",
)
def submit_lookup(
    body: LookupIn,
    request: Request,
    response: Response,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _fresh(response)
    if body.owner_ref is not None and (principal is None or not principal.actor.is_bot):
        raise Forbidden("Only API keys send an ownerRef.")
    if principal is not None and not principal.actor.is_bot:
        check_csrf(request, principal)
    if principal is not None and principal.actor.is_bot:
        market.require_market_bot(principal.actor)
    write_limiter.check(f"lookup-calls:{_caller(request)}", market.BOT_SAVES_PER_MINUTE)
    star = planet_lookup.read_star_code(body.code)
    if star is None:
        return planet_lookup.shape_payload()
    issued: list[str] = []
    try:
        job = planet_lookup.submit(
            db,
            star,
            lambda: _lookup_owner(request, db, principal, body.owner_ref, issued),
            lambda: _admit(request),
        )
    except planet_lookup.LookupRefused as refusal:
        raise _refused(refusal.status, refusal.why) from refusal
    payload = planet_lookup.job_payload(db, job)
    if issued:
        payload["token"] = issued[0]
    return payload


@lookup_router.get(
    "/job/{job_id}",
    description="Follow a Star Code lookup queued with `POST /market/planets/job`. Poll about "
    "every 5 seconds. Finished jobs stay readable for 24 hours; an unknown id answers 404 "
    'with `{"status": "failed", "why": "not_found"}`.',
)
def follow_lookup(
    job_id: int,
    request: Request,
    response: Response,
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _fresh(response)
    _limit_reads(request)
    job = planet_lookup.find(db, job_id) if 0 < job_id < 2**31 else None
    if job is None:
        raise _refused(404, "not_found")
    return planet_lookup.job_payload(db, job)
