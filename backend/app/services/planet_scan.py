import logging
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.kinds import ENTITY_KINDS
from app.models import Entity, MarketListing, PlanetKeep, PlanetKeepFlag, PlanetScan
from app.serialize import public_condition
from app.services import glenns_goods, market
from app.services.editing import Conflict, Invalid, ServiceError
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

TEN_MINUTES = 600
POLLS_PER_MINUTE = 60
BOT_STARTS_PER_MINUTE = 120
CHANGES_PER_MINUTE = 20
POST_LOOKUPS_PER_MINUTE = 6
POST_LOOKUPS_PER_HOUR = 30

ENDING_REASONS = ("gone", "shape")
MISSING_REASONS = ("closed", "daily", "noPrices")


class ScanningOff(ServiceError):
    status = 503


@dataclass(frozen=True)
class Limits:
    per_ten_minutes: int
    per_day: int
    codes_per_day: int


VISITOR_LIMITS = Limits(3, 10, 3)
PERSON_LIMITS = Limits(5, 20, 5)
ADDRESS_LIMITS = Limits(10, 40, 15)


def available() -> bool:
    return glenns_goods.enabled()


def require_available() -> None:
    if not available():
        raise ScanningOff("Scanning is not available right now.")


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
    scan = _shown_scan(session, owners) if available() else None
    return {
        "available": available(),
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


def _under_way(session: Session) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(PlanetScan)
            .where(PlanetScan.state.in_(SCANS_UNDER_WAY))
        )
        or 0
    )


def line_is_full(session: Session) -> bool:
    return _under_way(session) >= SCANS_AT_ONCE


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
            raise Conflict("Another scan started just now. Try again.") from raced
        return joined
    advance(session, scan_id)
    return scan_payload(session.get(PlanetScan, scan_id, populate_existing=True))


def _claim(session: Session, scan_id: uuid.UUID, now: datetime) -> PlanetScan | None:
    claimed = session.scalar(
        update(PlanetScan)
        .where(
            PlanetScan.id == scan_id,
            PlanetScan.state.in_(SCANS_UNDER_WAY),
            or_(PlanetScan.checked_at.is_(None), PlanetScan.checked_at <= now - CHECK_GAP),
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


def _may_still_answer(scan: PlanetScan, now: datetime) -> bool:
    if scan.job_id is None or scan.answered_at is None:
        return False
    return scan.answered_at > now - SILENCE_ALLOWED


def advance(session: Session, scan_id: uuid.UUID) -> bool:
    claimed = _claim(session, scan_id, datetime.now(UTC))
    if claimed is None:
        return True
    job, refused, resent, reachable = None, None, claimed.resent, True
    try:
        job, resent = _ask(claimed)
    except glenns_goods.NoSlot:
        return True
    except glenns_goods.Refused as failure:
        refused = failure
        reachable = not isinstance(failure, glenns_goods.Unanswered)
    now = datetime.now(UTC)
    scan = _running(session, scan_id)
    if scan is None:
        session.commit()
        return reachable
    if refused is not None:
        if reachable or not _may_still_answer(scan, now):
            _fail(session, scan, refused.reason, now + refused.wait, now)
    elif job is not None and job.planet is not None:
        _finish(session, scan, job.planet, now)
    elif job is not None:
        scan.job_id, scan.state, scan.resent = job.id, job.state, resent
        scan.position, scan.wait_seconds = job.position, job.wait_seconds
        scan.paused, scan.answered_at = job.paused, now
        if scan.started_at <= now - GIVE_UP_AFTER:
            _fail(session, scan, "lost", now, now)
    session.commit()
    return reachable


def _finish(session: Session, scan: PlanetScan, planet: glenns_goods.Planet, now: datetime) -> None:
    if (
        planet.star_code != scan.star_code
        or planet.server != glenns_goods.SERVER_NAMES[scan.server]
    ):
        logger.warning("the partner answered for a different planet")
        _fail(session, scan, "down", now + glenns_goods.AFTER_FAILED_JOB, now)
        return
    if not planet.current or planet.prices_until <= now:
        _fail(session, scan, "down", now + glenns_goods.AFTER_NO_JOB, now)
        return
    crops = market.scanned_crops(session, planet.crops) if planet.open else []
    if not crops:
        _fail(session, scan, "noPrices", now + NO_PRICES_WAIT, now)
        return
    owner = market.owner_of(scan)
    listing = market.store_scan(
        session,
        owner,
        star_code=scan.star_code,
        server=scan.server,
        name=scan.name,
        crops=crops,
        prices_until=planet.prices_until,
        stock_count=planet.stock_count,
        stock_until=planet.stock_until,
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
    scan = _shown_scan(session, owners) if available() else None
    if scan is not None and scan.state in SCANS_UNDER_WAY:
        advance(session, scan.id)
    listing = market.live_listing(session, owners)
    return {
        **state(session, owners),
        "listing": market.own_payload(session, listing) if listing else None,
    }


def stop(session: Session, owners: list[Owner]) -> None:
    for owner in owners:
        scan = find(session, owner, lock=True)
        if scan is None or scan.automatic:
            continue
        if scan.state in SCANS_UNDER_WAY:
            scan.state, scan.finished_at = "stopped", datetime.now(UTC)
        else:
            scan.dismissed = True
    session.flush()


def set_keep(session: Session, owners: list[Owner], wanted: bool) -> None:
    if not wanted:
        for owner in owners:
            session.execute(delete(PlanetKeep).where(market.owned_by(owner, PlanetKeep)))
            session.execute(
                update(PlanetScan)
                .where(market.owned_by(owner, PlanetScan), PlanetScan.state.in_(SCANS_UNDER_WAY))
                .values(keep=False)
            )
        return
    now = datetime.now(UTC)
    listing = market.live_listing(session, owners)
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


def drop_other_planet(session: Session, owner: Owner, star_code: str) -> None:
    session.execute(
        delete(PlanetKeep).where(
            market.owned_by(owner, PlanetKeep), PlanetKeep.star_code != star_code
        )
    )


def _move(row: Any, account: Owner) -> None:
    row.user_id, row.token_hash = account.user_id, None


def adopt(session: Session, account: Owner, device: Owner) -> None:
    now = datetime.now(UTC)
    held = {
        table: session.scalar(
            select(table).where(market.owned_by(account, table)).with_for_update()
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
            select(table).where(market.owned_by(device, table)).with_for_update()
        )
        if guest is None:
            continue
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
        .where(PlanetScan.state.in_(SCANS_UNDER_WAY))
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
        if out_of_time() or _under_way(session) >= AUTOMATIC_AT_ONCE:
            return False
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


def _tell_partner(session: Session, star_code: str, listed: bool) -> bool:
    try:
        glenns_goods.submit(star_code, keep_listed=listed)
    except (glenns_goods.NoSlot, glenns_goods.Unanswered):
        return False
    except glenns_goods.Refused as refused:
        if refused.reason in ("busy", "full"):
            return False
        if refused.reason == "down":
            return True
    if listed:
        session.merge(PlanetKeepFlag(star_code=star_code))
    else:
        session.execute(delete(PlanetKeepFlag).where(PlanetKeepFlag.star_code == star_code))
    session.commit()
    return True


def _settle_flags(session: Session, now: datetime, out_of_time: Callable[[], bool]) -> None:
    wanted = set(
        session.scalars(
            select(PlanetKeep.star_code).where(
                PlanetKeep.ended_at.is_(None), PlanetKeep.until > now
            )
        )
    )
    flagged = set(session.scalars(select(PlanetKeepFlag.star_code)))
    session.commit()
    changes = [(code, True) for code in sorted(wanted - flagged)]
    changes += [(code, False) for code in sorted(flagged - wanted)]
    for star_code, listed in changes[:FLAGS_PER_PASS]:
        if out_of_time() or not _tell_partner(session, star_code, listed):
            return


def run_pass(sessions: sessionmaker[Session]) -> None:
    started = time.monotonic()
    now = datetime.now(UTC)

    def out_of_time() -> bool:
        return time.monotonic() - started > PASS_SECONDS

    with sessions() as session:
        _tidy(session, now)
        if not available():
            return
        if _advance_waiting(session, out_of_time) and _read_again(session, now, out_of_time):
            _settle_flags(session, now, out_of_time)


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


def official_posts(session: Session, server: str, uid: str) -> dict[str, Any]:
    found = glenns_goods.posts(server, uid)
    keys = [f"{kind}.{post.number}" for post in found.posts for kind in ENTITY_KINDS]
    public = (
        session.scalars(select(Entity).where(Entity.key.in_(keys), public_condition())).all()
        if keys
        else []
    )
    by_number = {entity.key.split(".", 1)[1]: entity for entity in public}
    return {
        "server": server,
        "readAt": _stamp(found.read_at),
        "posts": [
            {
                "name": post.name,
                "price": post.price,
                "starCode": post.star_code if STAR_CODE.fullmatch(post.star_code) else None,
                "item": _posted_item(by_number.get(str(post.number))),
            }
            for post in found.posts
        ],
    }
