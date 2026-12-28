import json
import logging
import threading
import time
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
CROPS_MAX = 60
POSTS_MAX = 100
NAME_MAX = 80
WHOLE_MAX = 2**53
AFTER_NO_JOB = timedelta(minutes=1)
AFTER_FAILED_JOB = timedelta(minutes=10)
AFTER_KEY_REFUSED = timedelta(minutes=10)
LONGEST_WAIT = timedelta(days=1)
NORMAL_PERCENT = 100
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
_calls = ThreadPoolExecutor(max_workers=CALLS_AT_ONCE, thread_name_prefix="partner")

Answer = tuple[httpx.Response, dict[str, Any]]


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
    multiplier: int | None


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


def _multiplier(change: Any) -> int | None:
    if isinstance(change, bool) or not isinstance(change, int) or abs(change) >= WHOLE_MAX:
        return None
    return NORMAL_PERCENT + change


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


def _exchange(method: str, path: str, **request: Any) -> Answer:
    settings = get_settings()
    key = settings.gg_api_key.get_secret_value().strip()
    headers = {"authorization": f"Bearer {key}", "accept": "application/json"}
    deadline = time.monotonic() + DEADLINE_SECONDS
    body = bytearray()
    try:
        with (
            httpx.Client(
                base_url=settings.glenns_goods_url,
                transport=transport,
                timeout=httpx.Timeout(DEADLINE_SECONDS, connect=CONNECT_SECONDS),
                follow_redirects=False,
                headers=headers,
            ) as client,
            client.stream(method, path, **request) as response,
        ):
            for chunk in response.iter_bytes():
                body.extend(chunk)
                if len(body) > BODY_MAX_BYTES:
                    logger.warning("the partner's answer was too large")
                    raise Unanswered
                if time.monotonic() > deadline:
                    raise Unanswered(slow=True)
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
        answer = json.loads(bytes(body))
    except (ValueError, RecursionError):
        answer = None
    if response.status_code >= 500 or not isinstance(answer, dict):
        logger.warning("the partner answered %s", response.status_code)
        raise Unanswered
    return response, answer


def _exchange_and_free_the_slot(method: str, path: str, request: dict[str, Any]) -> Answer:
    try:
        return _exchange(method, path, **request)
    finally:
        _slots.release()


def _send(method: str, path: str, **request: Any) -> Answer:
    if not _slots.acquire(blocking=False):
        raise NoSlot
    try:
        call = _calls.submit(_exchange_and_free_the_slot, method, path, request)
    except RuntimeError:
        _slots.release()
        raise NoSlot from None
    try:
        return call.result(timeout=DEADLINE_SECONDS)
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
        if number is not None and coin is not None:
            crops.append(
                ScannedCrop(number, _text(crop.get("name")), coin, _multiplier(crop.get("pct")))
            )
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
