import base64
import binascii
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Path,
    Query,
    Request,
    Response,
)
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator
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
from app.routes.auth import CharacterIn, PlayerIn
from app.routes.public import LANGS
from app.security import is_device_key
from app.seller_budget import SellerBudget
from app.services import (
    anonymous_passport,
    market,
    market_scan,
    notify,
    planet_scan,
    uploads,
)
from app.services.blueprint_scan import ScanUnavailable
from app.services.editing import Actor, Forbidden, Invalid, NotFound

router = APIRouter(prefix="/api/editor/market", tags=["market"])
v1_router = APIRouter(prefix="/v1/market", tags=["public"])

Server = Literal["america", "europe", "asia", "tw"]
TOKEN_HEADER = "x-market-token"
OWNER_REF = r"^[A-Za-z0-9_-]{2,40}$"
PHOTO_CHARS = 2_100_000
ENTITY_ID = r"^[A-Za-z0-9._-]{1,80}$"
SHOP_LIMIT = Query(
    market.SHOP_LIMIT,
    alias="shopLimit",
    ge=0,
    le=market.SHOP_LIMIT_MAX,
    description="How many Glenn's Goods items to return, the ones most planets sell first.",
)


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
    overwrite: bool = False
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


HOBBY_ID_MAX = 40


def _short_hobby_id(value: Any) -> Any:
    return value[:HOBBY_ID_MAX] if isinstance(value, str) else value


HobbyId = Annotated[str, BeforeValidator(_short_hobby_id)]


class PassportIn(StrictModel):
    show_uid: bool | None = Field(None, alias="showUid")
    shape: Literal["wide", "tall"] | None = None
    theme: Literal["classic", "sunset", "night", "starsea", "paper"] | None = None
    activities: list[HobbyId] | None = Field(None, max_length=10)

    @model_validator(mode="after")
    def _needs_a_field(self) -> "PassportIn":
        if (
            self.show_uid is None
            and self.shape is None
            and self.theme is None
            and self.activities is None
        ):
            raise ValueError("Send showUid, shape, theme or activities.")
        return self


class PricesIn(StrictModel):
    server: Server
    crops: list[CropIn] = Field(default_factory=list, max_length=200)


class AnonymousPassportIn(StrictModel):
    player: PlayerIn
    planet_name: str = Field("", alias="planetName", max_length=40)
    friends: list[str] = Field(default_factory=list, max_length=3)
    show_uid: bool = Field(False, alias="showUid")
    shape: Literal["wide", "tall"] = "wide"
    theme: Literal["classic", "sunset", "night", "starsea", "paper"] = "classic"
    look: CharacterIn | None = None
    clear_look: bool = Field(False, alias="clearLook")
    frame: bool | None = None
    prices: PricesIn | None = None
    activities: list[HobbyId] | None = Field(None, max_length=10)


class ClaimIn(StrictModel):
    overwrite: bool = False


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
    who: str | None = Field(None, pattern=r"^[a-z]{2,16}$")
    look: CharacterIn | None = None

    @model_validator(mode="after")
    def _neighbor_comes_with_its_look(self) -> "RecipeIn":
        if (self.who is None) != (self.look is None):
            raise ValueError("Send who and look together.")
        return self

    def stored(self) -> dict[str, Any]:
        recipe = self.model_dump(exclude={"who", "look"})
        if self.who is not None and self.look is not None:
            recipe["who"] = self.who
            recipe["look"] = self.look.model_dump(exclude_none=True)
        return recipe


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


def _wanted_locales(langs: str | None) -> tuple[str, ...] | None:
    if not langs:
        return None
    known = get_settings().locale_list
    wanted = {*langs.split(","), "eng"}
    return tuple(code for code in known if code in wanted)


def _board(
    db: Session, server: str, shop_limit: int, langs: str | None, *, public: bool
) -> Response:
    body = market.board_answer(
        db,
        server,
        shop_limit,
        public=public,
        locales=_wanted_locales(langs),
        known=frozenset(get_settings().locale_list),
    )
    return Response(body, media_type="application/json")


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
    "`since` (an ISO timestamp) to poll for listings saved after it. `source` says whether the "
    "crop prices were `scanned` or reported by a `player`, and `scan` has who scanned them, when, "
    "until when they count and how many items the shop had.",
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


@v1_router.get(
    "/board",
    description="One server's Greenmarket and Glenn's Goods today, from what players post on the "
    "Market page and from the planets our partner Glenn's Goods scanned. `crops` has each crop "
    "with its price range, whether it is `wanted` now, the `best` price inside that range (null "
    "when every price is outside it), how many `planets` have a price and the ten best `offers`. "
    "`shop` has the items most planets sell, up to `shopLimit` of the `shopItems` in stock, each "
    "with its lowest price (`best`), how many `planets` sell it and up to 25 `offers` that "
    "players posted. /v1/market/offers lists every planet for one crop or item. An offer is one "
    "planet: its Star Code, the planet name its owner posted, the `price`, `savedAt` and `until`, "
    "when it stops being current. `source` is `player` for a price its owner typed, `scanned` "
    "for a planet its owner had scanned and `partner` for one from the partner's list, which has "
    "no `listingId` and no name; its `savedAt` is when we last read that list. `scan` is null, or "
    "who scanned the planet (`by`, `url`), when (`scannedAt`, null when not known), until when "
    "the prices count (`cropsUntil`) and how many items its shop had (`stockCount`, until "
    "`stockUntil`). `partner` is null, or how many planets the partner's lists have, when we last "
    "read them, since when they count (null when not known) and until when. `cropsUntil` "
    "and `shopUntil` are when the posts of players run out.",
)
def public_board(
    server: Server,
    shop_limit: int = SHOP_LIMIT,
    langs: str | None = LANGS,
    db: Session = Depends(get_session),
) -> Response:
    return _board(db, server, shop_limit, langs, public=True)


@router.get(
    "/board",
    description="One server's market today: the best posted price for each crop with the "
    "planets paying it, and each Glenn's Goods item with the planets selling it since the "
    "server's last daily reset. Answers like /v1/market/board.",
)
def board(
    request: Request,
    server: Server,
    shop_limit: int = SHOP_LIMIT,
    langs: str | None = Query(None, max_length=80),
    db: Session = Depends(get_session),
) -> Response:
    _limit_reads(request)
    return _board(db, server, shop_limit, langs, public=False)


def _offers(
    request: Request, db: Session, server: str, item: str, offset: int, limit: int
) -> dict[str, Any]:
    budget = SellerBudget(_caller(request))
    return market.offers(db, server, item, offset=offset, limit=limit, budget=budget)


OFFERS_DESCRIPTION = (
    "Every planet on one server that buys one crop, best price first, or that sells one "
    "Glenn's Goods item, cheapest first. Send the `id` of a crop or shop item from "
    "/v1/market/board as `item`. `offers` has up to `limit` planets from `offset`, shaped as on "
    "the board; `next` is the offset of the next page or null. `planets` is how many planets "
    "have it and `listed` how many of them can be paged through: the partner names up to 200 "
    "sellers of an item. A list of sellers can be up to half an hour old, or older when a new one "
    "could not be read: `savedAt` says from when it is. `complete` is false when there is no list "
    "of the partner's sellers at all just now. Unknown items answer 404."
)


@v1_router.get("/offers", description=OFFERS_DESCRIPTION)
def public_offers(
    request: Request,
    server: Server,
    item: str = Query(pattern=ENTITY_ID),
    offset: int = Query(0, ge=0, le=100_000),
    limit: int = Query(market.OFFERS_PAGE, ge=1, le=market.OFFERS_PAGE_MAX),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return _offers(request, db, server, item, offset, limit)


@router.get("/offers", description=OFFERS_DESCRIPTION)
def offers(
    request: Request,
    server: Server,
    item: str = Query(pattern=ENTITY_ID),
    offset: int = Query(0, ge=0, le=100_000),
    limit: int = Query(market.OFFERS_PAGE, ge=1, le=market.OFFERS_PAGE_MAX),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return _offers(request, db, server, item, offset, limit)


@router.get(
    "/mine",
    description="The caller's own live listing or null, and `planetScan`: whether scanning is "
    "`available`, for how many days a planet can be kept listed (`keepDays`), the caller's "
    "`scan` that is under way or just finished, and the planet they `keep` listed. API keys send "
    "an ownerRef.",
)
def mine(
    request: Request,
    owner_ref: str | None = Query(None, alias="ownerRef", pattern=OWNER_REF),
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    owners = _owners(request, principal, owner_ref)
    listing = market.live_listing(db, owners)
    return {
        "listing": market.own_payload(db, listing) if listing else None,
        "planetScan": planet_scan.state(db, owners),
    }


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
    if principal is not None and principal.actor.is_bot:
        owner = _bot_owner(principal, body.owner_ref)
        write_limiter.check(f"market:{principal.actor.user_id}", market.BOT_SAVES_PER_MINUTE)
        write_limiter.check(f"market:{owner.ref_hash}", market.SAVES_PER_MINUTE)
    elif body.owner_ref is not None:
        raise Forbidden("Only API keys send an ownerRef.")
    elif principal is not None:
        _limit_account_saves(request, principal)
        owner = market.account_owner(principal.actor.user_id)
        if token:
            planet_scan.adopt(db, owner, token, overwrite=body.overwrite)
    else:
        _limit_anonymous_saves(request)
        owner = token

    current = market.find_listing(db, owner) if owner is not None else None
    crops = [(crop.id, crop.price) for crop in body.crops]
    stored_prices = market.stored_prices(db, current, body.star_code)
    prices_from_scan = market.holds_scanned_prices(current, stored_prices, crops)
    checked = market.check_listing(
        db,
        stored_star_code=current.star_code if current else None,
        star_code=body.star_code,
        server=body.server,
        name=body.name,
        crops=crops,
        shop=[
            (item, None) if isinstance(item, str) else (item.id, item.price) for item in body.shop
        ],
        stored_prices=stored_prices,
        prices_from_scan=prices_from_scan,
    )
    if owner is None or (
        principal is None and current is None and not planet_scan.owns_scan_or_keep(db, owner)
    ):
        write_limiter.check(
            f"market-new:{_caller(request)}",
            market.ANONYMOUS_NEW_PER_DAY,
            window=market.DAY_SECONDS,
        )
        if owner is None or not (
            is_device_key(request.headers.get(TOKEN_HEADER, ""))
            or anonymous_passport.exists(db, owner.token_hash or "")
        ):
            issued, owner = market.new_token_owner()
    linked = (
        market.linked_account(db, body.owner_ref) if owner.ref_hash and body.owner_ref else None
    )
    listing = market.store_listing(db, owner, checked, linked, prices_from_scan)
    planet_scan.drop_other_planet(db, owner, listing.star_code)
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
    "starsea or paper) and, with activities, up to three hobby ids in the order they print on "
    "the card (decorating, blueprints, farming, flowerBreeding, bugCatching, fishing, "
    "beachcombing, cooking, outfits, photography, visitingFriends, bazaarGames). Any field may "
    "be left out to keep it.",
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
    if body.activities is not None:
        user = market.set_passport_activities(db, user, body.activities)
    return market.passport_state(db, user)


@router.post(
    "/passport/prices",
    description="Set the Greenmarket crop prices the signed-in member's passport image shows, "
    "for one server: send `server` and `crops` (crop id and price, inside each crop's limits and "
    "at most the listing maximum). An empty `crops` list removes them. Passport prices never "
    "create a market listing, and they stop showing at the next price change on that server, "
    "like listing prices do.",
)
def passport_prices(
    body: PricesIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal.actor.is_bot:
        raise Forbidden("Only a signed-in member sets this.")
    _limit_account_saves(request, principal)
    user = market.set_passport_prices(
        db, principal.user, body.server, [(crop.id, crop.price) for crop in body.crops]
    )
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
    description="What the passport image of one account, or of one passport made without an "
    "account, shows: the identity, the photo or closest neighbors, and, when there is a live "
    "listing, its prices. The token is opaque and unguessable. Unknown or expired tokens "
    "answer 404.",
)
def passport_card(
    request: Request,
    token: str = Path(pattern=r"^[A-Za-z0-9_-]{16,40}$"),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    try:
        return market.passport_card_payload(db, token)
    except NotFound:
        return market.anonymous_card_payload(db, token)


def _anonymous_key(request: Request) -> str | None:
    owner = _token(request)
    return owner.token_hash if owner else None


def _limited(key: str, limit: int, window: int = 60) -> None:
    try:
        write_limiter.check(key, limit, window=window)
    except HTTPException as refused:
        daily = window >= market.DAY_SECONDS
        raise HTTPException(
            429, "limit:day" if daily else "limit:minute", headers=refused.headers
        ) from refused


def _limit_anonymous_passports(request: Request, appearance: bool = False) -> str:
    require_same_site_json(request)
    caller = _caller(request)
    kind = "anon-passport-look" if appearance else "anon-passport"
    _limited(
        f"{kind}:{caller}",
        anonymous_passport.APPEARANCE_PER_MINUTE
        if appearance
        else anonymous_passport.SAVES_PER_MINUTE,
    )
    _limited(
        f"{kind}-day:{caller}",
        anonymous_passport.APPEARANCE_PER_DAY if appearance else anonymous_passport.SAVES_PER_DAY,
        window=market.DAY_SECONDS,
    )
    return caller


@router.get(
    "/anonymous-passport",
    description="The passport made on this device without an account, found by the device key "
    "sent in the x-market-token header: the details, the public passport token that addresses "
    "its image, the picture if there is one and when it expires. `passport` is null when there "
    "is none or it expired.",
)
def anonymous_passport_state(
    request: Request, db: Session = Depends(get_session)
) -> dict[str, Any]:
    _limit_reads(request)
    key = _anonymous_key(request)
    row = anonymous_passport.live(db, key) if key else None
    return {"passport": anonymous_passport.state(db, row) if row else None}


@router.post(
    "/anonymous-passport",
    description="Make or update the passport of a visitor who is not signed in. The passport "
    "belongs to the device key in the x-market-token header; with no key a new one is issued "
    "and returned as `token`, to be kept on the device. The details are checked exactly as "
    "for a member (in-game name, Star Code, UID, server, favorite neighbor and up to three best "
    "friends from the public neighbors). A passport expires 30 days after it was last saved, and "
    "never lives longer than 90 days after it was made. Send `activities` (up to three hobby ids) "
    "to set the hobbies on the card; leave it out to keep them. Send `frame` as true to leave "
    "the portrait empty for a picture the visitor's browser draws over the card, false to turn "
    "it off, or leave it out to keep it; the server never receives or stores that picture.",
)
def anonymous_passport_save(
    body: AnonymousPassportIn,
    request: Request,
    tasks: BackgroundTasks,
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    require_same_site_json(request)
    owner = _token(request)
    current = anonymous_passport.find(db, owner.token_hash) if owner and owner.token_hash else None
    player = body.player.model_dump(by_alias=True)
    look = body.look.model_dump(exclude_none=True) if body.look else None
    caller = _limit_anonymous_passports(
        request,
        appearance=anonymous_passport.appearance_only(
            current,
            player=player,
            planet_name=body.planet_name,
            friends=body.friends,
            look=look,
            prices_given=body.prices is not None,
            activities=body.activities,
        ),
    )
    details = anonymous_passport.check_details(
        db,
        player=player,
        planet_name=body.planet_name,
        friends=body.friends,
        show_uid=body.show_uid,
        shape=body.shape,
        theme=body.theme,
        look=look,
        prices=(
            (body.prices.server, [(crop.id, crop.price) for crop in body.prices.crops])
            if body.prices
            else None
        ),
        activities=body.activities,
        frame=body.frame,
        clear_look=body.clear_look,
        stored=current,
    )
    issued: str | None = None
    if owner is None or current is None or current.expires_at <= datetime.now(UTC):
        _limited(
            f"anon-passport-new:{caller}",
            anonymous_passport.NEW_PER_DAY,
            window=market.DAY_SECONDS,
        )
    if owner is None:
        issued, owner = market.new_token_owner()
    if owner.token_hash is None:
        raise Invalid("The device key is missing.")
    row, _ = anonymous_passport.store(db, owner.token_hash, details)
    tasks.add_task(anonymous_passport.purge_expired)
    return {"passport": anonymous_passport.state(db, row), "token": issued}


@router.post(
    "/anonymous-passport/delete",
    description="Delete the passport made on this device without an account, and its picture.",
)
def anonymous_passport_delete(
    request: Request, db: Session = Depends(get_session)
) -> dict[str, Any]:
    _limit_anonymous_passports(request)
    key = _anonymous_key(request)
    row = anonymous_passport.find(db, key) if key else None
    if row is not None:
        anonymous_passport.remove(db, row)
    return {"passport": None}


@router.post(
    "/anonymous-passport/claim",
    description="Move the passport made on this device without an account to the signed-in "
    "member's account, picture included. When the account already has passport details, "
    "answers 409 until the member confirms with `overwrite` set to true. The device passport "
    "is gone afterwards.",
)
def anonymous_passport_claim(
    body: ClaimIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal.actor.is_bot:
        raise Forbidden("Only a signed-in member sets this.")
    _limit_account_saves(request, principal)
    key = _anonymous_key(request)
    row = anonymous_passport.live(db, key) if key else None
    if row is None:
        raise anonymous_passport.missing()
    return anonymous_passport.claim(db, principal.actor, principal.user, row, body.overwrite)


@router.post(
    "/passports/{token}/report",
    description="Report a passport made without an account, from its public card, for its "
    "name or Star Code. Send a reason and an optional note. Each reporter counts once per "
    "passport; after 3 reports the passport is hidden until an admin reviews it. Anyone may "
    "report; nothing private is returned.",
)
def report_anonymous_passport(
    body: ReportIn,
    request: Request,
    tasks: BackgroundTasks,
    token: str = Path(pattern=r"^[A-Za-z0-9_-]{16,40}$"),
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if body.owner_ref is not None:
        raise Forbidden("Only API keys send an ownerRef.")
    if principal is not None and principal.actor.is_bot:
        raise Forbidden("Reports from API keys go through listings.")
    if principal is not None:
        check_csrf(request, principal)
        reporter = f"user:{principal.actor.user_id}"
    else:
        require_same_site_json(request)
        reporter = f"ip:{_caller(request)}"
    key = market.reporter_hash(reporter)
    write_limiter.check(f"passport-report:{key}", market.REPORTS_PER_MINUTE)
    write_limiter.check(
        f"passport-report-day:{key}", market.REPORTS_PER_DAY, window=market.DAY_SECONDS
    )
    summary = anonymous_passport.report(
        db, token, reporter=reporter, reason=body.reason, note=body.note
    )
    tasks.add_task(
        notify.send_market,
        notify.passport_report_message(summary, get_settings().frontend_url),
    )
    return {"reported": token}


@router.get(
    "/anonymous-passports",
    description="Admins only: the live passports made without an account, newest save first, "
    "with the name, Star Code, created and last-saved times and report counts.",
)
def anonymous_passports_admin(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return anonymous_passport.admin_list(db, actor)


@router.post(
    "/anonymous-passports/{reference}/delete",
    description="Admins only: delete a passport made without an account, by its public token "
    "or id.",
)
def anonymous_passport_admin_delete(
    reference: str = Path(pattern=r"^[A-Za-z0-9_-]{16,40}$"),
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    anonymous_passport.admin_delete(db, actor, reference)
    return {"deleted": reference}


@router.post(
    "/passport/photo",
    description="Set the signed-in member's passport photo, the picture that fills the photo "
    "frame of every share card of their listings. Send `data` (base64 or an image data URL) "
    "of a PNG, JPEG or WebP portrait with a 5 to 7 shape. It is re-encoded as JPEG without "
    "metadata. One picture per account; a new one replaces the old. Send `recipe` (version, "
    "background, pose, animation time and camera view) when the picture was taken from the "
    "3D character so the site can retake it later; without it the account keeps no recipe. A "
    "picture of a neighbor also sends `who` (the neighbor's short name) and `look` (the pieces "
    "and colors it wears) so the recipe opens that neighbor again.",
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
        recipe = body.recipe.stored() if body.recipe else None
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
    if not by_bot:
        anonymous_passport.report_with_listing(
            db, listing_id, reporter=reporter, reason=body.reason, note=summary["note"]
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
