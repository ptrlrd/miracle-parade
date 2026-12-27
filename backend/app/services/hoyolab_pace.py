import asyncio
import random
from contextlib import suppress
from datetime import UTC, datetime, timedelta

from app.services.hoyolab_client import REQUEST_TIMEOUT_SECONDS
from app.services.hoyolab_schedule import REQUEST_GAP_SECONDS


class Clock:
    def __init__(self) -> None:
        self._stop = asyncio.Event()

    @property
    def stopping(self) -> bool:
        return self._stop.is_set()

    def stop(self) -> None:
        self._stop.set()

    def now(self) -> datetime:
        return datetime.now(UTC)

    async def sleep(self, seconds: float) -> None:
        with suppress(TimeoutError):
            await asyncio.wait_for(self._stop.wait(), seconds)


class Pace:
    def __init__(self, clock: Clock, rng: random.Random) -> None:
        self._clock = clock
        self._rng = rng
        self._last = clock.now()

    async def wait(self) -> None:
        gap = self._rng.uniform(*REQUEST_GAP_SECONDS)
        quiet_after = timedelta(seconds=REQUEST_TIMEOUT_SECONDS + gap)
        if self._clock.now() - self._last < quiet_after:
            await self._clock.sleep(gap)

    def mark(self) -> None:
        self._last = self._clock.now()
