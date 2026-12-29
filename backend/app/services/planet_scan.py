import hashlib
import hmac
import logging
import re
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import ColumnElement, delete, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.kinds import ENTITY_KINDS
from app.models import (
    Entity,
    MarketListing,
    PlanetKeep,
    PlanetKeepFlag,
    PlanetScan,
    PlanetScanPause,
)
from app.serialize import public_condition
from app.services import glenns_goods, market, market_feed
from app.services.editing import Invalid, ServiceError
from app.services.friends import NAME_MAX, STAR_CODE, clean_star_code, clean_text, star_code_server
from app.services.market import SCANS_UNDER_WAY, Owner

logger = logging.getLogger("miracleparade.planet_scan")

CHECK_GAP = timedelta(seconds=2)
SILENCE_ALLOWED = timedelta(minutes=2)
SLOW_AFTER = timedelta(minutes=5)
GIVE_UP_AFTER = timedelta(minutes=30)
NO_PRICES_WAIT = timedelta(minutes=10)
FORGET_AFTER = timedelta(hours=24)
SCANS_AT_ONCE = 40
AUTOMATIC_AT_ONCE = 25
MEMBER_KEEP_DAYS = 14
VISITOR_KEEP_DAYS = 7
MISSES_TO_END = 4
AFTER_CHANGE = timedelta(minutes=1)
SPREAD_SECONDS = 240
PASS_SECONDS = 45
PASS_BATCH = 100
FLAGS_PER_PASS = 20
FLAG_RETRY_MAX = timedelta(hours=1)
FLAG_DOUBLINGS_MAX = 6
REFUSALS_TO_PAUSE = 3
REFUSALS_COUNT_FOR = timedelta(minutes=5)

TEN_MINUTES = 600
POLLS_PER_MINUTE = 60
BOT_POLLS_PER_MINUTE = 1200
BOT_STARTS_PER_MINUTE = 120
CHANGES_PER_MINUTE = 20
BOT_CHANGES_PER_MINUTE = 120
ATTEMPTS_PER_MINUTE = 20
KEYS_PER_MINUTE = 20
POST_LOOKUPS_PER_MINUTE = 6
POST_LOOKUPS_PER_HOUR = 30

ENDING_REASONS = ("gone", "shape")
MISSING_REASONS = ("closed", "daily", "noPrices")
CROWDED_REASONS = ("busy", "full")


class ScanRefusal(ServiceError):
    def __init__(
        self,
        status: int,
        reason: str,
        message: str,
        *,
        retry_after: int | None = None,
        star_code: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.reason = reason
        self.retry_after = retry_after
        self.star_code = star_code

    def details(self) -> dict[str, Any]:
        found: dict[str, Any] = {"reason": self.reason}
        if self.retry_after is not None:
            wait = timedelta(seconds=self.retry_after)
            found["retryAt"] = _stamp(datetime.now(UTC) + wait)
        if self.star_code is not None:
            found["starCode"] = self.star_code
        return found

    def headers(self) -> dict[str, str]:
        return {} if self.retry_after is None else {"Retry-After": str(self.retry_after)}


@dataclass(frozen=True)
class Limits:
    per_ten_minutes: int
    per_day: int
    codes_per_day: int


VISITOR_LIMITS = Limits(3, 10, 3)
PERSON_LIMITS = Limits(5, 20, 5)
ADDRESS_LIMITS = Limits(10, 40, 15)


def _key_mark() -> str:
    settings = get_settings()
    key = settings.gg_api_key.get_secret_value().strip()
    mark = hmac.new(settings.secret_key.encode(), f"partner:{key}".encode(), hashlib.sha256)
    return mark.hexdigest()


def _paused_until(session: Session) -> datetime | None:
    until = session.scalar(
        select(PlanetScanPause.until).where(PlanetScanPause.key_mark == _key_mark())
    )
    return until if until is not None and until > datetime.now(UTC) else None


def _pause(session: Session, wait: timedelta) -> None:
    until = datetime.now(UTC) + wait
    session.execute(
        insert(PlanetScanPause)
        .values(key_mark=_key_mark(), until=until)
        .on_conflict_do_update(index_elements=["key_mark"], set_={"until": until})
    )


def _refusals_of(key_mark: str) -> ColumnElement[bool]:
    return PlanetScanPause.key_mark.startswith(f"{key_mark}:")


def _count_refusal(session: Session, refused: glenns_goods.KeyRefused) -> bool:
    now, key_mark = datetime.now(UTC), _key_mark()
    session.add(
        PlanetScanPause(key_mark=f"{key_mark}:{uuid.uuid4().hex}", until=now + REFUSALS_COUNT_FOR)
    )
    session.flush()
    in_a_row = session.scalar(
        select(func.count())
        .select_from(PlanetScanPause)
        .where(_refusals_of(key_mark), PlanetScanPause.until > now)
    )
    if (in_a_row or 0) < REFUSALS_TO_PAUSE:
        return False
    logger.error("the partner keeps refusing the key: GG_API_KEY needs to be replaced")
    session.execute(delete(PlanetScanPause).where(_refusals_of(key_mark)))
    _pause(session, refused.wait)
    return True


def _key_is_refused(session: Session, refused: glenns_goods.Refused | None) -> bool:
    if isinstance(refused, glenns_goods.KeyRefused):
        return _count_refusal(session, refused)
    if not isinstance(refused, glenns_goods.Unanswered):
        session.execute(delete(PlanetScanPause).where(_refusals_of(_key_mark())))
    return False


def available(session: Session) -> bool:
    return glenns_goods.enabled() and _paused_until(session) is None


def require_available(session: Session) -> None:
    if not glenns_goods.enabled():
        raise ScanRefusal(503, "unavailable", "Scanning is unavailable right now.")
    until = _paused_until(session)
    if until is not None:
        wait = max(1, int((until - datetime.now(UTC)).total_seconds()))
        raise ScanRefusal(
            503, "unavailable", "Scanning is unavailable right now.", retry_after=wait
        )


def lock_owners(session: Session, owners: list[Owner]) -> None:
    names = {
        f"planet-scan:{owner.user_id or owner.ref_hash or owner.token_hash}" for owner in owners
    }
    for name in sorted(names):
        session.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(name, 0))))


def keep_days(owner: Owner | None) -> int:
    if owner is None or owner.token_hash is not None:
        return VISITOR_KEEP_DAYS
    return MEMBER_KEEP_DAYS


def checked_code(star_code: str) -> tuple[str, str]:
    code = clean_star_code(star_code)
    server = star_code_server(code)
    if server is None:
        raise Invalid("Pick a server.")
    return code, server


def checked_name(name: str) -> str:
    return clean_text(name, NAME_MAX, "name")


def find(session: Session, owner: Owner, *, lock: bool = False) -> PlanetScan | None:
    query = select(PlanetScan).where(market.owned_by(owner, PlanetScan))
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return session.scalar(query)


def find_keep(session: Session, owner: Owner, *, lock: bool = False) -> PlanetKeep | None:
    query = select(PlanetKeep).where(market.owned_by(owner, PlanetKeep))
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return session.scalar(query)


def owns_scan_or_keep(session: Session, owner: Owner | None) -> bool:
    if owner is None:
        return False
    return find(session, owner) is not None or find_keep(session, owner) is not None


def _stamp(moment: datetime | None) -> str | None:
    return moment.astimezone(UTC).isoformat() if moment else None


def refusal(star_code: str, server: str, reason: str, retry_at: datetime | None) -> dict[str, Any]:
    return {
        "starCode": star_code,
        "server": server,
        "state": "failed",
        "reason": reason,
        "retryAt": _stamp(retry_at),
        "position": None,
        "waitSeconds": None,
        "paused": False,
        "slow": False,
        "keep": False,
    }


def _replaced(star_code: str, server: str) -> dict[str, Any]:
    return {**refusal(star_code, server, "", None), "state": "stopped", "reason": None}


def scan_payload(scan: PlanetScan) -> dict[str, Any]:
    running = scan.state in SCANS_UNDER_WAY
    return {
        "starCode": scan.star_code,
        "server": scan.server,
        "state": scan.state,
        "reason": scan.reason if scan.state == "failed" else None,
        "retryAt": _stamp(scan.retry_at) if scan.state == "failed" else None,
        "position": scan.position if scan.state == "waiting" else None,
        "waitSeconds": scan.wait_seconds if scan.state == "waiting" else None,
        "paused": scan.paused and running,
        "slow": running and scan.started_at <= datetime.now(UTC) - SLOW_AFTER,
        "keep": scan.keep,
    }


def _keep_payload(keep: PlanetKeep | None) -> dict[str, Any] | None:
    if keep is None:
        return None
    ended = keep.ended_at is not None
    return {
        "starCode": keep.star_code,
        "until": _stamp(keep.until),
        "missed": keep.misses > 0 and not ended,
        "ended": ended,
    }


def _shown_scan(session: Session, owners: list[Owner]) -> PlanetScan | None:
    recent = datetime.now(UTC) - FORGET_AFTER
    found = [scan for owner in owners if (scan := find(session, owner)) and not scan.automatic]
    running = [scan for scan in found if scan.state in SCANS_UNDER_WAY]
    finished = [
        scan
        for scan in found
        if scan.state in ("done", "failed")
        and not scan.dismissed
        and scan.finished_at
        and scan.finished_at > recent
    ]
    return next(iter([*running, *finished]), None)


def _shown_keep(session: Session, owners: list[Owner]) -> PlanetKeep | None:
    now = datetime.now(UTC)
    found = [find_keep(session, owner) for owner in owners]
    return next((keep for keep in found if keep is not None and keep.until > now), None)


def state(session: Session, owners: list[Owner]) -> dict[str, Any]:
    scan = _shown_scan(session, owners) if glenns_goods.enabled() else None
    return {
        "available": available(session),
        "keepDays": keep_days(owners[0] if owners else None),
        "scan": scan_payload(scan) if scan else None,
        "keep": _keep_payload(_shown_keep(session, owners)),
    }


def already_answered(
    session: Session, owner: Owner, star_code: str, keep: bool
) -> dict[str, Any] | None:
    scan = find(session, owner, lock=True)
    if scan is None or scan.star_code != star_code:
        return None
    if scan.state in SCANS_UNDER_WAY:
        scan.automatic = False
        scan.keep = scan.keep or keep
        session.flush()
        return scan_payload(scan)
    if scan.state == "failed" and scan.retry_at and scan.retry_at > datetime.now(UTC):
        scan.dismissed = False
        session.flush()
        return scan_payload(scan)
    return None


def _under_way(session: Session, *, automatic: bool) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(PlanetScan)
            .where(PlanetScan.state.in_(SCANS_UNDER_WAY), PlanetScan.automatic.is_(automatic))
        )
        or 0
    )


def line_is_full(session: Session) -> bool:
    return _under_way(session, automatic=False) >= SCANS_AT_ONCE


def _new_scan(
    session: Session,
    owner: Owner,
    *,
    star_code: str,
    server: str,
    name: str,
    keep: bool,
    linked_user_id: uuid.UUID | None,
    automatic: bool = False,
) -> uuid.UUID:
    session.execute(delete(PlanetScan).where(market.owned_by(owner, PlanetScan)))
    scan = PlanetScan(
        id=uuid.uuid4(),
        **market.owner_columns(owner),
        linked_user_id=linked_user_id,
        star_code=star_code,
        server=server,
        name=name,
        state="waiting",
        keep=keep,
        automatic=automatic,
        started_at=datetime.now(UTC),
    )
    session.add(scan)
    session.flush()
    return scan.id


def start(
    session: Session,
    owner: Owner,
    *,
    star_code: str,
    server: str,
    name: str,
    keep: bool,
    linked_user_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    try:
        scan_id = _new_scan(
            session,
            owner,
            star_code=star_code,
            server=server,
            name=name,
            keep=keep,
            linked_user_id=linked_user_id,
        )
        session.commit()
    except IntegrityError as raced:
        session.rollback()
        joined = already_answered(session, owner, star_code, keep)
        if joined is None:
            raise ScanRefusal(409, "raced", "Another scan started just now. Try again.") from raced
        return joined
    advance(session, scan_id)
    scan = session.get(PlanetScan, scan_id, populate_existing=True) or find(session, owner)
    return scan_payload(scan) if scan else _replaced(star_code, server)


def finished(session: Session, owner: Owner, scan: dict[str, Any]) -> dict[str, Any]:
    done = scan["state"] == "done"
    listing = market.live_listing(session, [owner]) if done else None
    keep = _shown_keep(session, [owner]) if done else None
    return {
        "listing": market.own_payload(session, listing) if listing else None,
        "keep": _keep_payload(keep),
    }


def _claim(session: Session, scan_id: uuid.UUID, now: datetime) -> PlanetScan | None:
    claimed = session.scalar(
        update(PlanetScan)
        .where(
            PlanetScan.id == scan_id,
            PlanetScan.state.in_(SCANS_UNDER_WAY),
            or_(PlanetScan.checked_at.is_(None), PlanetScan.checked_at <= now - CHECK_GAP),
            or_(PlanetScan.retry_at.is_(None), PlanetScan.retry_at <= now),
        )
        .values(checked_at=now)
        .returning(PlanetScan)
        .execution_options(populate_existing=True)
    )
    session.commit()
    return claimed


def _ask(scan: PlanetScan) -> tuple[glenns_goods.Job, bool]:
    if scan.job_id is None:
        return glenns_goods.submit(scan.star_code), scan.resent
    try:
        return glenns_goods.poll(scan.job_id), scan.resent
    except glenns_goods.UnknownJob:
        if scan.resent:
            raise glenns_goods.Refused("lost", timedelta(0)) from None
        return glenns_goods.submit(scan.star_code), True


def _running(session: Session, scan_id: uuid.UUID) -> PlanetScan | None:
    return session.scalar(
        select(PlanetScan)
        .where(PlanetScan.id == scan_id, PlanetScan.state.in_(SCANS_UNDER_WAY))
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def _may_still_answer(scan: PlanetScan, refused: glenns_goods.Refused, now: datetime) -> bool:
    if scan.started_at <= now - GIVE_UP_AFTER:
        return False
    if not isinstance(refused, glenns_goods.Unanswered):
        return (
            scan.job_id is not None and not refused.accepted and refused.reason in CROWDED_REASONS
        )
    if scan.job_id is None:
        return refused.slow and scan.started_at > now - SILENCE_ALLOWED
    return scan.answered_at is not None and scan.answered_at > now - SILENCE_ALLOWED


def _wait_for_the_partner(scan: PlanetScan, refused: glenns_goods.Refused, now: datetime) -> None:
    if isinstance(refused, glenns_goods.Unanswered):
        return
    scan.answered_at = now
    scan.retry_at = min(now + refused.wait, scan.started_at + GIVE_UP_AFTER)


def _others_may_ask(refused: glenns_goods.Refused | None) -> bool:
    if refused is None or refused.accepted:
        return True
    crowded = refused.reason in CROWDED_REASONS
    return not (crowded or isinstance(refused, glenns_goods.Unanswered | glenns_goods.KeyRefused))


def advance(session: Session, scan_id: uuid.UUID) -> bool:
    paused = _paused_until(session)
    claimed = _claim(session, scan_id, datetime.now(UTC))
    if claimed is None:
        return True
    job, refused, resent = None, None, claimed.resent
    try:
        if paused is not None:
            raise glenns_goods.KeyRefused(paused - datetime.now(UTC))
        job, resent = _ask(claimed)
    except glenns_goods.NoSlot:
        return True
    except glenns_goods.Refused as failure:
        refused = failure
    now = datetime.now(UTC)
    if paused is None:
        key_is_refused = _key_is_refused(session, refused)
        session.commit()
        if isinstance(refused, glenns_goods.KeyRefused) and not key_is_refused:
            refused = glenns_goods.Unanswered()
    lock_owners(session, [market.owner_of(claimed)])
    scan = _running(session, scan_id)
    others_may_ask = paused is not None or _others_may_ask(refused)
    if scan is None:
        session.commit()
        return others_may_ask
    if refused is not None:
        if _may_still_answer(scan, refused, now):
            _wait_for_the_partner(scan, refused, now)
        else:
            _fail(session, scan, refused.reason, now + refused.wait, now)
    elif job is not None and job.planet is not None:
        _finish(session, scan, job.planet, now)
    elif job is not None:
        scan.job_id, scan.state, scan.resent = job.id, job.state, resent
        scan.position, scan.wait_seconds = job.position, job.wait_seconds
        scan.paused, scan.answered_at, scan.retry_at = job.paused, now, None
        if scan.started_at <= now - GIVE_UP_AFTER:
            _fail(session, scan, "lost", now, now)
    session.commit()
    return others_may_ask


def _retry_after_old_prices(
    scan: PlanetScan, planet: glenns_goods.Planet, now: datetime
) -> datetime:
    soonest = now + glenns_goods.AFTER_FAILED_JOB
    return max(soonest, planet.prices_until + AFTER_CHANGE) if scan.automatic else soonest


def _finish(session: Session, scan: PlanetScan, planet: glenns_goods.Planet, now: datetime) -> None:
    if (
        planet.star_code != scan.star_code
        or planet.server != glenns_goods.SERVER_NAMES[scan.server]
    ):
        logger.warning("the partner answered for a different planet")
        _fail(session, scan, "down", now + glenns_goods.AFTER_FAILED_JOB, now)
        return
    if not planet.current:
        _fail(session, scan, "down", now + glenns_goods.AFTER_NO_JOB, now)
        return
    if planet.prices_read_after < market.oldest_reading_shown(scan.server, now):
        _fail(session, scan, "oldPrices", _retry_after_old_prices(scan, planet, now), now)
        return
    crops = market.scanned_crops(session, planet.crops) if planet.open else []
    if not crops:
        _fail(session, scan, "noPrices", now + NO_PRICES_WAIT, now)
        return
    owner = market.owner_of(scan)
    stock_is_current = planet.stock_read_after >= market.last_reset(scan.server, now)
    listing = market.store_scan(
        session,
        owner,
        star_code=scan.star_code,
        server=scan.server,
        name=scan.name,
        crops=crops,
        stock_count=planet.stock_count if stock_is_current else None,
        now=now,
        linked_user_id=scan.linked_user_id,
    )
    _settle_keep(session, scan, owner, listing.crops_until or now, now)
    if scan.automatic:
        session.delete(scan)
        return
    scan.state, scan.finished_at = "done", now
    scan.reason, scan.retry_at = None, None


def _soon_after(change: datetime, keep: PlanetKeep) -> datetime:
    return change + AFTER_CHANGE + timedelta(seconds=keep.id.int % SPREAD_SECONDS)


def _settle_keep(
    session: Session, scan: PlanetScan, owner: Owner, prices_until: datetime, now: datetime
) -> None:
    keep = find_keep(session, owner, lock=True)
    if scan.keep:
        _start_keep(
            session,
            owner,
            star_code=scan.star_code,
            server=scan.server,
            name=scan.name,
            linked_user_id=scan.linked_user_id,
            prices_until=prices_until,
            now=now,
        )
    elif keep is None:
        return
    elif keep.star_code != scan.star_code or keep.ended_at is not None:
        session.delete(keep)
    else:
        keep.misses = 0
        keep.next_at = _soon_after(prices_until, keep)


def _start_keep(
    session: Session,
    owner: Owner,
    *,
    star_code: str,
    server: str,
    name: str,
    linked_user_id: uuid.UUID | None,
    prices_until: datetime,
    now: datetime,
) -> None:
    keep = find_keep(session, owner, lock=True)
    if keep is None:
        keep = PlanetKeep(id=uuid.uuid4(), **market.owner_columns(owner))
        session.add(keep)
    keep.star_code, keep.server, keep.name = star_code, server, name
    keep.linked_user_id = linked_user_id
    keep.misses, keep.ended_at, keep.kept_since = 0, None, now
    keep.until = now + timedelta(days=keep_days(owner))
    keep.next_at = _soon_after(prices_until, keep)
    session.flush()


def _fail(
    session: Session, scan: PlanetScan, reason: str, retry_at: datetime, now: datetime
) -> None:
    if scan.automatic:
        _miss(session, scan, reason, retry_at, now)
        session.delete(scan)
        return
    scan.state, scan.reason = "failed", reason
    scan.retry_at, scan.finished_at = retry_at, now


def _miss(
    session: Session, scan: PlanetScan, reason: str, retry_at: datetime, now: datetime
) -> None:
    keep = find_keep(session, market.owner_of(scan), lock=True)
    if keep is None or keep.star_code != scan.star_code or keep.ended_at is not None:
        return
    if reason in ENDING_REASONS:
        keep.ended_at = now
    elif reason in MISSING_REASONS:
        keep.misses += 1
        change = market.next_turn(keep.server, market.PRICE_CHANGE_LOCAL_HOURS, now)
        keep.next_at = _soon_after(change, keep)
        if keep.misses >= MISSES_TO_END:
            keep.ended_at = now
    else:
        keep.next_at = max(retry_at, now + AFTER_CHANGE)


def check(session: Session, owners: list[Owner]) -> dict[str, Any]:
    scan = _shown_scan(session, owners) if glenns_goods.enabled() else None
    if scan is not None and scan.state in SCANS_UNDER_WAY:
        advance(session, scan.id)
    listing = market.live_listing(session, owners)
    return {
        **state(session, owners),
        "listing": market.own_payload(session, listing) if listing else None,
    }


def stop(session: Session, owners: list[Owner]) -> bool:
    lock_owners(session, owners)
    stopped = False
    for owner in owners:
        scan = find(session, owner, lock=True)
        if scan is None or scan.automatic:
            continue
        if scan.state in SCANS_UNDER_WAY:
            scan.state, scan.finished_at = "stopped", datetime.now(UTC)
            stopped = True
        else:
            scan.dismissed = True
    session.flush()
    return stopped


def set_keep(session: Session, owners: list[Owner], wanted: bool) -> dict[str, Any]:
    lock_owners(session, owners)
    listing = market.live_listing(session, owners)
    if wanted:
        now = datetime.now(UTC)
        if listing is None or listing.scanned_at is None:
            raise Invalid("Scan your planet first.")
        _start_keep(
            session,
            market.owner_of(listing),
            star_code=listing.star_code,
            server=listing.server,
            name=listing.name,
            linked_user_id=listing.linked_user_id,
            prices_until=listing.crops_until or now,
            now=now,
        )
    else:
        for owner in owners:
            session.execute(
                update(PlanetScan)
                .where(market.owned_by(owner, PlanetScan), PlanetScan.state.in_(SCANS_UNDER_WAY))
                .values(keep=False)
            )
            session.execute(delete(PlanetKeep).where(market.owned_by(owner, PlanetKeep)))
    return {
        **state(session, owners),
        "listing": market.own_payload(session, listing) if listing else None,
    }


def drop_other_planet(session: Session, owner: Owner, star_code: str) -> None:
    session.execute(
        delete(PlanetKeep).where(
            market.owned_by(owner, PlanetKeep), PlanetKeep.star_code != star_code
        )
    )


def _move(row: Any, account: Owner) -> None:
    row.user_id, row.token_hash = account.user_id, None


def adopt(session: Session, account: Owner, device: Owner, *, overwrite: bool = False) -> None:
    now = datetime.now(UTC)
    lock_owners(session, [account, device])
    held = {
        table: session.scalar(
            select(table)
            .where(market.owned_by(account, table))
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        for table in (MarketListing, PlanetScan, PlanetKeep)
    }
    current = {
        MarketListing: lambda row: row.expires_at > now,
        PlanetScan: lambda row: row.state in SCANS_UNDER_WAY,
        PlanetKeep: lambda row: row.ended_at is None and row.until > now,
    }
    for table, own in held.items():
        guest = session.scalar(
            select(table)
            .where(market.owned_by(device, table))
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if guest is None:
            continue
        if (
            table is MarketListing
            and not overwrite
            and own is not None
            and current[table](own)
            and current[table](guest)
        ):
            raise ScanRefusal(
                409,
                "overwrite",
                f"This browser also lists {guest.star_code} without an account. Confirm to "
                "remove that listing.",
                star_code=guest.star_code,
            )
        if own is not None and current[table](own):
            session.delete(guest)
            session.flush()
            continue
        if own is not None:
            session.delete(own)
            session.flush()
        _move(guest, account)
        if table is PlanetKeep:
            guest.until = guest.kept_since + timedelta(days=MEMBER_KEEP_DAYS)
        session.flush()


def _tidy(session: Session, now: datetime) -> None:
    session.execute(delete(PlanetScanPause).where(PlanetScanPause.until <= now))
    session.execute(delete(PlanetScan).where(PlanetScan.finished_at <= now - FORGET_AFTER))
    session.execute(
        delete(PlanetKeep).where(
            or_(PlanetKeep.ended_at <= now - FORGET_AFTER, PlanetKeep.until <= now)
        )
    )
    session.commit()


def _advance_alone(session: Session, scan_id: uuid.UUID) -> bool:
    try:
        return advance(session, scan_id)
    except SQLAlchemyError as failure:
        session.rollback()
        logger.warning("a scan could not be saved: %s", failure.__class__.__name__)
        return True


def _advance_waiting(session: Session, out_of_time: Callable[[], bool]) -> bool:
    waiting = session.scalars(
        select(PlanetScan.id)
        .where(
            PlanetScan.state.in_(SCANS_UNDER_WAY),
            or_(PlanetScan.retry_at.is_(None), PlanetScan.retry_at <= datetime.now(UTC)),
        )
        .order_by(PlanetScan.checked_at.nulls_first())
        .limit(PASS_BATCH)
    ).all()
    session.commit()
    return all(not out_of_time() and _advance_alone(session, scan_id) for scan_id in waiting)


def _read_again(session: Session, now: datetime, out_of_time: Callable[[], bool]) -> bool:
    due = session.scalars(
        select(PlanetKeep.id)
        .where(PlanetKeep.ended_at.is_(None), PlanetKeep.next_at <= now, PlanetKeep.until > now)
        .order_by(PlanetKeep.next_at)
        .limit(PASS_BATCH)
    ).all()
    session.commit()
    for keep_id in due:
        if out_of_time() or _under_way(session, automatic=True) >= AUTOMATIC_AT_ONCE:
            session.commit()
            return True
        due_keep = session.get(PlanetKeep, keep_id)
        if due_keep is not None:
            lock_owners(session, [market.owner_of(due_keep)])
        keep = session.get(PlanetKeep, keep_id, with_for_update=True, populate_existing=True)
        scan = find(session, market.owner_of(keep), lock=True) if keep else None
        if keep is None or (scan is not None and scan.state in SCANS_UNDER_WAY):
            session.commit()
            continue
        scan_id = _new_scan(
            session,
            market.owner_of(keep),
            star_code=keep.star_code,
            server=keep.server,
            name=keep.name,
            keep=False,
            linked_user_id=keep.linked_user_id,
            automatic=True,
        )
        keep.next_at = now + GIVE_UP_AFTER
        session.commit()
        if not _advance_alone(session, scan_id):
            return False
    return True


def _tell_partner(session: Session, flag: PlanetKeepFlag, listed: bool) -> bool:
    first_time = listed and not flag.asked_on
    flag.asked_on = flag.asked_on or listed
    flag.confirmed = False
    session.commit()
    settled, wait, others_may_ask = False, timedelta(0), True
    try:
        job = glenns_goods.submit(flag.star_code, keep_listed=listed)
        settled = job.state == "done"
        _key_is_refused(session, None)
        wait = timedelta(seconds=job.wait_seconds or 0)
    except glenns_goods.NoSlot:
        others_may_ask = False
        flag.asked_on = not first_time
    except glenns_goods.Refused as refused:
        others_may_ask = _others_may_ask(refused)
        wait = refused.wait
        settled = not listed and (refused.accepted or refused.reason in ENDING_REASONS)
        may_have_arrived = isinstance(refused, glenns_goods.Unanswered) and refused.sent
        if first_time and not may_have_arrived:
            flag.asked_on = False
        _key_is_refused(session, refused)
    if settled and not listed:
        session.delete(flag)
    elif settled:
        flag.confirmed, flag.tries, flag.next_at = True, 0, datetime.now(UTC)
    else:
        flag.tries += 1
        backoff = timedelta(minutes=2 ** min(flag.tries - 1, FLAG_DOUBLINGS_MAX))
        flag.next_at = datetime.now(UTC) + max(wait, min(backoff, FLAG_RETRY_MAX))
    session.commit()
    return others_may_ask


def _settle_flags(session: Session, now: datetime, out_of_time: Callable[[], bool]) -> None:
    wanted = set(
        session.scalars(
            select(PlanetKeep.star_code).where(
                PlanetKeep.ended_at.is_(None), PlanetKeep.until > now
            )
        )
    )
    flags = {flag.star_code: flag for flag in session.scalars(select(PlanetKeepFlag))}
    for star_code in wanted - flags.keys():
        flags[star_code] = PlanetKeepFlag(
            star_code=star_code, asked_on=False, confirmed=False, tries=0, next_at=now
        )
        session.add(flags[star_code])
    for star_code in flags.keys() - wanted:
        if not flags[star_code].asked_on:
            session.delete(flags.pop(star_code))
    session.commit()
    due = [
        flag
        for flag in flags.values()
        if flag.next_at <= now and not (flag.confirmed and flag.star_code in wanted)
    ]
    due.sort(key=lambda flag: (flag.next_at, flag.star_code))
    for flag in due[:FLAGS_PER_PASS]:
        if out_of_time() or not _tell_partner(session, flag, flag.star_code in wanted):
            return


def run_pass(sessions: sessionmaker[Session]) -> None:
    started = time.monotonic()
    now = datetime.now(UTC)

    def out_of_time() -> bool:
        return time.monotonic() - started > PASS_SECONDS

    with sessions() as session:
        _tidy(session, now)
        if not glenns_goods.enabled():
            return
        others_may_ask = _advance_waiting(session, out_of_time)
        if not available(session):
            return
        session.commit()
        if others_may_ask and _read_again(session, now, out_of_time):
            _settle_flags(session, now, out_of_time)


def refresh_market_feed(sessions: sessionmaker[Session]) -> None:
    with sessions() as session:
        if not available(session):
            return
        try:
            if market_feed.refresh(session):
                _key_is_refused(session, None)
        except glenns_goods.Refused as refused:
            logger.warning("the market lists of the partner stay as they were: %s", refused.reason)
            _key_is_refused(session, refused)
        session.commit()


def _posted_item(entity: Entity | None) -> dict[str, Any] | None:
    if entity is None:
        return None
    return {
        "id": entity.key,
        "kind": entity.kind,
        "slug": entity.slug or "",
        "name": entity.name,
        "icon": entity.icon,
    }


def _numbered(entities: list[Entity]) -> dict[str, Entity]:
    return {entity.key.split(".", 1)[1]: entity for entity in entities}


def _hidden_words(session: Session) -> tuple[set[str], list[re.Pattern[str]]]:
    unreleased = session.execute(
        select(Entity.kind, Entity.name["eng"].astext).where(~public_condition())
    ).all()
    released = set(
        session.scalars(select(func.lower(Entity.name["eng"].astext)).where(public_condition()))
    )
    names = {name.strip().lower() for _kind, name in unreleased if name and name.strip()}
    neighbors = [
        re.compile(rf"\b{re.escape(name.strip())}\b", re.IGNORECASE)
        for kind, name in unreleased
        if kind == "neighbor" and name and name.strip()
    ]
    return names - released, neighbors


def _shown_posts(
    session: Session, posts: tuple[glenns_goods.Post, ...]
) -> list[tuple[glenns_goods.Post, Entity | None]]:
    if not posts:
        return []
    keys = [f"{kind}.{post.number}" for post in posts for kind in ENTITY_KINDS]
    public = _numbered(
        list(session.scalars(select(Entity).where(Entity.key.in_(keys), public_condition())))
    )
    known = _numbered(list(session.scalars(select(Entity).where(Entity.key.in_(keys)))))
    unlisted = any(str(post.number) not in public for post in posts)
    hidden_names, hidden_neighbors = _hidden_words(session) if unlisted else (set(), [])
    shown = []
    for post in posts:
        number = str(post.number)
        if number in public:
            shown.append((post, public[number]))
            continue
        hidden = (
            number in known
            or post.name.lower() in hidden_names
            or any(neighbor.search(post.name) for neighbor in hidden_neighbors)
        )
        if not hidden:
            shown.append((post, None))
    return shown


def official_posts(session: Session, server: str, uid: str) -> dict[str, Any]:
    try:
        found = glenns_goods.posts(server, uid)
    except glenns_goods.Refused as refused:
        _key_is_refused(session, refused)
        session.commit()
        raise
    _key_is_refused(session, None)
    return {
        "server": server,
        "readAt": _stamp(found.read_at),
        "posts": [
            {
                "name": post.name,
                "price": post.price,
                "starCode": post.star_code if STAR_CODE.fullmatch(post.star_code) else None,
                "item": _posted_item(entity),
            }
            for post, entity in _shown_posts(session, found.posts)
        ],
    }
