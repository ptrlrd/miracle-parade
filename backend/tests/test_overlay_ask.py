import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.config import get_settings
from app.models import AskLog
from app.routes import ask as ask_routes
from app.services import ask
from tests.test_ask import KOI, MODEL_URL, FakeModel
from tests.test_overlay import bearer, signed_in_overlay

URL = "/v1/overlay/ask"
SITE_URL = "/api/editor/ask"


@pytest.fixture()
def model(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "ask_url", MODEL_URL)
    monkeypatch.setattr(settings, "ask_key", "")
    monkeypatch.setattr(settings, "ask_overlay_sign_in", False)
    fake = FakeModel()
    monkeypatch.setattr(ask.httpx, "post", fake)
    monkeypatch.setattr(ask, "_last_asked", {})
    monkeypatch.setattr(ask, "warm_popular", lambda: None)
    return fake


def put(client, question=KOI, headers=None, **extra):
    return client.post(URL, json={"question": question, "lang": "eng", **extra}, headers=headers)


def test_a_signed_out_player_gets_the_same_reply_as_on_the_site(anon, db, seeded, model):
    reply = put(anon)
    assert reply.status_code == 200, reply.text
    assert reply.headers["cache-control"] == "no-store"
    assert reply.headers["access-control-allow-origin"] == "*"
    body = reply.json()
    assert body["kind"] == "answer" and body["answer"] == model.reply
    assert "/gallery/starlit-koi" in {source["href"] for source in body["sources"]}

    on_site = anon.post(f"{SITE_URL}/question", json={"question": KOI, "lang": "eng"}).json()
    assert on_site.keys() == body.keys() and on_site["cached"] is True
    logged = db.scalars(select(AskLog).order_by(AskLog.asked_at)).all()
    assert [(row.question, row.source, row.chat) for row in logged] == [
        (KOI, "overlay", None),
        (KOI, "site", None),
    ]


def at(address, token=None):
    return {"X-Real-IP": address, **(bearer(token) if token else {})}


class StoppedClock:
    def __init__(self):
        self.now = 1000.0

    def monotonic(self):
        return self.now


def test_the_wait_holds_for_the_player_and_the_address_on_both_routes(
    anon, login, seeded, model, monkeypatch
):
    clock = StoppedClock()
    monkeypatch.setattr(ask, "time", clock)
    token, member = signed_in_overlay(anon, login)
    member.client.headers["X-Real-IP"] = "203.0.113.9"
    assert put(anon, headers=at("203.0.113.7", token)).status_code == 200
    assert put(anon, "moon lamp", headers=at("203.0.113.8")).status_code == 200
    assert len(model.calls) == 2

    for blocked in (
        put(anon, "starlit koi bedtime", headers=at("203.0.113.7")),
        put(anon, "starlit koi bedtime", headers=at("203.0.113.8", token)),
        anon.post(
            f"{SITE_URL}/question",
            json={"question": "starlit koi bedtime"},
            headers=at("203.0.113.7"),
        ),
        member.post(f"{SITE_URL}/question", {"question": "starlit koi bedtime", "lang": "eng"}),
    ):
        assert blocked.status_code == 429
        assert blocked.json()["wait"] == int(blocked.headers["retry-after"]) == 5
        assert blocked.headers.get("cache-control", "no-store") == "no-store"
    assert len(model.calls) == 2

    clock.now += 4.5
    assert put(anon, "starlit koi bedtime", headers=at("203.0.113.7")).json()["wait"] == 1
    clock.now += 0.5
    assert put(anon, "starlit koi bedtime", headers=at("203.0.113.7")).status_code == 200


def test_a_bad_token_is_refused_and_never_treated_as_signed_out(anon, seeded, model):
    for header in ("Bearer mpo_nope", "Bearer mpk_nope", "Basic abc"):
        for reply in (
            put(anon, headers={"Authorization": header}),
            anon.get(URL, headers={"Authorization": header}),
        ):
            assert reply.status_code == 401, header
            assert reply.headers["cache-control"] == "no-store"
            assert reply.headers["access-control-allow-origin"] == "*"
    assert model.calls == []


def test_ten_questions_a_minute_for_an_address_with_or_without_a_token(anon, login, seeded, model):
    token, _member = signed_in_overlay(anon, login)
    assert [put(anon).status_code for _ in range(11)] == [200] * 10 + [429]
    limited = put(anon)
    assert 0 < limited.json()["wait"] <= 61
    assert limited.headers["retry-after"] == str(limited.json()["wait"])
    assert limited.headers["cache-control"] == "no-store"
    assert put(anon, headers=bearer(token)).status_code == 429
    assert put(anon, headers=at("203.0.113.7", token)).status_code == 200


def test_ten_questions_a_minute_for_a_player_who_changes_address(anon, login, seeded, model):
    token, _member = signed_in_overlay(anon, login)
    asked = [put(anon, headers=at(f"203.0.113.{last}", token)).status_code for last in range(11)]
    assert asked == [200] * 10 + [429]
    refused_at = "203.0.113.10"
    assert [put(anon, headers=at(refused_at)).status_code for _ in range(11)] == [200] * 10 + [429]


def test_rotating_inside_one_ipv6_network_does_not_reset_the_limit(anon, seeded, model):
    rotating = [put(anon, headers=at(f"2001:db8:1:2::{last:x}")).status_code for last in range(12)]
    assert rotating == [200] * 10 + [429] * 2
    assert put(anon, headers=at("2001:db8:1:3::1")).status_code == 200
    apart = [put(anon, headers=at(f"198.51.100.{last}")).status_code for last in range(12)]
    assert apart == [200] * 12


def test_the_wait_folds_an_ipv6_network_too(anon, seeded, model):
    assert put(anon, headers=at("2001:db8:1:2::1")).status_code == 200
    assert put(anon, "moon lamp", headers=at("2001:db8:1:2::ffff")).status_code == 429
    assert put(anon, "moon lamp", headers=at("2001:db8:1:3::1")).status_code == 200


def test_the_public_limit_folds_an_ipv6_network(anon, seeded, monkeypatch):
    monkeypatch.setattr(get_settings(), "read_rate_limit_per_minute", 10)
    found = [
        anon.get("/v1/health", headers=at(f"2001:db8:1:2::{last:x}")).status_code
        for last in range(12)
    ]
    assert found == [200] * 10 + [429] * 2
    apart = [anon.get("/v1/health", headers=at(f"198.51.100.{n}")).status_code for n in range(12)]
    assert apart == [200] * 12


def test_no_reply_of_the_ask_routes_may_be_stored(anon, seeded, model, monkeypatch):
    broken = {
        400: put(anon, "nul \u0000 inside"),
        422: put(anon, "x" * 301),
        405: anon.put(URL, json={}),
    }

    def fail(*_args, **_kwargs):
        raise RuntimeError("boom")

    with monkeypatch.context() as patched:
        patched.setattr(ask_routes, "box_status", fail)
        patched.setattr(ask_routes, "answer_question", fail)
        careful = TestClient(anon.app, raise_server_exceptions=False)
        crashed = [careful.get(URL), careful.post(URL, json={"question": KOI})]
    monkeypatch.setattr(get_settings(), "read_rate_limit_per_minute", 0)
    full = [anon.get(URL), put(anon)]
    assert [reply.status_code for reply in broken.values()] == list(broken)
    assert [reply.status_code for reply in crashed] == [500, 500]
    assert [reply.status_code for reply in full] == [429, 429]
    for reply in (*broken.values(), *crashed, *full):
        assert reply.headers["cache-control"] == "no-store", reply.status_code


def test_the_box_can_be_switched_off(anon, seeded, monkeypatch):
    monkeypatch.setattr(get_settings(), "ask_url", "")
    off = put(anon)
    assert off.status_code == 503 and off.headers["cache-control"] == "no-store"
    status = anon.get(URL)
    assert status.status_code == 200 and status.json()["enabled"] is False


def test_the_status_matches_the_site_and_is_never_stored(anon, seeded, model):
    status = anon.get(URL)
    assert status.headers["cache-control"] == "no-store"
    assert status.headers["access-control-allow-origin"] == "*"
    assert status.json() == {
        **anon.get(f"{SITE_URL}/status").json(),
        "signInRequired": False,
    }


def test_sign_in_can_be_required(anon, login, seeded, model, monkeypatch):
    monkeypatch.setattr(get_settings(), "ask_overlay_sign_in", True)
    token, _member = signed_in_overlay(anon, login)
    assert anon.get(URL).json()["signInRequired"] is True
    refused = put(anon)
    assert refused.status_code == 401 and refused.headers["cache-control"] == "no-store"
    assert model.calls == []
    assert put(anon, headers=bearer(token)).status_code == 200
    assert anon.post(f"{SITE_URL}/question", json={"question": KOI}).status_code == 200


def test_only_a_question_and_its_language_are_taken(anon, seeded, model):
    for extra in ({"asker": "111"}, {"chat": "abcdefgh1234"}, {"entry": "command"}):
        assert put(anon, **extra).status_code == 422
    assert put(anon, "").status_code == 422
    assert put(anon, "x" * 301).status_code == 422


def test_the_admin_log_shows_overlay_questions_apart(anon, login, seeded, model):
    put(anon)
    admin = login("admin")
    overlay = admin.get(f"{SITE_URL}/log", params={"days": 1, "source": "overlay"}).json()
    site = admin.get(f"{SITE_URL}/log", params={"days": 1}).json()
    assert overlay["source"] == "overlay"
    assert [row["question"] for row in overlay["recent"]] == [KOI]
    assert site["recent"] == []
