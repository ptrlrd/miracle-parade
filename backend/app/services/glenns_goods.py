import json
import logging
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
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
TIMEOUT_SECONDS = 8.0
DEADLINE_SECONDS = 10.0
BODY_MAX_BYTES = 512_000
CALLS_AT_ONCE = 8
SLOT_WAIT_SECONDS = 1.0
CROPS_MAX = 60
POSTS_MAX = 100
NAME_MAX = 80
WHOLE_MAX = 2**53
AFTER_NO_JOB = timedelta(minutes=1)
AFTER_FAILED_JOB = timedelta(minutes=10)
LONGEST_WAIT = timedelta(days=1)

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


class Refused(Exception):
    def __init__(self, reason: str, wait: timedelta = AFTER_NO_JOB) -> None:
        super().__init__(reason)
        self.reason = reason
        self.wait = wait


class Unanswered(Refused):
    def __init__(self) -> None:
        super().__init__("down")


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


@contextmanager
def _slot() -> Iterator[None]:
    if not _slots.acquire(timeout=SLOT_WAIT_SECONDS):
        raise NoSlot
    try:
        yield
    finally:
        _slots.release()


def _send(method: str, path: str, **request: Any) -> tuple[httpx.Response, dict[str, Any]]:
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
                timeout=TIMEOUT_SECONDS,
                follow_redirects=False,
                headers=headers,
            ) as client,
            client.stream(method, path, **request) as response,
        ):
            for chunk in response.iter_bytes():
                body.extend(chunk)
                if len(body) > BODY_MAX_BYTES or time.monotonic() > deadline:
                    logger.warning("the partner's answer was too large or too slow")
                    raise Unanswered
    except httpx.HTTPError as failure:
        logger.warning("the partner could not be reached: %s", failure.__class__.__name__)
        raise Unanswered from failure
    if response.status_code in (401, 403):
        logger.error("the partner refused the key: GG_API_KEY needs to be replaced")
        raise Refused("down")
    try:
        answer = json.loads(bytes(body))
    except (ValueError, RecursionError):
        answer = None
    if response.status_code >= 500 or not isinstance(answer, dict):
        logger.warning("the partner answered %s", response.status_code)
        raise Unanswered
    return response, answer


def _read(path: str, **request: Any) -> tuple[httpx.Response, dict[str, Any]]:
    try:
        return _send("GET", path, **request)
    except Unanswered:
        return _send("GET", path, **request)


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
        raise Refused(reason, AFTER_NO_JOB if number is None else AFTER_FAILED_JOB)
    if status == "ok":
        return Job(number, "done", planet=_planet(answer.get("planet")))
    if status not in ("queued", "working") or number is None:
        raise Unanswered
    return Job(
        number,
        "working" if status == "working" else "waiting",
        position=_count(answer.get("position")) or None,
        wait_seconds=_count(answer.get("wait_s")),
        paused=answer.get("paused") is True,
    )


def submit(star_code: str, keep_listed: bool | None = None) -> Job:
    body: dict[str, Any] = {"code": star_code}
    if keep_listed is not None:
        body["autolist"] = keep_listed
    with _slot():
        response, answer = _send("POST", "/api/market/planets/job", json=body)
    if response.status_code != 200:
        raise _refusal(response, answer)
    return _job(answer)


def poll(job_id: int) -> Job:
    with _slot():
        response, answer = _read(f"/api/market/planets/job/{job_id}")
    if response.status_code == 404:
        raise UnknownJob
    if response.status_code != 200:
        raise Unanswered
    return _job(answer)


def posts(server: str, uid: str) -> Posts:
    with _slot():
        response, answer = _read(
            "/api/market/posts", params={"server": SERVER_NAMES[server], "uid": uid}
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
