import logging
import threading
import time
from concurrent.futures import Future
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import PartnerMarket, PartnerSellers
from app.seller_budget import SellerBudget
from app.services import glenns_goods
from app.services.friends import STAR_CODE, star_code_server

logger = logging.getLogger("miracleparade.market_feed")

ASK_EVERY = timedelta(minutes=5)
SELLERS_KEPT_FOR = timedelta(minutes=30)
LEAVE_ALONE_FOR = timedelta(seconds=30)
LEAVE_ITEM_ALONE_FOR = timedelta(minutes=2)
JOIN_SECONDS = glenns_goods.SELLER_SLOT_WAIT_SECONDS + glenns_goods.DEADLINE_SECONDS + 1
START_SERVERS_FOR_SECONDS = 5.0
PLANETS_MAX = 20_000
LAST_END_COUNTS_FOR = timedelta(days=1)
PAUSES_EVERY_LOOKUP = ("busy", "daily", "unavailable")


@dataclass(frozen=True, slots=True)
class Reading:
    star_code: str
    price: int
    stock_count: int | None
    until: datetime
    stock_until: datetime | None


@dataclass(frozen=True)
class PartnerPlanets:
    checked_at: datetime | None = None
    until: dict[str, datetime] = field(default_factory=dict)
    ends: frozenset[datetime] = frozenset()
    stock_ends: frozenset[datetime] = frozenset()
    buyers: dict[tuple[int, str], tuple[Reading, ...]] = field(default_factory=dict)


@dataclass(frozen=True)
class PartnerStock:
    checked_at: datetime | None = None
    until: datetime | None = None
    planets: int = 0
    items: tuple[glenns_goods.StockItem, ...] = ()

    def is_current(self, now: datetime) -> bool:
        return self.until is not None and self.until > now


@dataclass(frozen=True)
class Feed:
    version: tuple[Any, ...] = ()
    planets: PartnerPlanets = field(default_factory=PartnerPlanets)
    stock: PartnerStock = field(default_factory=PartnerStock)


@dataclass(frozen=True)
class SellerList:
    checked_at: datetime | None
    until: datetime | None
    sellers: tuple[glenns_goods.Seller, ...] = ()
    complete: bool = True


class NotAsked(Exception):
    pass


NO_FEED = Feed()

_feeds: dict[str, Feed] = {}
_asking: dict[tuple[str, int], Future] = {}
_asking_lock = threading.Lock()
_quiet_until = 0.0
_item_quiet_until: dict[tuple[str, int], float] = {}


def _seconds(moment: datetime | None) -> int | None:
    return int(moment.timestamp()) if moment is not None else None


def _moment(seconds: int | None) -> datetime | None:
    return datetime.fromtimestamp(seconds, UTC) if seconds is not None else None


def _packed(server: str, planets: tuple[glenns_goods.Planet, ...]) -> list[dict[str, Any]]:
    groups: dict[tuple[Any, ...], dict[str, Any]] = {}
    seen: set[str] = set()
    for planet in planets:
        code = planet.star_code
        belongs = STAR_CODE.fullmatch(code) and star_code_server(code) == server
        has_prices = planet.current and planet.open and planet.crops
        if not has_prices or not belongs or code in seen:
            continue
        if len(seen) >= PLANETS_MAX:
            logger.warning("the partner sent more planets for %s than we keep", server)
            break
        seen.add(code)
        until, stock_until = _seconds(planet.prices_until), _seconds(planet.stock_until)
        kinds = tuple((crop.number, crop.name) for crop in planet.crops)
        group = groups.setdefault(
            (until, stock_until, kinds),
            {
                "until": until,
                "stockUntil": stock_until,
                "crops": [list(kind) for kind in kinds],
                "rows": [],
            },
        )
        prices = [glenns_goods.scanned_price(crop.coin, crop.multiplier) for crop in planet.crops]
        group["rows"].append([code, planet.stock_count, *prices])
    return list(groups.values())


def _unpacked(groups: list[dict[str, Any]], checked_at: datetime | None) -> PartnerPlanets:
    until: dict[str, datetime] = {}
    buyers: dict[tuple[int, str], list[Reading]] = {}
    for group in groups:
        ends, stock_until = _moment(group["until"]), _moment(group["stockUntil"])
        if ends is None:
            continue
        crops = [(number, name) for number, name in group["crops"]]
        for code, count, *prices in group["rows"]:
            until[code] = ends
            for crop, price in zip(crops, prices, strict=True):
                if price is not None:
                    reading = Reading(code, price, count, ends, stock_until)
                    buyers.setdefault(crop, []).append(reading)
    return PartnerPlanets(
        checked_at,
        until,
        frozenset(end for group in groups if (end := _moment(group["until"])) is not None),
        frozenset(end for group in groups if (end := _moment(group["stockUntil"])) is not None),
        {
            crop: tuple(sorted(readings, key=lambda each: (-each.price, each.star_code)))
            for crop, readings in buyers.items()
        },
    )


def read(session: Session, server: str) -> Feed:
    stamps = session.execute(
        select(PartnerMarket.planets_checked_at, PartnerMarket.stock_checked_at).where(
            PartnerMarket.server == server
        )
    ).one_or_none()
    if stamps is None:
        return NO_FEED
    held = _feeds.get(server)
    if held is not None and held.version == tuple(stamps):
        return held
    row = session.get(PartnerMarket, server, populate_existing=True)
    if row is None:
        return NO_FEED
    feed = _feeds[server] = Feed(
        (row.planets_checked_at, row.stock_checked_at),
        _unpacked(row.planets, row.planets_checked_at),
        PartnerStock(
            row.stock_checked_at,
            row.stock_until,
            row.stock_planets,
            tuple(glenns_goods.StockItem(*item) for item in row.stock),
        ),
    )
    return feed


def _is_due(row: PartnerMarket, now: datetime) -> bool:
    if row.asked_at is None or row.asked_at <= now - ASK_EVERY:
        return True
    ends = [end for end in (row.planets_until, row.stock_until) if end is not None]
    return any(row.asked_at < end <= now for end in ends)


def _due(session: Session, now: datetime) -> list[str]:
    session.execute(
        insert(PartnerMarket)
        .values([{"server": server} for server in glenns_goods.SERVER_NAMES])
        .on_conflict_do_nothing()
    )
    rows = session.scalars(
        select(PartnerMarket).order_by(PartnerMarket.asked_at.nulls_first(), PartnerMarket.server)
    ).all()
    return [row.server for row in rows if _is_due(row, now)]


def _save(session: Session, server: str, **values: Any) -> None:
    session.execute(update(PartnerMarket).where(PartnerMarket.server == server).values(**values))
    session.commit()


def _is_still_good(session: Session, server: str, until: Any, held: Any) -> bool:
    ends, kept = session.execute(select(until, held).where(PartnerMarket.server == server)).one()
    return bool(kept) and ends is not None and ends > datetime.now(UTC)


def _last_end(session: Session, server: str) -> list[dict[str, Any]]:
    held = session.scalar(select(PartnerMarket.planets).where(PartnerMarket.server == server))
    now = datetime.now(UTC)
    over = [
        group["until"]
        for group in held or []
        if now - LAST_END_COUNTS_FOR < _moment(group["until"]) <= now
    ]
    return [{"until": max(over), "stockUntil": None, "crops": [], "rows": []}] if over else []


def _refresh_planets(session: Session, server: str) -> None:
    groups = _packed(server, glenns_goods.planets(server))
    if not groups and _is_still_good(
        session, server, PartnerMarket.planets_until, PartnerMarket.planets
    ):
        logger.warning("the partner sent no planets for %s: the last list stays", server)
        return
    ends = [end for group in groups if (end := _moment(group["until"])) is not None]
    _save(
        session,
        server,
        planets=[*groups, *_last_end(session, server)],
        planets_checked_at=datetime.now(UTC),
        planets_until=min(ends, default=None),
    )


def _refresh_stock(session: Session, server: str) -> None:
    stock = glenns_goods.stock(server)
    if not stock.items and _is_still_good(
        session, server, PartnerMarket.stock_until, PartnerMarket.stock
    ):
        logger.warning("the partner sent no stock for %s: the last list stays", server)
        return
    _save(
        session,
        server,
        stock=[[item.number, item.price, item.planets] for item in stock.items],
        stock_planets=stock.planets,
        stock_checked_at=datetime.now(UTC),
        stock_until=stock.until,
    )


def refresh(session: Session) -> bool:
    now, started = datetime.now(UTC), time.monotonic()
    session.execute(delete(PartnerSellers).where(PartnerSellers.until <= now))
    due = _due(session, now)
    session.commit()
    for server in due:
        if time.monotonic() - started > START_SERVERS_FOR_SECONDS:
            break
        _save(session, server, asked_at=now)
        try:
            _refresh_planets(session, server)
            _refresh_stock(session, server)
        except glenns_goods.NoSlot:
            return False
    return bool(due)


def _leave_alone(key: tuple[str, int], refused: glenns_goods.Refused) -> None:
    global _quiet_until
    now = time.monotonic()
    _item_quiet_until[key] = now + LEAVE_ITEM_ALONE_FOR.total_seconds()
    if isinstance(refused, glenns_goods.Unanswered):
        _quiet_until = now + LEAVE_ALONE_FOR.total_seconds()
    elif refused.reason in PAUSES_EVERY_LOOKUP:
        _quiet_until = now + refused.wait.total_seconds()


def _is_left_alone(key: tuple[str, int]) -> bool:
    return time.monotonic() < max(_quiet_until, _item_quiet_until.get(key, 0.0))


def _ask_partner(key: tuple[str, int], budget: SellerBudget) -> tuple[glenns_goods.Seller, ...]:
    try:
        return glenns_goods.sellers(*key)
    except glenns_goods.NoSlot:
        budget.refund_everyone()
        budget.refund_visitor()
        raise
    except glenns_goods.Refused as refused:
        budget.refund_everyone()
        _leave_alone(key, refused)
        raise


def _ask_for_sellers(key: tuple[str, int], budget: SellerBudget) -> tuple[glenns_goods.Seller, ...]:
    if not budget.charge_visitor():
        raise NotAsked
    with _asking_lock:
        under_way = _asking.get(key)
        if under_way is None:
            if not budget.charge_everyone():
                budget.refund_visitor()
                raise NotAsked
            answer = _asking[key] = Future()
    if under_way is not None:
        try:
            return under_way.result(timeout=JOIN_SECONDS)
        finally:
            budget.refund_visitor()
    try:
        answer.set_result(_ask_partner(key, budget))
    except BaseException as failure:
        answer.set_exception(failure)
    finally:
        with _asking_lock:
            del _asking[key]
    return answer.result()


def _seller_list(row: PartnerSellers | None, now: datetime, *, complete: bool) -> SellerList:
    if row is None or row.until <= now:
        return SellerList(None, None, complete=complete)
    sellers = tuple(glenns_goods.Seller(code, price) for code, price in row.sellers)
    return SellerList(row.checked_at, row.until, sellers, complete)


def sellers(
    session: Session, server: str, number: int, stock: PartnerStock, budget: SellerBudget
) -> SellerList:
    now = datetime.now(UTC)
    if not stock.is_current(now) or all(item.number != number for item in stock.items):
        return SellerList(None, None)
    row = session.get(PartnerSellers, (server, number), populate_existing=True)
    if row is not None and row.until > now and row.checked_at > now - SELLERS_KEPT_FOR:
        return _seller_list(row, now, complete=True)
    held = _seller_list(row, now, complete=row is not None and row.until > now)
    session.commit()
    if not glenns_goods.enabled() or _is_left_alone((server, number)):
        return held
    try:
        found = _ask_for_sellers((server, number), budget)
    except (NotAsked, glenns_goods.NoSlot, glenns_goods.Refused, TimeoutError):
        return held
    fits = [
        [seller.star_code, seller.price]
        for seller in found
        if STAR_CODE.fullmatch(seller.star_code) and star_code_server(seller.star_code) == server
    ]
    values = {"sellers": fits, "checked_at": datetime.now(UTC), "until": stock.until}
    session.execute(
        insert(PartnerSellers)
        .values(server=server, item_number=number, **values)
        .on_conflict_do_update(index_elements=["server", "item_number"], set_=values)
    )
    session.commit()
    row = session.get(PartnerSellers, (server, number), populate_existing=True)
    return _seller_list(row, now, complete=True)
