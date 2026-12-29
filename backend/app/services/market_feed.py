import logging
import threading
import time
from collections import Counter
from collections.abc import Iterable, Iterator
from concurrent.futures import Future
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any, NamedTuple

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import PartnerMarket, PartnerSellers
from app.seller_budget import SellerBudget
from app.services import glenns_goods
from app.services.friends import STAR_CODE, star_code_server
from app.services.market_clock import (
    PRICE_CHANGE_LOCAL_HOURS,
    RESET_LOCAL_HOURS,
    last_reset,
    next_turn,
)

logger = logging.getLogger("miracleparade.market_feed")

ASK_EVERY = timedelta(minutes=5)
SELLERS_KEPT_FOR = timedelta(minutes=30)
LEAVE_ALONE_FOR = timedelta(seconds=30)
LEAVE_ITEM_ALONE_FOR = timedelta(minutes=2)
JOIN_SECONDS = glenns_goods.SELLER_SLOT_WAIT_SECONDS + glenns_goods.DEADLINE_SECONDS + 1
LOOKUPS_HELD_AT_ONCE = 15
LOOKUPS_HELD_PER_VISITOR = 6
START_SERVERS_FOR_SECONDS = 5.0
PLANETS_MAX = 20_000
PAUSES_EVERY_LOOKUP = ("busy", "daily", "unavailable")


@dataclass(frozen=True, slots=True)
class Reading:
    star_code: str
    price: int
    stock_count: int | None
    prices_read_after: datetime
    stock_read_after: datetime


class PlanetRow(NamedTuple):
    read_after: int
    stock_read_after: int
    crops: tuple[tuple[int, str], ...]
    stock_count: int | None
    prices: tuple[int, ...]


@dataclass(frozen=True)
class PartnerPlanets:
    checked_at: datetime | None = None
    until: datetime | None = None
    read_after: dict[str, datetime] = field(default_factory=dict)
    buyers: dict[tuple[int, str], tuple[Reading, ...]] = field(default_factory=dict)

    def is_current(self, now: datetime) -> bool:
        return self.until is not None and self.until > now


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
_held_lookups: Counter[str] = Counter()
_held_lookups_lock = threading.Lock()
_quiet_until = 0.0
_item_quiet_until: dict[tuple[str, int], float] = {}


def _seconds(moment: datetime) -> int:
    return int(moment.timestamp())


def _moment(seconds: int) -> datetime:
    return datetime.fromtimestamp(seconds, UTC)


def _rows(server: str, planets: tuple[glenns_goods.Planet, ...]) -> dict[str, PlanetRow]:
    rows: dict[str, PlanetRow] = {}
    for planet in planets:
        code = planet.star_code
        belongs = STAR_CODE.fullmatch(code) and star_code_server(code) == server
        if _has_prices(planet) and belongs and code not in rows:
            rows[code] = PlanetRow(
                _seconds(planet.prices_read_after),
                _seconds(planet.stock_read_after),
                tuple((crop.number, crop.name) for crop in planet.crops),
                planet.stock_count,
                tuple(crop.coin for crop in planet.crops),
            )
    return rows


def _has_prices(planet: glenns_goods.Planet) -> bool:
    return planet.current and planet.open and bool(planet.crops)


def _closed(planets: tuple[glenns_goods.Planet, ...]) -> set[str]:
    return {each.star_code for each in planets if each.current and not _has_prices(each)}


def _readable(groups: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [group for group in groups if "readAfter" in group]


def _held_rows(groups: list[dict[str, Any]]) -> dict[str, PlanetRow]:
    return {
        code: PlanetRow(
            group["readAfter"],
            group["stockReadAfter"],
            tuple((number, name) for number, name in group["crops"]),
            count,
            tuple(prices),
        )
        for group in _readable(groups)
        for code, count, *prices in group["rows"]
    }


def _newest_rows(
    held: dict[str, PlanetRow], found: dict[str, PlanetRow]
) -> list[tuple[str, PlanetRow]]:
    merged = {**held, **found}
    for code in held.keys() & found.keys():
        merged[code] = max(found[code], held[code], key=lambda row: row.read_after)
    return sorted(merged.items(), key=lambda each: -each[1].read_after)


def _grouped(rows: list[tuple[str, PlanetRow]]) -> list[dict[str, Any]]:
    groups: dict[tuple[Any, ...], dict[str, Any]] = {}
    for code, row in rows:
        group = groups.setdefault(
            (row.read_after, row.stock_read_after, row.crops),
            {
                "readAfter": row.read_after,
                "stockReadAfter": row.stock_read_after,
                "crops": [list(crop) for crop in row.crops],
                "rows": [],
            },
        )
        group["rows"].append([code, row.stock_count, *row.prices])
    return list(groups.values())


def _unpacked(
    groups: list[dict[str, Any]], checked_at: datetime | None, until: datetime | None
) -> PartnerPlanets:
    read_after: dict[str, datetime] = {}
    buyers: dict[tuple[int, str], list[Reading]] = {}
    for group in _readable(groups):
        prices_read, stock_read = _moment(group["readAfter"]), _moment(group["stockReadAfter"])
        crops = [(number, name) for number, name in group["crops"]]
        for code, count, *prices in group["rows"]:
            read_after[code] = prices_read
            for crop, price in zip(crops, prices, strict=True):
                reading = Reading(code, price, count, prices_read, stock_read)
                buyers.setdefault(crop, []).append(reading)
    return PartnerPlanets(
        checked_at,
        until,
        read_after,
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
        _unpacked(row.planets, row.planets_checked_at, row.planets_until),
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


def _still_good(session: Session, server: str, until: Any, held: Any, asked: datetime) -> list[Any]:
    ends, kept = session.execute(select(until, held).where(PartnerMarket.server == server)).one()
    session.commit()
    return kept if ends is not None and ends > asked else []


def _refresh_planets(session: Session, server: str) -> None:
    asked = datetime.now(UTC)
    planets = glenns_goods.planets(server)
    found, closed = _rows(server, planets), _closed(planets)
    groups = _still_good(session, server, PartnerMarket.planets_until, PartnerMarket.planets, asked)
    if groups and not found:
        logger.warning("the partner sent no planets for %s: the last list stays", server)
        return
    held = {code: row for code, row in _held_rows(groups).items() if code not in closed}
    rows = _newest_rows(held, found)
    if len(rows) > PLANETS_MAX:
        logger.warning("the partner has more planets for %s than we keep", server)
    _save(
        session,
        server,
        planets=_grouped(rows[:PLANETS_MAX]),
        planets_checked_at=datetime.now(UTC),
        planets_until=next_turn(server, PRICE_CHANGE_LOCAL_HOURS, asked),
    )


def _by_number(items: Iterable[glenns_goods.StockItem]) -> dict[int, glenns_goods.StockItem]:
    found: dict[int, glenns_goods.StockItem] = {}
    for item in items:
        same = found.get(item.number)
        found[item.number] = (
            glenns_goods.StockItem(
                item.number, min(item.price, same.price), item.planets + same.planets
            )
            if same
            else item
        )
    return found


def _merged_stock(
    held: Iterable[glenns_goods.StockItem], found: Iterable[glenns_goods.StockItem]
) -> list[glenns_goods.StockItem]:
    merged = _by_number(held)
    for number, item in _by_number(found).items():
        before = merged.get(number, item)
        merged[number] = glenns_goods.StockItem(
            number, min(item.price, before.price), max(item.planets, before.planets)
        )
    return list(merged.values())[:PLANETS_MAX]


def _refresh_stock(session: Session, server: str) -> None:
    asked = datetime.now(UTC)
    stock = glenns_goods.stock(server)
    is_old = stock.until is not None and stock.until <= last_reset(server, asked)
    items = () if is_old else stock.items
    stored = _still_good(session, server, PartnerMarket.stock_until, PartnerMarket.stock, asked)
    if stored and not items:
        logger.warning("the partner sent no stock for %s: the last list stays", server)
        return
    held = [glenns_goods.StockItem(*item) for item in stored]
    held_planets = session.scalar(
        select(PartnerMarket.stock_planets).where(PartnerMarket.server == server)
    )
    planets = max(stock.planets, held_planets or 0) if held else stock.planets
    _save(
        session,
        server,
        stock=[[item.number, item.price, item.planets] for item in _merged_stock(held, items)],
        stock_planets=planets if items else 0,
        stock_checked_at=datetime.now(UTC),
        stock_until=next_turn(server, RESET_LOCAL_HOURS, asked),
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
    for over in [each for each, until in _item_quiet_until.copy().items() if until <= now]:
        _item_quiet_until.pop(over, None)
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


@contextmanager
def _place_in_line(visitor: str) -> Iterator[None]:
    with _held_lookups_lock:
        if (
            _held_lookups.total() >= LOOKUPS_HELD_AT_ONCE
            or _held_lookups[visitor] >= LOOKUPS_HELD_PER_VISITOR
        ):
            raise NotAsked
        _held_lookups[visitor] += 1
    try:
        yield
    finally:
        with _held_lookups_lock:
            _held_lookups[visitor] -= 1
            if not _held_lookups[visitor]:
                del _held_lookups[visitor]


def _ask_for_sellers(key: tuple[str, int], budget: SellerBudget) -> tuple[glenns_goods.Seller, ...]:
    with _place_in_line(budget.visitor):
        return _ask_or_join(key, budget)


def _ask_or_join(key: tuple[str, int], budget: SellerBudget) -> tuple[glenns_goods.Seller, ...]:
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
    prices = {seller.star_code: seller.price for seller in held.sellers}
    prices |= {
        seller.star_code: seller.price
        for seller in found
        if STAR_CODE.fullmatch(seller.star_code) and star_code_server(seller.star_code) == server
    }
    cheapest = sorted(prices.items(), key=lambda each: each[1])[: glenns_goods.SELLERS_MAX]
    values = {
        "sellers": [list(seller) for seller in cheapest],
        "checked_at": datetime.now(UTC),
        "until": stock.until,
    }
    session.execute(
        insert(PartnerSellers)
        .values(server=server, item_number=number, **values)
        .on_conflict_do_update(index_elements=["server", "item_number"], set_=values)
    )
    session.commit()
    row = session.get(PartnerSellers, (server, number), populate_existing=True)
    return _seller_list(row, now, complete=True)
