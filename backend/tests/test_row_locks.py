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
from app.services import push
from tests.test_overlay import bearer, signed_in_overlay
from tests.test_push import CHROME, device

SERVER_THREADS = 40
CALLERS = SERVER_THREADS + 20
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


def hammer(base, headers, path, bodies):
    gate = threading.Barrier(len(bodies))

    def call(body):
        gate.wait(timeout=30)
        with httpx.Client(timeout=ALL_DONE_WITHIN_SECONDS) as client:
            try:
                if body is None:
                    return client.get(f"{base}{path}", headers=headers).status_code
                return client.post(f"{base}{path}", json=body, headers=headers).status_code
            except httpx.HTTPError as error:
                return type(error).__name__

    def bystander():
        time.sleep(1)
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


def test_many_first_passport_reads_by_one_account_leave_the_site_answering(served):
    base, headers = served
    (health, _), answers = hammer(
        base, headers["member"], "/api/editor/market/passport", [None] * CALLERS
    )
    assert health == 200
    assert set(answers) == {200}


def test_many_overlay_reads_with_one_token_leave_the_site_answering(served):
    base, headers = served
    (health, _), answers = hammer(
        base, headers["overlay"], "/v1/overlay/cooklist", [None] * CALLERS
    )
    assert health == 200
    assert set(answers) == {200}


def test_many_calls_with_one_bot_key_leave_the_site_answering(served):
    base, headers = served
    (health, _), answers = hammer(base, headers["bot"], "/api/me", [None] * CALLERS)
    assert health == 200
    assert set(answers) == {200}
