import base64
import binascii
import uuid
from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field, model_validator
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
    require_principal,
    require_same_site_json,
    require_writer_request,
    write_limiter,
)
from app.serialize import only_locales
from app.services import market, market_scan, notify, uploads
from app.services.blueprint_scan import ScanUnavailable
from app.services.editing import Actor, Forbidden, Invalid

router = APIRouter(prefix="/api/editor/market", tags=["market"])

Server = Literal["america", "europe", "asia", "tw"]
TOKEN_HEADER = "x-market-token"
OWNER_REF = r"^[A-Za-z0-9_-]{2,40}$"
PHOTO_CHARS = 2_100_000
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


class ScanIn(StrictModel):
    data: str = Field(max_length=12_000_000)
    server: Server | None = None
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


class ReportIn(StrictModel):
    reason: Literal[
        "wrong_price", "wrong_items", "bad_code", "offensive_name", "bad_photo", "other"
    ]
    note: str = Field("", max_length=600)
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


class PassportIn(StrictModel):
    show_uid: bool | None = Field(None, alias="showUid")
    shape: Literal["wide", "tall"] | None = None
    theme: Literal["classic", "sunset", "night", "starsea", "paper"] | None = None

    @model_validator(mode="after")
    def _needs_a_field(self) -> "PassportIn":
        if self.show_uid is None and self.shape is None and self.theme is None:
            raise ValueError("Send showUid, shape or theme.")
        return self


class RecipeViewIn(StrictModel):
    turn: float = Field(ge=-7, le=7)
    tilt: float = Field(ge=0, le=3.2)
    zoom: float = Field(ge=0.05, le=5)
    x: float = Field(ge=-10, le=10)
    y: float = Field(ge=-10, le=10)
    z: float = Field(ge=-10, le=10)


class RecipeIn(StrictModel):
    v: Literal[1]
    bg: str = Field(pattern=r"^[a-z]{2,16}$")
    pose: str | None = Field(None, pattern=r"^[A-Za-z0-9_.:-]{1,80}$")
    at: float = Field(ge=0, le=600)
    view: RecipeViewIn


class PhotoIn(StrictModel):
    data: str = Field(max_length=PHOTO_CHARS)
    recipe: RecipeIn | None = None


class OwnerIn(StrictModel):
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


_caller = client_address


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
    "/listings/{listing_id}/card",
    description="What the share card of one live listing shows: the planet name, server and "
    "Star Code, the crop prices with names and icons, and the Glenn's Goods items. "
    "Includes the poster's UID only when they chose to show it, and the closest "
    "neighbors of their profile when they have one. Unknown, expired and hidden "
    "listings answer 404.",
)
def listing_card(
    listing_id: uuid.UUID, request: Request, db: Session = Depends(get_session)
) -> dict[str, Any]:
    _limit_reads(request)
    return market.card_payload(db, listing_id)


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

    current = market.find_listing(db, owner) if owner is not None else None
    checked = market.check_listing(
        db,
        stored_star_code=current.star_code if current else None,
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
    linked = (
        market.linked_account(db, body.owner_ref) if owner.ref_hash and body.owner_ref else None
    )
    listing = market.store_listing(db, owner, checked, linked)
    market.delete_listings(db, adopted)
    return {"listing": market.own_payload(db, listing), "token": issued}


@router.post(
    "/scan",
    description="Read the three prices on a Greenmarket board from one picture. Send `data` "
    "(an image data URL or base64) and optionally `server`; each row comes back with the "
    "matched crop or null, the price, the trend arrow and whether the price looks wrong. "
    "No account is needed. API keys send an ownerRef.",
)
def scan(
    body: ScanIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal is not None and principal.actor.is_bot:
        owner = _bot_owner(principal, body.owner_ref)
        write_limiter.check(f"market-scan:{principal.actor.user_id}", market.BOT_SCANS_PER_MINUTE)
        write_limiter.check(
            f"market-scan:{owner.ref_hash}",
            market.SCANS_PER_WINDOW,
            window=market.SCAN_WINDOW_SECONDS,
        )
        write_limiter.check(
            f"market-scan-hour:{owner.ref_hash}", market.SCANS_PER_HOUR, window=market.HOUR_SECONDS
        )
    else:
        if body.owner_ref is not None:
            raise Forbidden("Only API keys send an ownerRef.")
        require_same_site_json(request)
        caller = _caller(request)
        write_limiter.check(
            f"market-scan:{caller}", market.SCANS_PER_WINDOW, window=market.SCAN_WINDOW_SECONDS
        )
        write_limiter.check(
            f"market-scan-hour:{caller}", market.SCANS_PER_HOUR, window=market.HOUR_SECONDS
        )
    try:
        return market_scan.scan(db, body.data, body.server)
    except ScanUnavailable as off:
        raise HTTPException(503, "Reading pictures is not available right now.") from off


@router.get(
    "/passport",
    description="The signed-in member's passport settings: the public URL of the passport photo "
    "(empty when there is none), the opaque passport token that addresses their passport "
    "image, whether their UID is shown on it, and whether the image is wide or tall.",
)
def passport_state(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return market.passport_state(db, principal.user)


@router.post(
    "/passport",
    description="Choose whether every passport of the signed-in member shows the UID from their "
    "player profile (off by default; only the member can turn it on) and, with shape, whether "
    "their passport image is wide or tall and, with theme, its look (classic, sunset, night, "
    "starsea or paper). Any field may be left out to keep it.",
)
def passport(
    body: PassportIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal.actor.is_bot:
        raise Forbidden("Only a signed-in member sets this.")
    _limit_account_saves(request, principal)
    user = principal.user
    if body.show_uid is not None:
        user = market.set_show_uid(db, user, body.show_uid)
    if body.shape is not None:
        user = market.set_passport_shape(db, user, body.shape)
    if body.theme is not None:
        user = market.set_passport_theme(db, user, body.theme)
    return market.passport_state(db, user)


@router.get(
    "/passport/linked",
    description="The passport token of the site account linked to a Discord user, for building "
    "the address of their passport image, with the shape (wide or tall) and theme they chose. "
    "Only API keys with the market:write scope may ask; the token is null when the person has no "
    "account.",
)
def linked_passport(
    owner_ref: str = Query(alias="ownerRef", pattern=OWNER_REF),
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    market.require_market_bot(principal.actor)
    read_limiter.check(
        f"market-passport:{principal.actor.user_id}", market.PASSPORT_LOOKUPS_PER_MINUTE
    )
    return market.linked_passport(db, owner_ref)


@router.get(
    "/passports/{token}/card",
    description="What the passport image of one account shows: the identity from their player "
    "profile, the photo or closest neighbors, and, when they have a live listing, its prices. "
    "The token is opaque and unguessable. Unknown tokens answer 404.",
)
def passport_card(
    request: Request,
    token: str = Path(pattern=r"^[A-Za-z0-9_-]{16,40}$"),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return market.passport_card_payload(db, token)


@router.post(
    "/passport/photo",
    description="Set the signed-in member's passport photo, the picture that fills the photo "
    "frame of every share card of their listings. Send `data` (base64 or an image data URL) "
    "of a PNG, JPEG or WebP portrait with a 5 to 7 shape. It is re-encoded as JPEG without "
    "metadata. One picture per account; a new one replaces the old. Send `recipe` (version, "
    "background, pose, animation time and camera view) when the picture was taken from the "
    "3D character so the site can retake it later; without it the account keeps no recipe.",
)
def passport_photo_set(
    body: PhotoIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal.actor.is_bot:
        raise Forbidden("Only a signed-in member sets this.")
    _limit_account_saves(request, principal)
    write_limiter.check(
        f"market-photo:{principal.actor.user_id}",
        market.PHOTOS_PER_HOUR,
        window=market.HOUR_SECONDS,
    )
    data = body.data.split(",", 1)[1] if body.data.startswith("data:") else body.data
    try:
        raw = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError) as wrong:
        raise Invalid("The photo could not be read.") from wrong
    try:
        recipe = body.recipe.model_dump() if body.recipe else None
        user = market.set_photo(db, principal.user, raw, recipe)
    except uploads.UploadsOff as off:
        raise HTTPException(503, "Picture uploads are not available right now.") from off
    return market.passport_state(db, user)


@router.post(
    "/passport/photo/remove",
    description="Remove the signed-in member's passport photo and delete it from storage.",
)
def passport_photo_remove(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal.actor.is_bot:
        raise Forbidden("Only a signed-in member sets this.")
    _limit_account_saves(request, principal)
    market.clear_photo(db, principal.user)
    return market.passport_state(db, principal.user)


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


@router.post(
    "/listings/{listing_id}/photo/remove",
    description="Admins only: delete the passport photo of the account that posted this "
    "listing.",
)
def remove_photo(
    listing_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    market.remove_listing_photo(db, actor, listing_id)
    return {"removed": str(listing_id)}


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
