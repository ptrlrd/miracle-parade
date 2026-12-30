import itertools
import socket
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest
import uvicorn
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app import db as database
from app.config import get_settings
from app.db import get_session
from app.main import app
from app.models import PushSubscription
from app.services import auth as auth_service
from app.services import hoyolab_links, market, overlay, push
from app.services.editing import SCOPE_HOYOLAB
from tests.hoyolab_people import IDS
from tests.test_overlay import bearer, signed_in_overlay
from tests.test_push import CHROME, device

SERVER_THREADS = 40
CALLERS = SERVER_THREADS + 20
CROWD = SERVER_THREADS * 5
PILE_UP_SECONDS = 20
ANSWER_WITHIN_SECONDS = 5
ALL_DONE_WITHIN_SECONDS = 25


@pytest.fixture
def push_on(monkeypatch):
    public, private = push.new_keys()
    monkeypatch.setattr(get_settings(), "vapid_public_key", public)
    monkeypatch.setattr(get_settings(), "vapid_private_key", private)


@pytest.fixture
def served(engine, anon, login, session_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "write_rate_limit_per_minute", 10_000)
    token, member = signed_in_overlay(anon, login)
    with session_factory() as session:
        _, key = auth_service.create_bot(session, "helper")
        session.commit()
    cookies = "; ".join(f"{name}={value}" for name, value in member.client.cookies.items())
    headers = {
        "member": {"Cookie": cookies, "X-CSRF-Token": member.csrf},
        "overlay": bearer(token),
        "bot": {"Authorization": f"Bearer {key}"},
    }
    sized = create_engine(engine.url, pool_size=20, max_overflow=20)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(bind=sized, expire_on_commit=False))
    app.dependency_overrides.pop(get_session)
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(200):
        if server.started:
            break
        time.sleep(0.05)
    assert server.started
    try:
        yield f"http://127.0.0.1:{port}", headers
    finally:
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as admin:
            admin.execute(
                text(
                    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                    "WHERE datname = current_database() AND pid <> pg_backend_pid()"
                )
            )
        server.should_exit = True
        thread.join(timeout=20)
        sized.dispose()
        engine.dispose()


def waiting_for_a_row(engine):
    with engine.connect() as connection:
        return connection.scalar(
            text(
                "SELECT count(*) FROM pg_stat_activity "
                "WHERE datname = current_database() AND wait_event_type = 'Lock'"
            )
        )


def hold_the_first(monkeypatch, engine, owner, name, flush=False):
    original = getattr(owner, name)
    taken = threading.Lock()
    released = threading.Event()

    def held(session, *args, **values):
        answer = original(session, *args, **values)
        if taken.acquire(blocking=False):
            if flush:
                session.flush()
            until = time.monotonic() + PILE_UP_SECONDS
            while waiting_for_a_row(engine) < SERVER_THREADS - 1 and time.monotonic() < until:
                time.sleep(0.1)
            time.sleep(0.5)
            released.set()
        return answer

    monkeypatch.setattr(owner, name, held)
    return released


def hold_a_full_house(monkeypatch, owner, name):
    original = getattr(owner, name)
    entered = itertools.count()
    full = threading.Barrier(SERVER_THREADS)
    released = threading.Event()

    def held(session, *args, **values):
        answer = original(session, *args, **values)
        if next(entered) < SERVER_THREADS:
            full.wait(timeout=PILE_UP_SECONDS)
            time.sleep(1)
            released.set()
        return answer

    monkeypatch.setattr(owner, name, held)
    return released


def hammer(base, headers, path, bodies, released=None):
    gate = threading.Barrier(len(bodies))

    def call(body):
        with httpx.Client(timeout=ALL_DONE_WITHIN_SECONDS) as client:
            gate.wait(timeout=30)
            try:
                if body is None:
                    return client.get(f"{base}{path}", headers=headers).status_code
                return client.post(f"{base}{path}", json=body, headers=headers).status_code
            except httpx.HTTPError as error:
                return type(error).__name__

    def bystander():
        if released is None:
            time.sleep(1)
        else:
            assert released.wait(PILE_UP_SECONDS + 10)
            time.sleep(0.5)
        started = time.monotonic()
        try:
            status = httpx.get(f"{base}/api/health", timeout=ANSWER_WITHIN_SECONDS).status_code
        except httpx.HTTPError as error:
            status = type(error).__name__
        return status, time.monotonic() - started

    with ThreadPoolExecutor(len(bodies) + 1) as pool:
        other = pool.submit(bystander)
        answers = [pool.submit(call, body) for body in bodies]
        return other.result(), [answer.result() for answer in answers]


def test_removing_an_unknown_device_many_times_at_once_leaves_the_site_answering(served, push_on):
    base, headers = served
    (health, _), answers = hammer(
        base, headers["member"], "/api/auth/push/remove", [{"endpoint": f"{CHROME}-gone"}] * CALLERS
    )
    assert health == 200
    assert set(answers) == {200}


def test_refused_subscribes_at_the_device_limit_leave_the_site_answering(served, push_on, db):
    base, headers = served
    for number in range(10):
        answer = httpx.post(
            f"{base}/api/auth/push", json=device(f"{CHROME}{number}"), headers=headers["member"]
        )
        assert answer.status_code == 200
    (health, _), answers = hammer(
        base,
        headers["member"],
        "/api/auth/push",
        [device(f"{CHROME}-extra-{number}") for number in range(CALLERS)],
    )
    assert health == 200
    assert set(answers) == {409}
    assert db.query(PushSubscription).count() == 10


def test_many_first_passport_reads_by_one_account_leave_the_site_answering(
    served, engine, monkeypatch
):
    base, headers = served
    released = hold_the_first(monkeypatch, engine, market, "passport_state")
    (health, _), answers = hammer(
        base, headers["member"], "/api/editor/market/passport", [None] * CALLERS, released
    )
    assert health == 200
    assert set(answers) == {200}


def test_many_overlay_reads_with_one_token_leave_the_site_answering(served, engine, monkeypatch):
    base, headers = served
    released = hold_the_first(monkeypatch, engine, overlay, "user_for_token", flush=True)
    (health, _), answers = hammer(
        base, headers["overlay"], "/v1/overlay/cooklist", [None] * CALLERS, released
    )
    assert health == 200
    assert set(answers) == {200}


def test_many_calls_with_one_bot_key_leave_the_site_answering(served, engine, monkeypatch):
    base, headers = served
    released = hold_the_first(monkeypatch, engine, auth_service, "api_key_for", flush=True)
    (health, _), answers = hammer(base, headers["bot"], "/api/me", [None] * CALLERS, released)
    assert health == 200
    assert set(answers) == {200}


@pytest.mark.parametrize("path", ["/api/me", "/api/auth/push"])
def test_a_crowd_of_signed_in_reads_leaves_the_site_answering(served, push_on, monkeypatch, path):
    base, headers = served
    released = hold_a_full_house(monkeypatch, auth_service, "session_for_token")
    (health, _), answers = hammer(base, headers["member"], path, [None] * CROWD, released)
    assert health == 200
    assert set(answers) == {200}


def test_a_crowd_of_link_lookups_by_one_bot_leaves_the_site_answering(
    served, session_factory, monkeypatch
):
    base, _ = served
    monkeypatch.setattr(hoyolab_links, "BOT_LOOKUPS_PER_MINUTE", 10_000)
    with session_factory() as session:
        _, key = auth_service.create_bot(session, "links", scopes=(SCOPE_HOYOLAB,))
        session.commit()
    released = hold_a_full_house(monkeypatch, hoyolab_links, "person")
    (health, _), answers = hammer(
        base,
        {"Authorization": f"Bearer {key}"},
        f"/api/editor/hoyolab/discord/{IDS['member']}",
        [None] * CROWD,
        released,
    )
    assert health == 200
    assert set(answers) == {200}
