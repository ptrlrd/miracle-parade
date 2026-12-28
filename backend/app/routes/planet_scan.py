from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    client_address,
    get_principal,
    read_limiter,
    require_same_site_json,
    write_limiter,
)
from app.routes.market import OWNER_REF, OwnerIn, Server, StrictModel
from app.security import is_device_key
from app.services import anonymous_passport, glenns_goods, market, planet_scan
from app.services.editing import Forbidden
from app.services.planet_scan import ScanRefusal

router = APIRouter(prefix="/api/editor/market", tags=["market"])

TOKEN_HEADER = "x-market-token"

Window = tuple[str, int, int, str]


class PlanetScanIn(StrictModel):
    star_code: str = Field(alias="starCode", max_length=60)
    name: str = Field("", max_length=200)
    keep: bool = False
    overwrite: bool = False
    owner_ref: str | None = Field(None, alias="ownerRef", pattern=OWNER_REF)


class KeepIn(OwnerIn):
    keep: bool
    overwrite: bool = False


class OfficialPostsIn(StrictModel):
    server: Server
    uid: str = Field(pattern=r"^[0-9]{9}$")


def _device(request: Request) -> market.Owner | None:
    return market.token_owner(request.headers.get(TOKEN_HEADER))


def _is_bot(principal: Principal | None) -> bool:
    return principal is not None and principal.actor.is_bot


def _bot_owner(principal: Principal, owner_ref: str | None) -> market.Owner:
    market.require_market_bot(principal.actor)
    if not owner_ref:
        raise Forbidden("An API key scans for a person: send their ownerRef.")
    return market.reference_owner(owner_ref)


def _owners(
    request: Request, principal: Principal | None, owner_ref: str | None
) -> list[market.Owner]:
    if principal is not None and principal.actor.is_bot:
        return [_bot_owner(principal, owner_ref)]
    if owner_ref is not None:
        raise Forbidden("Only API keys send an ownerRef.")
    account = [market.account_owner(principal.actor.user_id)] if principal else []
    device = _device(request)
    return [*account, *([device] if device else [])]


def _guard_write(request: Request, principal: Principal | None) -> None:
    if _is_bot(principal):
        return
    require_same_site_json(request)
    if principal is not None:
        check_csrf(request, principal)


def _who(owner: market.Owner) -> str:
    return str(owner.user_id or owner.ref_hash or owner.token_hash)


def _too_many(refused: HTTPException, window: int = 60) -> ScanRefusal:
    wait = int((refused.headers or {}).get("Retry-After", window))
    return ScanRefusal(429, "limit", "Too many requests. Slow down.", retry_after=wait)


def _charge_attempt(
    request: Request, principal: Principal | None, owners: list[market.Owner]
) -> None:
    try:
        if principal is not None and principal.actor.is_bot:
            bot = f"planet-scan-bot:{principal.actor.user_id}"
            write_limiter.check(bot, planet_scan.BOT_STARTS_PER_MINUTE)
        who = _who(owners[0]) if principal is not None else client_address(request)
        write_limiter.check(f"planet-scan-try:{who}", planet_scan.ATTEMPTS_PER_MINUTE)
    except HTTPException as refused:
        raise _too_many(refused) from refused


def _windows(who: str, star_code: str, limits: planet_scan.Limits) -> list[Window]:
    day = market.DAY_SECONDS
    windows = [
        (f"planet-scan:{who}", limits.per_ten_minutes, planet_scan.TEN_MINUTES, "limit"),
        (f"planet-scan-day:{who}", limits.per_day, day, "dayScans"),
    ]
    seen = f"planet-scan-code:{who}:{star_code}"
    try:
        write_limiter.check(seen, 1, window=day, record=False)
    except HTTPException:
        return windows
    return [
        *windows,
        (f"planet-scan-codes:{who}", limits.codes_per_day, day, "dayCodes"),
        (seen, 1, day, "dayCodes"),
    ]


def _charge(windows: list[Window]) -> tuple[str, datetime] | None:
    for key, limit, window, reason in windows:
        try:
            write_limiter.check(key, limit, window=window, record=False)
        except HTTPException as refused:
            wait = int((refused.headers or {}).get("Retry-After", window))
            return reason, datetime.now(UTC) + timedelta(seconds=wait)
    for key, limit, window, _reason in windows:
        write_limiter.check(key, limit, window=window)
    return None


def _known_device(db: Session, owner: market.Owner, request: Request) -> bool:
    return (
        is_device_key(request.headers.get(TOKEN_HEADER, ""))
        or market.find_listing(db, owner) is not None
        or planet_scan.owns_scan_or_keep(db, owner)
        or anonymous_passport.exists(db, owner.token_hash or "")
    )


def _start_windows(
    db: Session,
    request: Request,
    principal: Principal | None,
    owner: market.Owner,
    star_code: str,
) -> list[Window]:
    if principal is not None:
        return _windows(_who(owner), star_code, planet_scan.PERSON_LIMITS)
    address = client_address(request)
    windows = [
        *_windows(_who(owner), star_code, planet_scan.VISITOR_LIMITS),
        *_windows(address, star_code, planet_scan.ADDRESS_LIMITS),
    ]
    if market.find_listing(db, owner) is None and not planet_scan.owns_scan_or_keep(db, owner):
        windows.append(
            (
                f"market-new:{address}",
                market.ANONYMOUS_NEW_PER_DAY,
                market.DAY_SECONDS,
                "newListings",
            )
        )
    return windows


@router.post(
    "/device-key",
    description="A new device key for a visitor who is not signed in. Keep it on the device and "
    "send it in the x-market-token header, so that a scan belongs to the device from the start.",
)
def device_key(
    request: Request, principal: Principal | None = Depends(get_principal)
) -> dict[str, str]:
    if _is_bot(principal):
        raise Forbidden("Only people on the site use a device key.")
    _guard_write(request, principal)
    write_limiter.check(f"device-key:{client_address(request)}", planet_scan.KEYS_PER_MINUTE)
    token, _owner = market.new_token_owner()
    return {"token": token}


@router.post(
    "/planet-scan",
    description="Scan a planet and put its crop prices on the Market. Send the Star Code, "
    "optionally the player `name` for a new listing, and `keep` to scan the planet again after "
    "every price change. Answers with `scan`: its `state` is waiting, working, done or failed, "
    "with the `position` and `waitSeconds` while it waits, or a `reason` and `retryAt` after it "
    "failed. A second request for the same Star Code joins the scan under way; one for another "
    "Star Code replaces it. When the scan is done, `listing` and `keep` say what is listed and "
    "kept. No account is needed: without a device key a new one comes back as `token`. A 409 with "
    "the `reason` overwrite means that this device holds another listing: send `overwrite` to "
    "remove it. A 429 or 503 has a `reason` too. API keys send an ownerRef.",
)
def start(
    body: PlanetScanIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _guard_write(request, principal)
    owners = _owners(request, principal, body.owner_ref)
    _charge_attempt(request, principal, owners)
    planet_scan.require_available(db)
    star_code, server = planet_scan.checked_code(body.star_code)
    name = planet_scan.checked_name(body.name)
    linked = market.linked_account(db, body.owner_ref or "") if _is_bot(principal) else None
    issued = None
    if owners and (principal is not None or _known_device(db, owners[0], request)):
        owner = owners[0]
    else:
        issued, owner = market.new_token_owner()
    planet_scan.lock_owners(db, [owner, *owners])
    if principal is not None and len(owners) > 1:
        planet_scan.adopt(db, owners[0], owners[1], overwrite=body.overwrite)
    scan = planet_scan.already_answered(db, owner, star_code, body.keep)
    if scan is None and planet_scan.line_is_full(db):
        retry_at = datetime.now(UTC) + glenns_goods.AFTER_NO_JOB
        scan, issued = planet_scan.refusal(star_code, server, "full", retry_at), None
    if scan is None:
        refused = _charge(_start_windows(db, request, principal, owner, star_code))
        if refused is not None:
            scan, issued = planet_scan.refusal(star_code, server, *refused), None
    if scan is None:
        scan = planet_scan.start(
            db,
            owner,
            star_code=star_code,
            server=server,
            name=name,
            keep=body.keep,
            linked_user_id=linked,
        )
    return {"scan": scan, "token": issued, **planet_scan.finished(db, owner, scan)}


def _limit_polls(request: Request, principal: Principal | None, owners: list[market.Owner]) -> None:
    if principal is not None and principal.actor.is_bot:
        bot = f"planet-scan-poll-bot:{principal.actor.user_id}"
        read_limiter.check(bot, planet_scan.BOT_POLLS_PER_MINUTE)
        read_limiter.check(f"planet-scan-poll:{_who(owners[0])}", planet_scan.POLLS_PER_MINUTE)
        return
    read_limiter.check(
        f"{client_address(request)}|market", get_settings().read_rate_limit_per_minute
    )


@router.get(
    "/planet-scan",
    description="The caller's scan, looked up once more while it is under way: poll every three "
    "seconds. Answers with whether scanning is `available`, `keepDays`, the `scan` or null, the "
    "planet they `keep` listed or null, and their `listing`, which has the scanned prices once "
    "the scan is done. API keys send an ownerRef and are limited for each person.",
)
def current(
    request: Request,
    owner_ref: str | None = Query(None, alias="ownerRef", pattern=OWNER_REF),
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    owners = _owners(request, principal, owner_ref)
    _limit_polls(request, principal, owners)
    return planet_scan.check(db, owners)


def _change(
    request: Request, principal: Principal | None, owner_ref: str | None
) -> list[market.Owner]:
    _guard_write(request, principal)
    owners = _owners(request, principal, owner_ref)
    if not owners:
        raise HTTPException(401, "Send the edit token of the listing.")
    if principal is not None and principal.actor.is_bot:
        bot = f"planet-scan-change-bot:{principal.actor.user_id}"
        write_limiter.check(bot, planet_scan.BOT_CHANGES_PER_MINUTE)
    who = _who(owners[0]) if principal is not None else client_address(request)
    write_limiter.check(f"planet-scan-change:{who}", planet_scan.CHANGES_PER_MINUTE)
    return owners


@router.post(
    "/planet-scan/stop",
    description="Stop the caller's scan, or put away one that finished so that it is no longer "
    "shown. `stopped` says whether a scan was under way. The listing stays as it is. API keys "
    "send an ownerRef.",
)
def stop(
    body: OwnerIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    owners = _change(request, principal, body.owner_ref)
    stopped = planet_scan.stop(db, owners)
    return {**planet_scan.state(db, owners), "stopped": stopped}


@router.post(
    "/planet-scan/keep",
    description="Turn scanning the caller's planet again after every price change on or off with "
    "`keep`. Turning it on needs a scanned listing and lasts for `keepDays`. Answers with what is "
    "kept (`keep`) and the `listing`. API keys send an ownerRef.",
)
def keep(
    body: KeepIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    owners = _change(request, principal, body.owner_ref)
    if body.keep:
        planet_scan.require_available(db)
        if principal is not None and len(owners) > 1:
            planet_scan.adopt(db, owners[0], owners[1], overwrite=body.overwrite)
    return planet_scan.set_keep(db, owners, body.keep)


@router.post(
    "/official-posts",
    description="What a player has posted on the game's official market, by `uid` (9 digits) and "
    "`server`. `readAt` is when that market was last read, or null when it has not been read yet; "
    "each post has the item name, the price, the Star Code or null, and `item` when it has a page "
    "here. Items that are not released are left out. The UID is not stored. No account is needed.",
)
def official_posts(
    body: OfficialPostsIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if _is_bot(principal):
        raise Forbidden("Only people on the site look up their posts.")
    _guard_write(request, principal)
    planet_scan.require_available(db)
    who = str(principal.actor.user_id) if principal else client_address(request)
    write_limiter.check(f"official-posts:{who}", planet_scan.POST_LOOKUPS_PER_MINUTE)
    write_limiter.check(
        f"official-posts-hour:{who}",
        planet_scan.POST_LOOKUPS_PER_HOUR,
        window=market.HOUR_SECONDS,
    )
    try:
        return planet_scan.official_posts(db, body.server, body.uid)
    except glenns_goods.NoSlot as busy:
        raise HTTPException(503, "The posts can't be loaded right now.") from busy
    except glenns_goods.Refused as refused:
        if refused.reason == "busy":
            wait = str(int(refused.wait.total_seconds()))
            raise HTTPException(
                429, "Too many requests. Slow down.", headers={"Retry-After": wait}
            ) from refused
        raise HTTPException(503, "The posts can't be loaded right now.") from refused
