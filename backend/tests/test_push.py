import base64
import json
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
import requests

from app import cli
from app.config import Settings, get_settings
from app.models import PushSubscription
from app.services import push

CHROME = "https://fcm.googleapis.com/fcm/send/dQw4:APA91b_x-y"
REAL_SERVICES = (
    CHROME,
    "https://fcm.googleapis.com/wp/dQw4:APA91b",
    "https://fcm.googleapis.com:443/wp/x",
    "https://jmt17.google.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAAAB_x-y=",
    "https://web.push.apple.com/QGuQyavXutnMH-x_y",
    "https://wns2-par02p.notify.windows.com/w/?token=BQYAAAD%2bx%2f",
)
ELSEWHERE = (
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://example.com/fcm.googleapis.com",
    "https://notfcm.googleapis.com/x",
    "https://evil.fcm.googleapis.com/x",
    "https://fcm.googleapis.com.example.com/x",
    "https://fcm.googleapis.com@example.com/x",
    "https://user:pass@fcm.googleapis.com/x",
    "https://example.com#@fcm.googleapis.com/x",
    "https://example.com\\@fcm.googleapis.com/x",
    "https://example.com\\.push.apple.com/x",
    "https://example.com/.push.apple.com",
    "https://fcm.googleapis.com:8443/x",
    "https://fcm.googleapis.com:80/x",
    "https://fcm.googleapis.com:/x",
    "https://fcm.googleapis.com./x",
    "https://fcm.google\tapis.com/x",
    "https://fcm.googleapis.com/x\r\nHost: example.com",
    "https://notpush.apple.com/x",
    "https://push.apple.com/x",
    "https://.push.apple.com/x",
    "https://x..push.apple.com/x",
    "https://ex%61mple.push.apple.com/x",
    "https://127.0.0.1/xxxxx",
    "https://2130706433/xxxxx",
    "https://[::1]/xxxxx",
    "https://[::1/xxxxx",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/xxxxx",
    "https://backend:8820/api",
)


@pytest.fixture
def push_on(monkeypatch):
    public, private = push.new_keys()
    monkeypatch.setattr(get_settings(), "vapid_public_key", public)
    monkeypatch.setattr(get_settings(), "vapid_private_key", private)


def device(endpoint=CHROME, **fields):
    keys = {"p256dh": push.new_keys()[0], "auth": base64.urlsafe_b64encode(b"a" * 16).decode()}
    return {"endpoint": endpoint, **keys, **fields}


def store(db, user_id, endpoint, **fields):
    sub = PushSubscription(user_id=user_id, **device(endpoint, **fields))
    db.add(sub)
    db.commit()
    return sub


def user_id_of(client, db):
    assert client.post("/api/auth/push", json=device()).status_code == 200
    sub = db.query(PushSubscription).one()
    owner = sub.user_id
    db.delete(sub)
    db.commit()
    return owner


def only(db):
    db.expire_all()
    return db.query(PushSubscription).one()


@pytest.fixture
def wire(monkeypatch):
    calls = []
    answers = {}

    def send(_adapter, request, **kwargs):
        calls.append((request.url, kwargs["timeout"]))
        answer = answers.get(request.url, 201)
        if isinstance(answer, Exception):
            raise answer
        response = requests.Response()
        response.status_code = answer
        response.url, response.request = request.url, request
        response._content = b""
        if answer in (301, 302, 307, 308):
            response.headers["Location"] = "https://example.com/inside"
        return response

    monkeypatch.setattr(requests.adapters.HTTPAdapter, "send", send)
    return calls, answers


@pytest.mark.parametrize("endpoint", REAL_SERVICES)
def test_devices_of_every_browser_push_service_can_subscribe(login, push_on, endpoint):
    member = login("member")
    assert member.post("/api/auth/push", json=device(endpoint)).status_code == 200
    assert member.get("/api/auth/push").json()["endpoints"] == [endpoint]


@pytest.mark.parametrize("endpoint", ELSEWHERE)
def test_other_addresses_are_refused(login, db, push_on, endpoint):
    member = login("member")
    for topic in ("reset", "market"):
        body = device(endpoint, topic=topic)
        assert member.post("/api/auth/push", json=body).status_code == 422
    assert db.query(PushSubscription).count() == 0


def test_the_host_list_is_a_setting_that_never_allows_everything(monkeypatch):
    monkeypatch.setattr(get_settings(), "push_hosts", " Push.Test , *,, *.")
    assert push.allowed_endpoint("https://push.test/abc")
    assert not push.allowed_endpoint(CHROME)
    monkeypatch.setattr(get_settings(), "push_hosts", "")
    assert not push.allowed_endpoint(CHROME)


def test_stored_devices_on_unknown_hosts_are_never_sent_to(login, db, push_on, wire, capsys):
    calls, _ = wire
    member = login("member")
    owner = user_id_of(member, db)
    store(db, owner, "https://127.0.0.1/admin")
    store(db, owner, "https://internal.test/hook")
    store(db, owner, "https://[broken/x")
    store(db, owner, CHROME)
    assert push.send_reset(db) == {"sent": 1, "removed": 0, "failed": 0, "refused": 3}
    assert calls == [(CHROME, 10)]
    assert member.get("/api/auth/push").json()["endpoints"] == [CHROME]

    hosts = {"127.0.0.1": 1, "internal.test": 1, "unreadable": 1}
    assert cli.main(["refused-push"]) == 0
    assert json.loads(capsys.readouterr().out) == {"refused": 3, "deleted": 0, "hosts": hosts}
    assert db.query(PushSubscription).count() == 4
    assert cli.main(["refused-push", "--delete"]) == 0
    assert json.loads(capsys.readouterr().out) == {"refused": 3, "deleted": 3, "hosts": hosts}
    assert only(db).endpoint == CHROME


@pytest.mark.parametrize("status", [301, 302, 307, 308])
def test_redirects_are_not_followed(login, db, push_on, wire, status):
    calls, answers = wire
    answers[CHROME] = status
    assert login("member").post("/api/auth/push", json=device()).status_code == 200
    assert push.send_reset(db) == {"sent": 0, "removed": 0, "failed": 1, "refused": 0}
    assert [url for url, _ in calls] == [CHROME]


def test_one_broken_device_does_not_stop_the_others(login, db, push_on, wire):
    calls, answers = wire
    owner = user_id_of(login("member"), db)
    store(db, owner, CHROME + "1", p256dh="k" * 40)
    store(db, owner, CHROME + "2")
    store(db, owner, CHROME + "3")
    store(db, owner, CHROME + "4")
    answers[CHROME + "2"] = requests.Timeout("slow")
    answers[CHROME + "3"] = 410
    assert push.send_reset(db) == {"sent": 1, "removed": 1, "failed": 2, "refused": 0}
    left = {sub.endpoint for sub in db.query(PushSubscription).all()}
    assert left == {CHROME + "1", CHROME + "2", CHROME + "4"}


def test_turning_one_topic_off_keeps_the_other(login, db, push_on, wire):
    member = login("member")

    def turn_on(**fields):
        response = member.post("/api/auth/push", json=device(**fields))
        assert response.json() == {"subscribed": True}

    def turn_off(**fields):
        response = member.post("/api/auth/push/remove", json={"endpoint": CHROME, **fields})
        return response.json()["subscribed"]

    def topics():
        state = member.get("/api/auth/push").json()
        return bool(state["endpoints"]), bool(state["marketEndpoints"])

    turn_on(resetHour=22)
    assert topics() == (True, False)
    turn_on(topic="market")
    assert topics() == (True, True)
    assert only(db).reset_hour == 22
    assert push.send_reset(db, 22)["sent"] == 1

    assert turn_off() is True
    assert topics() == (False, True)
    assert push.send_reset(db, 22)["sent"] == 0

    turn_on(topic="reset", resetHour=5)
    assert topics() == (True, True)
    assert turn_off(topic="market") is True
    assert topics() == (True, False)
    assert push.send_reset(db, 5)["sent"] == 1
    assert turn_off(topic="reset") is False
    assert db.query(PushSubscription).count() == 0
    assert turn_off() is False

    assert member.post("/api/auth/push", json=device(topic="news")).status_code == 422
    body = {"endpoint": CHROME, "topic": "news"}
    assert member.post("/api/auth/push/remove", json=body).status_code == 422


def test_a_device_that_changes_hands_takes_no_topics_along(login, db, push_on):
    first, second = login("member"), login("editor")
    assert first.post("/api/auth/push", json=device(topic="market")).status_code == 200
    assert second.post("/api/auth/push", json=device()).status_code == 200
    assert first.get("/api/auth/push").json()["marketEndpoints"] == []
    state = second.get("/api/auth/push").json()
    assert (state["endpoints"], state["marketEndpoints"]) == ([CHROME], [])
    body = {"endpoint": CHROME}
    assert first.post("/api/auth/push/remove", json=body).json() == {"subscribed": False}
    assert only(db).wants_reset


def test_an_account_keeps_at_most_ten_devices(login, push_on):
    member, other = login("member"), login("editor")
    for number in range(10):
        assert member.post("/api/auth/push", json=device(f"{CHROME}{number}")).status_code == 200
    assert member.post("/api/auth/push", json=device(f"{CHROME}0")).status_code == 200
    assert member.post("/api/auth/push", json=device(f"{CHROME}-new")).status_code == 409
    assert other.post("/api/auth/push", json=device(f"{CHROME}-theirs")).status_code == 200
    assert member.post("/api/auth/push", json=device(f"{CHROME}-theirs")).status_code == 409


def test_subscribing_is_rate_limited_per_account(login, push_on, monkeypatch):
    monkeypatch.setattr(get_settings(), "write_rate_limit_per_minute", 2)
    member = login("member")
    answers = [member.post("/api/auth/push", json=device()).status_code for _ in range(3)]
    assert answers == [200, 200, 429]
    assert login("editor").post("/api/auth/push", json=device()).status_code == 200


def test_a_blank_host_setting_means_the_built_in_list(monkeypatch):
    monkeypatch.setenv("MP_PUSH_HOSTS", "  ")
    assert Settings().push_host_list == Settings.model_fields["push_hosts"].default.split(",")
    monkeypatch.setenv("MP_PUSH_HOSTS", "push.test")
    assert Settings().push_host_list == ["push.test"]


def test_turning_off_is_rate_limited_per_account(login, push_on, monkeypatch):
    member = login("member")
    assert member.post("/api/auth/push", json=device()).status_code == 200
    monkeypatch.setattr(get_settings(), "write_rate_limit_per_minute", 2)
    body = {"endpoint": f"{CHROME}-gone"}
    answers = [member.post("/api/auth/push/remove", json=body).status_code for _ in range(3)]
    assert answers == [200, 200, 429]
    assert member.post("/api/auth/push", json=device(topic="market")).status_code == 200
    assert login("editor").post("/api/auth/push/remove", json=body).status_code == 200


def test_hidden_devices_do_not_count_toward_the_ten(login, db, push_on):
    member = login("member")
    owner = user_id_of(member, db)
    for number in range(10):
        store(db, owner, f"https://push.example.com/{number}")
    assert member.get("/api/auth/push").json()["endpoints"] == []
    for number in range(10):
        assert member.post("/api/auth/push", json=device(f"{CHROME}{number}")).status_code == 200
    assert member.post("/api/auth/push", json=device(f"{CHROME}-new")).status_code == 409
    assert len(member.get("/api/auth/push").json()["endpoints"]) == 10
    assert db.query(PushSubscription).count() == 20


def at_once(calls):
    gate = threading.Barrier(len(calls))

    def run(call):
        gate.wait(timeout=30)
        return call()

    with ThreadPoolExecutor(len(calls)) as pool:
        return [future.result(timeout=120) for future in [pool.submit(run, c) for c in calls]]


def same_account(login, count):
    return [login("member", "racer", "id-racer") for _ in range(count)]


def rows(db):
    db.expire_all()
    return db.query(PushSubscription).all()


ROUNDS = 6


def test_turning_both_topics_off_at_once_forgets_the_device(login, db, push_on):
    one, two = same_account(login, 2)
    for _ in range(ROUNDS):
        assert one.post("/api/auth/push", json=device()).status_code == 200
        assert one.post("/api/auth/push", json=device(topic="market")).status_code == 200
        answers = at_once(
            [
                lambda: one.post("/api/auth/push/remove", json={"endpoint": CHROME}),
                lambda: two.post(
                    "/api/auth/push/remove", json={"endpoint": CHROME, "topic": "market"}
                ),
            ]
        )
        assert [answer.status_code for answer in answers] == [200, 200]
        assert sorted(answer.json()["subscribed"] for answer in answers) == [False, True]
        assert rows(db) == []


def test_one_topic_off_and_the_other_on_at_once_keeps_the_device(login, db, push_on):
    one, two = same_account(login, 2)
    for _ in range(ROUNDS):
        assert one.post("/api/auth/push", json=device(resetHour=22)).status_code == 200
        off, on = at_once(
            [
                lambda: one.post("/api/auth/push/remove", json={"endpoint": CHROME}),
                lambda: two.post("/api/auth/push", json=device(topic="market")),
            ]
        )
        assert (off.status_code, on.status_code) == (200, 200)
        assert on.json() == {"subscribed": True}
        (kept,) = rows(db)
        assert (kept.wants_reset, kept.wants_market) == (False, True)
        state = one.get("/api/auth/push").json()
        assert (state["endpoints"], state["marketEndpoints"]) == ([], [CHROME])
        body = {"endpoint": CHROME, "topic": "market"}
        assert one.post("/api/auth/push/remove", json=body).json() == {"subscribed": False}


def test_both_topics_turned_on_at_once_are_both_kept(login, db, push_on):
    one, two = same_account(login, 2)
    for _ in range(ROUNDS):
        answers = at_once(
            [
                lambda: one.post("/api/auth/push", json=device(resetHour=5)),
                lambda: two.post("/api/auth/push", json=device(topic="market")),
            ]
        )
        assert [answer.status_code for answer in answers] == [200, 200]
        (kept,) = rows(db)
        assert (kept.wants_reset, kept.wants_market, kept.reset_hour) == (True, True, 5)
        db.delete(kept)
        db.commit()


def test_many_new_devices_at_once_stop_at_ten(login, db, push_on):
    clients = same_account(login, 16)
    answers = at_once(
        [
            lambda client=client, number=number: client.post(
                "/api/auth/push", json=device(f"{CHROME}{number}")
            )
            for number, client in enumerate(clients)
        ]
    )
    assert sorted(answer.status_code for answer in answers) == [200] * 10 + [409] * 6
    assert len(rows(db)) == 10
    assert len(clients[0].get("/api/auth/push").json()["endpoints"]) == 10


def test_the_same_new_device_from_many_tabs_is_stored_once(login, db, push_on):
    clients = same_account(login, 8)
    for _ in range(3):
        answers = at_once(
            [
                lambda client=client: client.post("/api/auth/push", json=device())
                for client in clients
            ]
        )
        assert [answer.status_code for answer in answers] == [200] * 8
        (kept,) = rows(db)
        assert kept.wants_reset
        db.delete(kept)
        db.commit()


def test_two_accounts_claiming_one_new_device_at_once_leave_one_owner(login, db, push_on):
    first, second = login("member"), login("editor")
    for _ in range(ROUNDS):
        answers = at_once(
            [
                lambda: first.post("/api/auth/push", json=device(topic="market")),
                lambda: second.post("/api/auth/push", json=device()),
            ]
        )
        assert [answer.status_code for answer in answers] == [200, 200]
        (kept,) = rows(db)
        assert (kept.wants_reset, kept.wants_market) in ((True, False), (False, True))
        states = [client.get("/api/auth/push").json() for client in (first, second)]
        assert sum(len(s["endpoints"]) + len(s["marketEndpoints"]) for s in states) == 1
        db.delete(kept)
        db.commit()
