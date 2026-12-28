import json
import threading
from collections import OrderedDict
from collections.abc import Callable, Hashable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

MAX_BYTES = 40_000_000


@dataclass(frozen=True)
class Answer:
    version: Hashable
    until: datetime
    body: bytes


class BoardCache:
    def __init__(self) -> None:
        self._answers: OrderedDict[Hashable, Answer] = OrderedDict()
        self._bytes = 0
        self._lock = threading.Lock()
        self._building: dict[str, threading.Lock] = {}

    def _held(self, key: Hashable, version: Hashable, now: datetime) -> bytes | None:
        with self._lock:
            answer = self._answers.get(key)
            if answer is None or answer.version != version or answer.until <= now:
                return None
            self._answers.move_to_end(key)
            return answer.body

    def _keep(self, key: Hashable, answer: Answer) -> None:
        with self._lock:
            before = self._answers.pop(key, None)
            self._bytes += len(answer.body) - (len(before.body) if before else 0)
            self._answers[key] = answer
            while self._bytes > MAX_BYTES:
                _key, dropped = self._answers.popitem(last=False)
                self._bytes -= len(dropped.body)

    def body(
        self,
        server: str,
        variant: Hashable,
        version: Hashable,
        now: datetime,
        build: Callable[[], tuple[dict[str, Any], datetime]],
    ) -> bytes:
        key = (server, variant)
        held = self._held(key, version, now)
        if held is not None:
            return held
        with self._lock:
            building = self._building.setdefault(server, threading.Lock())
        with building:
            held = self._held(key, version, now)
            if held is not None:
                return held
            payload, until = build()
            body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
            self._keep(key, Answer(version, until, body))
            return body

    def clear(self) -> None:
        with self._lock:
            self._answers.clear()
            self._bytes = 0
