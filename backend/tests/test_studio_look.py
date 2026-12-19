import contextlib
import json
import threading
import time
from pathlib import Path

import httpx
import pytest

from app.config import get_settings
from app.services import studio_look

CASES = json.loads((Path(__file__).parent / "fixtures" / "look_cases.json").read_text())


@pytest.mark.parametrize("case", CASES["cases"], ids=lambda case: case["name"])
def test_the_look_matches_the_shared_cases(case):
    manifest = studio_look.read_manifest(CASES["manifest"])
    made = studio_look.look_from_ids(manifest, case["ids"], case["dropped"], case["current"])
    assert made == case["expected"]


def test_a_broken_manifest_is_refused():
    assert studio_look.read_manifest({"pieces": {}}) is None
    assert studio_look.read_manifest([]) is None
    assert studio_look.read_manifest({"body": {"file": ""}}) is None


def test_pieces_without_a_file_or_slot_are_not_known():
    manifest = studio_look.read_manifest(CASES["manifest"])
    assert 99 not in manifest.pieces
    assert 10 in manifest.pieces


class Served:
    def __init__(self, monkeypatch, body, status=200):
        self.calls = 0
        self.body, self.status = body, status
        monkeypatch.setattr(studio_look.httpx, "stream", self)

    @contextlib.contextmanager
    def __call__(self, method, url, **kwargs):
        self.calls += 1
        yield httpx.Response(self.status, content=self.body, request=httpx.Request("GET", url))


@pytest.fixture()
def fresh():
    studio_look.reset_cache()
    yield
    studio_look.reset_cache()


def test_the_manifest_is_fetched_once_and_remembered(fresh, monkeypatch):
    served = Served(monkeypatch, json.dumps(CASES["manifest"]).encode())
    assert studio_look.manifest().pieces
    assert studio_look.manifest().pieces
    assert served.calls == 1


@pytest.mark.parametrize(
    ("body", "status"), [(b"junk", 200), (b"[]", 200), (b"{}", 500), (b"x" * 4_000_001, 200)]
)
def test_an_unreadable_manifest_is_unavailable_and_not_retried_at_once(
    fresh, monkeypatch, body, status
):
    served = Served(monkeypatch, body, status)
    for _ in range(2):
        with pytest.raises(studio_look.LookUnavailable):
            studio_look.manifest()
    assert served.calls == 1


def test_no_manifest_address_is_unavailable(fresh, monkeypatch):
    monkeypatch.setattr(get_settings(), "studio_manifest_url", "")
    with pytest.raises(studio_look.LookUnavailable):
        studio_look.manifest()


class Dripping:
    def __init__(self, monkeypatch, chunks, pause):
        self.chunks, self.pause = chunks, pause
        monkeypatch.setattr(studio_look.httpx, "stream", self)

    @contextlib.contextmanager
    def __call__(self, method, url, **kwargs):
        yield self

    status_code = 200

    def iter_bytes(self):
        for _ in range(self.chunks):
            time.sleep(self.pause)
            yield b" "


def test_a_slow_drip_is_cut_off_by_a_total_deadline(fresh, monkeypatch):
    monkeypatch.setattr(studio_look, "MANIFEST_DEADLINE_SECONDS", 0.2)
    Dripping(monkeypatch, chunks=200, pause=0.05)
    started = time.monotonic()
    with pytest.raises(studio_look.LookUnavailable):
        studio_look.manifest()
    assert time.monotonic() - started < 2


def test_an_expired_manifest_is_served_while_one_caller_refreshes(fresh, monkeypatch):
    body = json.dumps(CASES["manifest"]).encode()
    served = Served(monkeypatch, body)
    first = studio_look.manifest()
    studio_look._cache["until"] = 0.0
    release = threading.Event()
    started = threading.Event()

    @contextlib.contextmanager
    def held(method, url, **kwargs):
        started.set()
        release.wait(5)
        yield httpx.Response(200, content=body, request=httpx.Request("GET", url))

    monkeypatch.setattr(studio_look.httpx, "stream", held)
    leader = threading.Thread(target=studio_look.manifest)
    leader.start()
    assert started.wait(5)
    answers = []
    follower = threading.Thread(target=lambda: answers.append(studio_look.manifest()))
    follower.start()
    follower.join(1)
    served_while_refreshing = list(answers)
    release.set()
    leader.join(5)
    assert not follower.is_alive()
    assert served_while_refreshing == [first]
    assert served.calls == 1
