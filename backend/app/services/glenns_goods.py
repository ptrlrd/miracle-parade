import json
import logging
import threading
import time
import zlib
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger("miracleparade.glenns_goods")
logging.getLogger("httpx").setLevel(logging.WARNING)

NAME = "Glenn's Goods"
SITE = "https://glennsgoods.com"
SERVER_NAMES = {"america": "us", "europe": "eu", "asia": "asia", "tw": "cht"}
CONNECT_SECONDS = 3.0
DEADLINE_SECONDS = 6.0
BODY_MAX_BYTES = 512_000
CALLS_AT_ONCE = 8
LIST_DEADLINE_SECONDS = 20.0
LIST_MAX_BYTES = 12_000_000
SELLER_LOOKUPS_AT_ONCE = 3
SELLER_SLOT_WAIT_SECONDS = 8.0
SELLERS_MAX = 200
CROPS_MAX = 60
POSTS_MAX = 100
NAME_MAX = 80
WHOLE_MAX = 2**53
AFTER_NO_JOB = timedelta(minutes=1)
AFTER_FAILED_JOB = timedelta(minutes=10)
AFTER_KEY_REFUSED = timedelta(minutes=10)
LONGEST_WAIT = timedelta(days=1)
PRICE_MAX = 9_999_999
FURTHEST_END = timedelta(hours=48)
PRICES_STAND_FOR = timedelta(hours=6)
STOCK_STANDS_FOR = timedelta(days=1)
NEVER_SENT = (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout)
UNDER_WAY = {"queued": "waiting", "running": "working", "working": "working"}

REASONS = {
    "door": "closed",
    "not_found": "gone",
    "revoked": "gone",
    "shape": "shape",
    "server": "shape",
    "later": "busy",
    "cooldown": "busy",
    "day": "daily",
    "many": "full",
}

transport: httpx.BaseTransport | None = None
_slots = threading.BoundedSemaphore(CALLS_AT_ONCE)
_seller_lookups = threading.BoundedSemaphore(SELLER_LOOKUPS_AT_ONCE)
_calls = ThreadPoolExecutor(max_workers=CALLS_AT_ONCE, thread_name_prefix="partner")

Answer = tuple[httpx.Response, Any]


@dataclass(frozen=True)
class Reach:
    seconds: float
    max_bytes: int
    answers_with: type = dict


WHOLE_SERVER = Reach(LIST_DEADLINE_SECONDS, LIST_MAX_BYTES)
SELLER_LIST = Reach(DEADLINE_SECONDS, BODY_MAX_BYTES, list)


class Refused(Exception):
    def __init__(
        self, reason: str, wait: timedelta = AFTER_NO_JOB, *, accepted: bool = False
    ) -> None:
        super().__init__(reason)
        self.reason = reason
        self.wait = wait
        self.accepted = accepted


class Unanswered(Refused):
    def __init__(self, *, slow: bool = False, sent: bool = True) -> None:
        super().__init__("down")
        self.slow = slow
        self.sent = sent


class KeyRefused(Refused):
    def __init__(self, wait: timedelta = AFTER_KEY_REFUSED) -> None:
        super().__init__("unavailable", wait)


class NoSlot(Exception):
    pass


class UnknownJob(Exception):
    pass


@dataclass(frozen=True)
class ScannedCrop:
    number: int
    name: str
    coin: int


@dataclass(frozen=True)
class Planet:
    star_code: str
    server: str
    current: bool
    open: bool
    crops: tuple[ScannedCrop, ...]
    stock_count: int | None
    prices_until: datetime
    stock_until: datetime | None

    @property
    def prices_read_after(self) -> datetime:
        return self.prices_until - PRICES_STAND_FOR

    @property
    def stock_read_after(self) -> datetime:
        if self.stock_until is None:
            return self.prices_read_after
        return max(self.prices_read_after, self.stock_until - STOCK_STANDS_FOR)


@dataclass(frozen=True)
class StockItem:
    number: int
    price: int
    planets: int


@dataclass(frozen=True)
class Stock:
    planets: int
    until: datetime | None
    items: tuple[StockItem, ...]


@dataclass(frozen=True)
class Seller:
    star_code: str
    price: int


@dataclass(frozen=True)
class Job:
    id: int | None
    state: str
    position: int | None = None
    wait_seconds: int | None = None
    paused: bool = False
    planet: Planet | None = None


@dataclass(frozen=True)
class Post:
    number: int
    name: str
    price: int | None
    star_code: str


@dataclass(frozen=True)
class Posts:
    read_at: datetime | None
    posts: tuple[Post, ...] = field(default_factory=tuple)


def enabled() -> bool:
    return bool(get_settings().gg_api_key.get_secret_value().strip())


def _fields(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _items(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _whole(value: Any) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value < WHOLE_MAX:
        return None
    return value


def _price(value: Any) -> int | None:
    price = _whole(value)
    return price if price is not None and 0 < price <= PRICE_MAX else None


def _is_near(end: datetime | None) -> bool:
    return end is None or end <= datetime.now(UTC) + FURTHEST_END


def _is_whole_change(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _count(value: Any) -> int | None:
    number = _whole(value)
    return min(number, 1_000_000) if number is not None else None


def _text(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    return "".join(ch for ch in value[: NAME_MAX * 4] if ch.isprintable()).strip()[:NAME_MAX]


def _moment(value: Any) -> datetime | None:
    seconds = _whole(value)
    try:
        return datetime.fromtimestamp(seconds, UTC) if seconds else None
    except (OverflowError, OSError, ValueError):
        return None


def _retry_after(response: httpx.Response) -> timedelta | None:
    raw = response.headers.get("retry-after", "").strip()
    if not raw:
        return None
    if raw.isascii() and raw.isdigit():
        wait = timedelta(seconds=min(int(raw[:9]), LONGEST_WAIT.total_seconds()))
    else:
        try:
            wait = parsedate_to_datetime(raw) - datetime.now(UTC)
        except (TypeError, ValueError):
            return None
    return min(max(wait, timedelta(seconds=1)), LONGEST_WAIT)


def _unpacker(response: httpx.Response) -> Any:
    packing = response.headers.get("content-encoding", "identity").strip().lower()
    if packing == "gzip":
        return zlib.decompressobj(zlib.MAX_WBITS | 16)
    if packing not in ("", "identity"):
        logger.warning("the partner packed its answer in a way we did not ask for")
        raise Unanswered
    return None


def _body(response: httpx.Response, reach: Reach, deadline: float) -> bytes:
    unpacker = _unpacker(response)
    body = bytearray()
    for received in response.stream:
        room = reach.max_bytes + 1 - len(body)
        try:
            body.extend(unpacker.decompress(received, room) if unpacker else received)
        except zlib.error:
            logger.warning("the partner's answer could not be unpacked")
            raise Unanswered from None
        if len(body) > reach.max_bytes:
            logger.warning("the partner's answer was too large")
            raise Unanswered
        if time.monotonic() > deadline:
            raise Unanswered(slow=True)
    if unpacker and not unpacker.eof:
        logger.warning("the partner's answer stopped before its end")
        raise Unanswered
    return bytes(body)


def _exchange(method: str, path: str, reach: Reach, **request: Any) -> Answer:
    settings = get_settings()
    key = settings.gg_api_key.get_secret_value().strip()
    headers = {
        "authorization": f"Bearer {key}",
        "accept": "application/json",
        "accept-encoding": "gzip",
    }
    deadline = time.monotonic() + reach.seconds
    try:
        with (
            httpx.Client(
                base_url=settings.glenns_goods_url,
                transport=transport,
                timeout=httpx.Timeout(reach.seconds, connect=CONNECT_SECONDS),
                follow_redirects=False,
                headers=headers,
            ) as client,
            client.stream(method, path, **request) as response,
        ):
            body = _body(response, reach, deadline)
    except httpx.HTTPError as failure:
        logger.warning("the partner could not be reached: %s", failure.__class__.__name__)
        raise Unanswered(
            slow=isinstance(failure, httpx.ReadTimeout),
            sent=not isinstance(failure, NEVER_SENT),
        ) from failure
    if response.status_code in (401, 403):
        logger.warning("the partner refused a call: check GG_API_KEY if this repeats")
        raise KeyRefused
    try:
        answer = json.loads(body)
    except (ValueError, RecursionError):
        answer = None
    expected = reach.answers_with if response.status_code == 200 else dict
    if response.status_code >= 500 or not isinstance(answer, expected):
        logger.warning("the partner answered %s", response.status_code)
        raise Unanswered
    return response, answer


def _exchange_and_free_the_slot(
    method: str, path: str, reach: Reach, request: dict[str, Any]
) -> Answer:
    try:
        return _exchange(method, path, reach, **request)
    finally:
        _slots.release()


def _send(method: str, path: str, reach: Reach | None = None, **request: Any) -> Answer:
    reach = reach or Reach(DEADLINE_SECONDS, BODY_MAX_BYTES)
    if not _slots.acquire(blocking=False):
        raise NoSlot
    try:
        call = _calls.submit(_exchange_and_free_the_slot, method, path, reach, request)
    except RuntimeError:
        _slots.release()
        raise NoSlot from None
    try:
        return call.result(timeout=reach.seconds)
    except TimeoutError:
        logger.warning("the partner took too long to answer")
        raise Unanswered(slow=True) from None


def _refusal(response: httpx.Response, answer: dict[str, Any]) -> Refused:
    why = _fields(answer.get("detail")).get("why")
    reason = REASONS.get(why, "down") if isinstance(why, str) else "down"
    if response.status_code == 429:
        reason = "daily" if reason == "daily" else "busy"
    elif response.status_code == 422:
        reason = "shape"
    return Refused(reason, _retry_after(response) or AFTER_NO_JOB)


def _planet(raw: Any) -> Planet:
    found = _fields(raw)
    market = _fields(found.get("greenmarket"))
    resets = _fields(found.get("resets"))
    prices_until = _moment(resets.get("prices"))
    star_code, server = found.get("code"), found.get("server")
    if prices_until is None or not isinstance(star_code, str) or not isinstance(server, str):
        raise Unanswered
    crops = []
    for entry in _items(market.get("crops"))[:CROPS_MAX]:
        crop = _fields(entry)
        number, coin = _whole(crop.get("item_id")), _whole(crop.get("coin"))
        if number is not None and coin is not None and _is_whole_change(crop.get("pct")):
            crops.append(ScannedCrop(number, _text(crop.get("name")), coin))
    return Planet(
        star_code=star_code.strip().upper(),
        server=server,
        current=found.get("current") is True,
        open=market.get("open") is True,
        crops=tuple(crops),
        stock_count=_count(_fields(found.get("glenn")).get("count")),
        prices_until=prices_until,
        stock_until=_moment(resets.get("glenn")),
    )


def _job(answer: dict[str, Any]) -> Job:
    number, status = _whole(answer.get("id")), answer.get("status")
    if status == "failed":
        why = answer.get("why")
        reason = REASONS.get(why, "down") if isinstance(why, str) else "down"
        if number is None:
            raise Refused(reason)
        raise Refused(reason, AFTER_FAILED_JOB, accepted=True)
    if status == "ok":
        return Job(number, "done", planet=_planet(answer.get("planet")))
    state = UNDER_WAY.get(status) if isinstance(status, str) else None
    if state is None or number is None:
        raise Unanswered
    return Job(
        number,
        state,
        position=_count(answer.get("position")) or None,
        wait_seconds=_count(answer.get("wait_s")),
        paused=answer.get("paused") is True,
    )


def submit(star_code: str, keep_listed: bool | None = None) -> Job:
    body: dict[str, Any] = {"code": star_code}
    if keep_listed is not None:
        body["autolist"] = keep_listed
    response, answer = _send("POST", "/api/market/planets/job", json=body)
    if response.status_code != 200:
        raise _refusal(response, answer)
    return _job(answer)


def poll(job_id: int) -> Job:
    response, answer = _send("GET", f"/api/market/planets/job/{job_id}")
    if response.status_code == 404:
        raise UnknownJob
    if response.status_code == 429:
        raise Refused("busy", _retry_after(response) or AFTER_NO_JOB)
    if response.status_code != 200:
        raise Unanswered
    return _job(answer)


def posts(server: str, uid: str) -> Posts:
    response, answer = _send(
        "GET", "/api/market/posts", params={"server": SERVER_NAMES[server], "uid": uid}
    )
    if response.status_code != 200:
        raise _refusal(response, answer)
    found = []
    for entry in _items(answer.get("posts"))[:POSTS_MAX]:
        post = _fields(entry)
        number = _whole(post.get("item_id"))
        if number is None:
            continue
        code = post.get("code")
        found.append(
            Post(
                number,
                _text(post.get("name")),
                _whole(post.get("price")),
                code.strip().upper() if isinstance(code, str) else "",
            )
        )
    return Posts(_moment(answer.get("checked_at")), tuple(found))


def _server_list(path: str, server: str) -> dict[str, Any]:
    response, answer = _send("GET", path, WHOLE_SERVER, params={"server": SERVER_NAMES[server]})
    if response.status_code != 200:
        raise _refusal(response, answer)
    if answer.get("server") != SERVER_NAMES[server]:
        logger.warning("the partner answered for a different server")
        raise Unanswered
    return answer


def _readable_planet(raw: Any) -> Planet | None:
    try:
        planet = _planet(raw)
    except Unanswered:
        return None
    return planet if _is_near(planet.prices_until) and _is_near(planet.stock_until) else None


def planets(server: str) -> tuple[Planet, ...]:
    answer = _server_list("/api/market/planets", server)
    if answer.get("more") is True:
        logger.warning("the partner has more planets for %s than it sent", server)
    listed = _items(answer.get("planets"))
    found = [planet for raw in listed if (planet := _readable_planet(raw)) is not None]
    if listed and not found:
        raise Unanswered
    return tuple(found)


def stock(server: str) -> Stock:
    answer = _server_list("/api/market/glenn", server)
    until = _moment(answer.get("restocks_at"))
    listed, items = _items(answer.get("stock")), []
    for raw in listed:
        entry = _fields(raw)
        number, price = _whole(entry.get("item_id")), _price(entry.get("price"))
        planets_selling = _count(entry.get("planets"))
        if number is not None and price is not None and planets_selling:
            items.append(StockItem(number, price, planets_selling))
    if not _is_near(until) or (listed and (until is None or not items)):
        raise Unanswered
    return Stock(_count(answer.get("planets")) or 0, until, tuple(items))


def sellers(server: str, number: int) -> tuple[Seller, ...]:
    if not _seller_lookups.acquire(timeout=SELLER_SLOT_WAIT_SECONDS):
        raise NoSlot
    try:
        response, answer = _send(
            "GET",
            "/api/market/glenn/item",
            SELLER_LIST,
            params={"server": SERVER_NAMES[server], "item_id": number},
        )
    finally:
        _seller_lookups.release()
    if response.status_code != 200:
        raise _refusal(response, answer)
    found = []
    for raw in answer[:SELLERS_MAX]:
        entry = _fields(raw)
        code, price = entry.get("code"), _price(entry.get("price"))
        if isinstance(code, str) and price is not None:
            found.append(Seller(code.strip().upper(), price))
    return tuple(found)
