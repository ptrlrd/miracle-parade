import logging
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.models import Entity, MarketListing, PlanetLookup, PlanetLookupPause
from app.services import market
from app.services.editing import Invalid

logger = logging.getLogger("miracleparade.lookup")

STAR_CODE_LETTERS = "2346789ABCDEFGHIJKMNPQRTUVWXYZ"
PREFIXES = {"USA": "us", "EUR": "eu", "ASIA": "asia", "THM": "cht"}
SITE_SERVERS = {"us": "america", "eu": "europe", "asia": "asia", "cht": "tw"}
PUBLIC_SERVERS = {site: public for public, site in SITE_SERVERS.items()}
STAR_CODE = re.compile(rf"(USA|EUR|ASIA|THM)-?([{STAR_CODE_LETTERS}]{{6,10}})")
INPUT_MAX = 60

QUEUED, RUNNING, OK, FAILED = "queued", "running", "ok", "failed"
OPEN_STATUSES = (QUEUED, RUNNING)
WORKER_WHYS = ("not_found", "revoked", "door", "shape", "server", "day", "later")
DOWN = "down"
SHAPE = "shape"

ANSWER_SECONDS = 120
MOST_ATTEMPTS = 3
FAILURE_MEMORY = timedelta(minutes=10)
KEEP_FINISHED = timedelta(hours=24)
QUEUE_MOST = 200
PAUSE_MOST = 3600
SUBMISSIONS = 10
SUBMISSION_WINDOW = 600
MULTIPLIER_MOST = 1000
GLENN_MOST = 400
CROPS_MOST = 3
RETRY_NOTE_MAX = 300
PAUSE_ROW = 1
NOT_AN_ITEM = ("neighbor",)


class LookupRefused(Exception):
    def __init__(self, status: int, why: str):
        super().__init__(why)
        self.status = status
        self.why = why


class BadAnswer(Exception):
    pass


@dataclass(frozen=True)
class StarCode:
    code: str
    server: str

    @property
    def bare(self) -> str:
        return self.code.split("-", 1)[1]

    @property
    def site_server(self) -> str:
        return SITE_SERVERS[self.server]


def read_star_code(value: Any) -> StarCode | None:
    if not isinstance(value, str) or len(value) > INPUT_MAX:
        return None
    squeezed = re.sub(r"\s+", "", value.upper())
    match = STAR_CODE.fullmatch(squeezed)
    if match is None:
        return None
    prefix, rest = match.groups()
    return StarCode(f"{prefix}-{rest}", PREFIXES[prefix])


def _now() -> datetime:
    return datetime.now(UTC)


def _unix(moment: datetime) -> int:
    return int(moment.timestamp())


def _owner_fields(owner: market.Owner) -> dict[str, Any]:
    return {
        "user_id": owner.user_id,
        "token_hash": owner.token_hash,
        "owner_ref_hash": owner.ref_hash,
    }


def _owner_of(job: PlanetLookup) -> market.Owner:
    return market.Owner(job.user_id, job.token_hash, job.owner_ref_hash)


def _forget_old(session: Session, now: datetime) -> None:
    session.execute(
        delete(PlanetLookup).where(
            PlanetLookup.status.in_((OK, FAILED)),
            PlanetLookup.finished_at < now - KEEP_FINISHED,
        )
    )


def release_unanswered(session: Session, now: datetime | None = None) -> None:
    now = now or _now()
    late = session.scalars(
        select(PlanetLookup)
        .where(
            PlanetLookup.status == RUNNING,
            PlanetLookup.handed_out_at < now - timedelta(seconds=ANSWER_SECONDS),
        )
        .with_for_update(skip_locked=True)
    ).all()
    for job in late:
        job.handed_out_at = None
        if job.attempts >= MOST_ATTEMPTS:
            job.status, job.why, job.finished_at = FAILED, DOWN, now
            logger.warning("planet lookup %s got no answer %s times", job.id, job.attempts)
        else:
            job.status, job.queued_at = QUEUED, now
    session.flush()


def _current_listing(session: Session, star: StarCode, now: datetime) -> MarketListing | None:
    server = star.site_server
    return session.scalar(
        market._live(session, server, now)
        .where(
            MarketListing.star_code.in_((star.code, star.bare)),
            MarketListing.saved_at >= market.last_price_change(server, now),
        )
        .limit(1)
    )


def _listing_is_current(listing: MarketListing | None, now: datetime) -> bool:
    return (
        listing is not None
        and listing.expires_at > now
        and listing.saved_at >= market.last_price_change(listing.server, now)
    )


def _latest(session: Session, code: str, *where: Any) -> PlanetLookup | None:
    return session.scalar(
        select(PlanetLookup)
        .where(PlanetLookup.code == code, *where)
        .order_by(PlanetLookup.created_at.desc(), PlanetLookup.id.desc())
        .limit(1)
    )


def _new_job(
    session: Session, star: StarCode, owner: market.Owner, now: datetime, **fields: Any
) -> PlanetLookup:
    job = PlanetLookup(
        code=star.code,
        server=star.server,
        created_at=now,
        queued_at=now,
        **_owner_fields(owner),
        **fields,
    )
    session.add(job)
    session.flush()
    return job


def has_asked(session: Session, owner: market.Owner) -> bool:
    if owner.token_hash is None:
        return False
    return (
        session.scalar(
            select(PlanetLookup.id).where(PlanetLookup.token_hash == owner.token_hash).limit(1)
        )
        is not None
    )


def submit(
    session: Session,
    star: StarCode,
    new_owner: Callable[[], market.Owner],
    admit: Callable[[], None],
    now: datetime | None = None,
) -> PlanetLookup:
    now = now or _now()
    _forget_old(session, now)
    release_unanswered(session, now)
    open_job = _latest(session, star.code, PlanetLookup.status.in_(OPEN_STATUSES))
    if open_job is not None:
        return open_job
    failed = _latest(
        session,
        star.code,
        PlanetLookup.status == FAILED,
        PlanetLookup.finished_at >= now - FAILURE_MEMORY,
    )
    if failed is not None:
        return failed
    done = _latest(session, star.code, PlanetLookup.status == OK)
    if done is not None and _listing_is_current(
        session.get(MarketListing, done.listing_id) if done.listing_id else None, now
    ):
        return done
    listed = _current_listing(session, star, now)
    if listed is not None:
        owner = market.Owner(listed.user_id, listed.token_hash, listed.owner_ref_hash)
        return _new_job(session, star, owner, now, status=OK, listing_id=listed.id, finished_at=now)
    waiting = session.scalar(
        select(func.count()).select_from(PlanetLookup).where(PlanetLookup.status == QUEUED)
    )
    if (waiting or 0) >= QUEUE_MOST:
        raise LookupRefused(409, "many")
    admit()
    return _new_job(session, star, new_owner(), now, status=QUEUED)


def find(session: Session, job_id: int, now: datetime | None = None) -> PlanetLookup | None:
    now = now or _now()
    _forget_old(session, now)
    release_unanswered(session, now)
    return session.get(PlanetLookup, job_id)


def position(session: Session, job: PlanetLookup) -> int:
    if job.status != QUEUED:
        return 0
    ahead = session.scalar(
        select(func.count())
        .select_from(PlanetLookup)
        .where(
            PlanetLookup.status == QUEUED,
            or_(
                PlanetLookup.queued_at < job.queued_at,
                (PlanetLookup.queued_at == job.queued_at) & (PlanetLookup.id < job.id),
            ),
        )
    )
    return int(ahead or 0)


def _numeric_id(key: str | None) -> int | None:
    tail = key.rsplit(".", 1)[-1] if key and "." in key else ""
    return int(tail) if tail.isdigit() else None


def planet_payload(session: Session, listing: MarketListing, now: datetime) -> dict[str, Any]:
    data = market.market_data(session)
    current = listing.saved_at >= market.last_price_change(listing.server, now)
    crops = [crop for crop in listing.crops if isinstance(crop, dict)]
    entities = market._crop_entities(
        session, [data.crops[crop["id"]] for crop in crops if crop.get("id") in data.crops]
    )
    shown = []
    for crop in crops:
        known = data.crops.get(crop.get("id"))
        if known is None:
            continue
        coin = market._whole(crop.get("price")) if current else None
        pct = round(coin * 100 / known.base) - 100 if coin is not None and known.base else None
        art = market._crop_payload(entities, known)
        shown.append(
            {
                "item_id": _numeric_id(known.entity),
                "key": known.key,
                "coin": coin,
                "pct": pct,
                "name": known.name.get("eng"),
                "icon": art["icon"],
            }
        )
    stock = market._stock(listing)
    return {
        "id": str(listing.id),
        "server": PUBLIC_SERVERS.get(listing.server, listing.server),
        "code": listing.star_code,
        "name": listing.name,
        "current": current,
        "glenn": {
            "count": len(stock),
            "items": [
                {"item_id": _numeric_id(key), "key": key, "price": price} for key, price in stock
            ],
        },
        "greenmarket": {"open": bool(shown), "crops": shown},
        "resets": {
            "glenn": _unix(market.next_turn(listing.server, market.RESET_LOCAL_HOURS, now)),
            "prices": _unix(market.next_turn(listing.server, market.PRICE_CHANGE_LOCAL_HOURS, now)),
        },
        "saved_at": _unix(listing.saved_at),
    }


def job_payload(session: Session, job: PlanetLookup, now: datetime | None = None) -> dict[str, Any]:
    now = now or _now()
    listing = session.get(MarketListing, job.listing_id) if job.listing_id else None
    return {
        "id": job.id,
        "code": job.code,
        "server": job.server,
        "status": job.status,
        "why": job.why,
        "position": position(session, job),
        "planet": planet_payload(session, listing, now) if job.status == OK and listing else None,
    }


def shape_payload() -> dict[str, Any]:
    return {
        "id": 0,
        "code": None,
        "server": None,
        "status": FAILED,
        "why": SHAPE,
        "position": 0,
        "planet": None,
    }


def paused_until(session: Session) -> datetime | None:
    row = session.get(PlanetLookupPause, PAUSE_ROW)
    return row.until if row else None


def _pause(session: Session, seconds: float, now: datetime) -> None:
    until = now + timedelta(seconds=seconds)
    row = session.get(PlanetLookupPause, PAUSE_ROW, with_for_update=True)
    if row is None:
        session.add(PlanetLookupPause(id=PAUSE_ROW, until=until))
    elif row.until < until:
        row.until = until
    session.flush()


def next_job(session: Session, now: datetime | None = None) -> PlanetLookup | None:
    now = now or _now()
    release_unanswered(session, now)
    until = paused_until(session)
    if until is not None and until > now:
        return None
    busy = session.scalar(
        select(func.count()).select_from(PlanetLookup).where(PlanetLookup.status == RUNNING)
    )
    if busy:
        return None
    job = session.scalar(
        select(PlanetLookup)
        .where(PlanetLookup.status == QUEUED)
        .order_by(PlanetLookup.queued_at, PlanetLookup.id)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if job is None:
        return None
    job.status, job.handed_out_at = RUNNING, now
    job.attempts += 1
    session.flush()
    return job


def worker_job(job: PlanetLookup) -> dict[str, Any]:
    return {"job": {"id": job.id, "server": job.server, "code": job.code}}


def _whole(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _checked_answer(job: PlanetLookup, body: Any) -> dict[str, Any]:
    if not isinstance(body, dict):
        raise BadAnswer("The answer must be a JSON object.")
    if "visit" in body:
        raise BadAnswer("Send the reduced planet row, not the visit.")
    status = body.get("status")
    if status == FAILED:
        if body.get("why") not in WORKER_WHYS:
            raise BadAnswer("Unknown why.")
        return body
    if status == "retry":
        why, pause = body.get("why"), body.get("pause_s")
        if why is not None and not isinstance(why, str):
            raise BadAnswer("why must be text.")
        if pause is not None and (
            isinstance(pause, bool)
            or not isinstance(pause, int | float)
            or not 0 <= pause <= PAUSE_MOST
        ):
            raise BadAnswer(f"pause_s must be a number from 0 to {PAUSE_MOST}.")
        return body
    if status != OK:
        raise BadAnswer("Unknown status.")
    if not _whole(body.get("fetched_at")):
        raise BadAnswer("fetched_at must be a whole number.")
    if body.get("code") != job.code:
        raise BadAnswer("code does not match the job.")
    greenmarket, glenn = body.get("greenmarket"), body.get("glenn")
    if not isinstance(greenmarket, dict) or not isinstance(glenn, dict):
        raise BadAnswer("greenmarket and glenn are required.")
    if not isinstance(greenmarket.get("open"), bool):
        raise BadAnswer("greenmarket.open must be true or false.")
    crops, items = greenmarket.get("crops"), glenn.get("items")
    if not isinstance(crops, list) or len(crops) > CROPS_MOST:
        raise BadAnswer(f"greenmarket.crops must be a list of up to {CROPS_MOST}.")
    if not isinstance(items, list) or len(items) > GLENN_MOST:
        raise BadAnswer(f"glenn.items must be a list of up to {GLENN_MOST}.")
    for crop in crops:
        multiplier = crop.get("multiplier") if isinstance(crop, dict) else None
        if not isinstance(crop, dict) or not _whole(crop.get("item_id")):
            raise BadAnswer("Each crop needs a whole item_id.")
        if multiplier is not None and not (
            _whole(multiplier) and 1 <= multiplier <= MULTIPLIER_MOST
        ):
            raise BadAnswer(f"multiplier must be a whole number from 1 to {MULTIPLIER_MOST}.")
    for item in items:
        if not isinstance(item, dict) or not _whole(item.get("item_id")):
            raise BadAnswer("Each Glenn item needs a whole item_id.")
        if not _whole(item.get("price")) or item["price"] < 0:
            raise BadAnswer("Each Glenn price must be a whole number of 0 or more.")
    return body


def crop_price(base: int, multiplier: int) -> int:
    return (base * multiplier + 50) // 100


def _known_items(session: Session, ids: set[int]) -> dict[int, list[str]]:
    if not ids:
        return {}
    tail = func.split_part(Entity.key, ".", 2)
    rows = session.scalars(
        select(Entity.key).where(
            tail.in_([str(each) for each in ids]), Entity.kind.not_in(NOT_AN_ITEM)
        )
    ).all()
    found: dict[int, list[str]] = {}
    for key in rows:
        number = _numeric_id(key)
        if number is not None:
            found.setdefault(number, []).append(key)
    return found


def _listing_from_answer(
    session: Session, job: PlanetLookup, answer: dict[str, Any]
) -> market.CheckedListing:
    data = market.market_data(session)
    crops_by_id = {
        number: crop
        for crop in data.crops.values()
        if (number := _numeric_id(crop.entity)) is not None
    }
    priced: list[tuple[str, int]] = []
    for each in answer["greenmarket"]["crops"]:
        crop = crops_by_id.get(each["item_id"])
        if crop is None or crop.base is None:
            raise Invalid(f"Crop {each['item_id']} is not one the Greenmarket buys.")
        if each["multiplier"] is not None:
            priced.append((crop.key, crop_price(crop.base, each["multiplier"])))

    items = answer["glenn"]["items"]
    known = _known_items(session, {item["item_id"] for item in items})
    pool = market.shop_pool(session)
    stock: dict[str, int | None] = {}
    for item in items:
        keys = known.get(item["item_id"])
        if not keys:
            raise Invalid(f"Item {item['item_id']} is not known.")
        listed = [key for key in keys if key in pool]
        if not listed or listed[0] in stock:
            continue
        stock[listed[0]] = item["price"] or None

    star = StarCode(job.code, job.server)
    mine = market.find_listing(session, _owner_of(job))
    name = mine.name if mine is not None and mine.star_code == star.code else ""
    checked = market.CheckedListing(
        star_code=star.code,
        server=star.site_server,
        name=name,
        crops=market._checked_crops(session, priced, read_from_game=True),
        shop=market._checked_shop(session, list(stock.items()), GLENN_MOST),
    )
    if not checked.crops and not checked.shop:
        raise Invalid("The planet has nothing to list.")
    return checked


def _finish(job: PlanetLookup, status: str, why: str | None, now: datetime) -> None:
    job.status, job.why, job.finished_at, job.handed_out_at = status, why, now, None


def answer(
    session: Session, job_id: int, body: Any, now: datetime | None = None
) -> PlanetLookup | None:
    now = now or _now()
    release_unanswered(session, now)
    job = session.scalar(select(PlanetLookup).where(PlanetLookup.id == job_id).with_for_update())
    if job is None or job.status != RUNNING:
        return None
    try:
        checked_body = _checked_answer(job, body)
    except BadAnswer:
        _finish(job, FAILED, SHAPE, now)
        session.flush()
        raise
    status = checked_body["status"]
    if status == FAILED:
        _finish(job, FAILED, checked_body["why"], now)
    elif status == "retry":
        note = checked_body.get("why")
        logger.warning("planet lookup %s sent back: %s", job.id, (note or "")[:RETRY_NOTE_MAX])
        job.status, job.queued_at, job.handed_out_at = QUEUED, now, None
        if checked_body.get("pause_s"):
            _pause(session, float(checked_body["pause_s"]), now)
    else:
        try:
            checked = _listing_from_answer(session, job, checked_body)
        except Invalid as problem:
            logger.warning("planet lookup %s could not be listed: %s", job.id, problem.message)
            _finish(job, FAILED, SHAPE, now)
        else:
            listing = market.store_listing(session, _owner_of(job), checked)
            job.listing_id = listing.id
            _finish(job, OK, None, now)
    session.flush()
    return job
