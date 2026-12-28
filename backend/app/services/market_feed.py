import logging
import threading
import time
from collections.abc import Callable
from concurrent.futures import Future
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import PartnerMarket, PartnerSellers
from app.services import glenns_goods
from app.services.friends import STAR_CODE, star_code_server

logger = logging.getLogger("miracleparade.market_feed")

ASK_EVERY = timedelta(minutes=5)
SELLERS_KEPT_FOR = timedelta(minutes=10)
LEAVE_ALONE_FOR = timedelta(seconds=30)
JOIN_SECONDS = glenns_goods.DEADLINE_SECONDS + 1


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


NO_FEED = Feed()

_feeds: dict[str, Feed] = {}
_asking: dict[tuple[str, int], Future] = {}
_asking_lock = threading.Lock()
_quiet_until = 0.0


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
        planets=groups,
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
    now = datetime.now(UTC)
    session.execute(delete(PartnerSellers).where(PartnerSellers.until <= now))
    due = _due(session, now)
    session.commit()
    for server in due:
        _save(session, server, asked_at=now)
        try:
            _refresh_planets(session, server)
            _refresh_stock(session, server)
        except glenns_goods.NoSlot:
            return False
    return bool(due)


def _ask_for_sellers(server: str, number: int) -> tuple[glenns_goods.Seller, ...]:
    key = (server, number)
    with _asking_lock:
        answer = _asking.get(key)
        first = answer is None
        if answer is None:
            answer = _asking[key] = Future()
    if first:
        try:
            answer.set_result(glenns_goods.sellers(server, number))
        except BaseException as failure:
            answer.set_exception(failure)
        finally:
            with _asking_lock:
                del _asking[key]
    return answer.result(timeout=JOIN_SECONDS)


def _seller_list(row: PartnerSellers | None, now: datetime, *, complete: bool) -> SellerList:
    if row is None or row.until <= now:
        return SellerList(None, None, complete=complete)
    sellers = tuple(glenns_goods.Seller(code, price) for code, price in row.sellers)
    return SellerList(row.checked_at, row.until, sellers, complete)


def sellers(
    session: Session, server: str, number: int, stock: PartnerStock, may_ask: Callable[[], bool]
) -> SellerList:
    global _quiet_until
    now = datetime.now(UTC)
    if not stock.is_current(now) or all(item.number != number for item in stock.items):
        return SellerList(None, None)
    row = session.get(PartnerSellers, (server, number), populate_existing=True)
    if row is not None and row.until > now and row.checked_at > now - SELLERS_KEPT_FOR:
        return _seller_list(row, now, complete=True)
    held = _seller_list(row, now, complete=row is not None and row.until > now)
    session.commit()
    if not glenns_goods.enabled() or time.monotonic() < _quiet_until or not may_ask():
        return held
    try:
        found = _ask_for_sellers(server, number)
    except (glenns_goods.NoSlot, TimeoutError):
        return held
    except glenns_goods.Refused as refused:
        unanswered = isinstance(refused, glenns_goods.Unanswered)
        wait = LEAVE_ALONE_FOR if unanswered else refused.wait
        _quiet_until = time.monotonic() + wait.total_seconds()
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
