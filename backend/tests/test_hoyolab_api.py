import json
import logging
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from pydantic import SecretStr
from sqlalchemy import func, select

from app.config import get_settings
from app.deps import read_limiter, write_limiter
from app.models import (
    Dataset,
    HoyolabJob,
    HoyolabLink,
    HoyolabNotice,
    HoyolabRedemption,
    HoyolabUsage,
    HoyolabWorker,
    User,
)
from app.routes import hoyolab as routes
from app.services import auth as auth_service
from app.services import hoyolab_links, hoyolab_schedule, hoyolab_vault
from app.services.editing import ALL_SCOPES, SCOPE_HOYOLAB, SCOPE_MARKET, SCOPE_PROFILE
from tests.hoyolab_people import IDS, signs_in

SENTINEL = "sentinel-cookie-value"
CHECKIN = {"ltuid_v2": "4000001", "ltoken_v2": SENTINEL, "ltmid_v2": "mid_hy"}
REDEEM = {"account_id_v2": "4000001", "cookie_token_v2": SENTINEL, "account_mid_v2": "mid_hy"}
URL = "/api/editor/hoyolab"


def pasted(**cookies):
    return "; ".join(f"{name}={value}" for name, value in cookies.items())


def form(**changes):
    return {
        "cookies": pasted(_ga="GA1.2", **CHECKIN, **REDEEM),
        "understood": True,
        "ownAccount": True,
        "consentVersion": 1,
        "autoCheckin": True,
        **changes,
    }


def on_discord(name, path=""):
    return f"{URL}/discord/{IDS[name]}{path}"


@pytest.fixture()
def login(login):
    return signs_in(login)


@pytest.fixture()
def private_key(monkeypatch):
    public, private = hoyolab_vault.new_keys()
    settings = get_settings()
    monkeypatch.setattr(settings, "hoyolab_enabled", True)
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", f"{IDS['member']}, {IDS['other']}")
    monkeypatch.setattr(settings, "hoyolab_public_key", public)
    return private


@pytest.fixture()
def member(login, private_key):
    return login("member")


@pytest.fixture()
def linked(member, db):
    assert member.post(f"{URL}/link", json=form()).status_code == 200
    settle_verification(db)
    return member


@pytest.fixture()
def bot(make_bot):
    return make_bot(name="links", scopes=(SCOPE_HOYOLAB,))


def settle_verification(db, **columns):
    db.expire_all()
    link = db.scalar(select(HoyolabLink))
    for job in db.scalars(select(HoyolabJob)):
        job.state, job.result, job.finished_at = "done", "ok", datetime.now(UTC)
    values = {
        "game_uid": "1700000001",
        "checkin_status": "active",
        "redeem_status": "active",
        **columns,
    }
    for name, value in values.items():
        setattr(link, name, value)
    db.commit()
    return link


def only_link(db):
    db.expire_all()
    return db.scalar(select(HoyolabLink))


def count(db, model):
    db.expire_all()
    return db.scalar(select(func.count()).select_from(model))


def reason(response):
    return response.status_code, response.json().get("reason")


def test_linking_seals_the_named_cookies_and_queues_one_check(member, db, private_key, monkeypatch):
    before = datetime.now(UTC)
    response = member.post(f"{URL}/link", json=form(autoCheckin=True, notify="all"))
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    link = only_link(db)
    assert (link.auto_checkin, link.auto_redeem, link.notify) == (True, False, "all")
    assert link.consent_version == 1 and before <= link.consented_at <= datetime.now(UTC)
    monkeypatch.setattr(get_settings(), "hoyolab_private_keys", SecretStr(private_key))
    opened = hoyolab_vault.unseal(
        link.user_id, hoyolab_vault.SealedCookies(link.key_id, link.secret)
    )
    assert opened.as_dict() == {**CHECKIN, **REDEEM}
    (job,) = db.scalars(select(HoyolabJob))
    assert (job.kind, job.source, job.state) == ("verify", "site", "queued")
    shown = response.json()["link"]
    assert shown["checkin"]["status"] == "pending"
    assert [each["kind"] for each in shown["jobs"]] == ["verify"]


def test_the_account_number_is_stored_only_inside_the_sealed_part(member, db):
    member.post(f"{URL}/link", json=form())
    link = only_link(db)
    stored = [getattr(link, column.name) for column in HoyolabLink.__table__.columns]
    assert "4000001" not in repr(stored)


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({"cookies": pasted(**CHECKIN, stoken=SENTINEL)}, (422, "stoken_refused")),
        ({"cookies": pasted(**REDEEM)}, (422, "missing_checkin_cookies")),
        ({"cookies": pasted(**CHECKIN), "autoRedeem": True}, (422, "missing_redeem_cookies")),
        ({"cookies": pasted(**{**CHECKIN, "ltuid_v2": SENTINEL})}, (422, "invalid_value")),
        ({"consentVersion": 0}, (409, "consent_changed")),
        ({"understood": False}, (422, None)),
        ({"ownAccount": False}, (422, None)),
        ({"cookies": [SENTINEL]}, (422, None)),
        ({"cookies": SENTINEL * 2000}, (422, None)),
        ({"notify": SENTINEL}, (422, None)),
    ],
)
def test_a_bad_form_is_refused_and_not_repeated(member, db, changes, expected, caplog):
    caplog.set_level(logging.DEBUG)
    response = member.post(f"{URL}/link", json=form(**changes))
    assert reason(response) == expected
    assert SENTINEL not in response.text + caplog.text
    assert count(db, HoyolabLink) == 0


def test_cookies_are_in_no_answer_and_no_log(linked, bot, db, caplog):
    caplog.set_level(logging.DEBUG)
    db.add(HoyolabNotice(user_id=only_link(db).user_id, kind="captcha"))
    db.commit()
    secret = only_link(db)
    answers = [
        linked.post(f"{URL}/link", json=form()),
        linked.get(URL),
        linked.post(f"{URL}/settings", json={"autoRedeem": True}),
        linked.post(f"{URL}/resume"),
        linked.post(f"{URL}/checkin"),
        linked.post(f"{URL}/redeem", json={"code": "PLANET"}),
        bot.get(on_discord("member")),
        bot.get(f"{URL}/notices"),
        linked.post(f"{URL}/unlink"),
    ]
    text = "".join(answer.text for answer in answers) + caplog.text
    for hidden in (SENTINEL, "4000001", "mid_hy", secret.key_id):
        assert hidden not in text


def spend(db, **counts):
    today = hoyolab_schedule.day_of(datetime.now(UTC))
    usage = db.merge(HoyolabUsage(user_id=only_link(db).user_id, day=today))
    for name, value in counts.items():
        setattr(usage, name, value)
    db.commit()


def only_usage(db):
    db.expire_all()
    return db.scalar(select(HoyolabUsage))


def test_relinking_replaces_everything_but_the_daily_counts(linked, db):
    wait = datetime.now(UTC) + timedelta(hours=5)
    today = hoyolab_schedule.day_of(datetime.now(UTC))
    link = settle_verification(
        db,
        paused_until=wait,
        last_checkin_day=today,
    )
    spend(db, calls_today=39, manual_today=2)
    db.add(HoyolabRedemption(user_id=link.user_id, code="PLANET", outcome="ok"))
    db.commit()
    assert linked.post(f"{URL}/link", json=form(cookies=pasted(**CHECKIN))).status_code == 200
    again = only_link(db)
    usage = only_usage(db)
    assert (usage.calls_today, usage.manual_today, again.paused_until) == (39, 2, wait)
    assert (again.game_uid, again.last_checkin_day, again.has_redeem) == (None, None, False)
    assert count(db, HoyolabRedemption) == 0 and count(db, HoyolabJob) == 1


def same_shape(answer):
    body = answer.json()
    body["link"]["linkedAt"] = body["link"]["jobs"] = None
    return answer.status_code, body


@pytest.mark.parametrize("game_uid", ["1700000001", None])
def test_linking_looks_the_same_whether_or_not_someone_else_has_that_account(
    linked, login, db, game_uid
):
    mine = settle_verification(db, game_uid=game_uid)
    before = (mine.secret, mine.game_uid, mine.updated_at)
    db.add(HoyolabNotice(user_id=mine.user_id, kind="captcha"))
    db.commit()
    other = login("member", "other")
    taken = other.post(f"{URL}/link", json=form())
    elsewhere = {**CHECKIN, "ltuid_v2": "4000002"}
    unknown = other.post(f"{URL}/link", json=form(cookies=pasted(**elsewhere)))
    known_again = other.post(f"{URL}/link", json=form())
    assert same_shape(taken) == same_shape(known_again)
    unknown_shape = same_shape(unknown)
    unknown_shape[1]["link"]["redeem"]["hasCookies"] = True
    assert same_shape(taken) == unknown_shape
    assert taken.json()["link"]["problems"] == []
    db.expire_all()
    link = db.get(HoyolabLink, mine.user_id)
    assert (link.secret, link.game_uid, link.updated_at) == before
    owned = [
        db.scalar(select(func.count()).select_from(model).where(model.user_id == mine.user_id))
        for model in (HoyolabJob, HoyolabNotice)
    ]
    assert owned == [1, 1]


def test_linking_is_limited_to_a_few_times_a_day(member, db):
    answers = []
    for _ in range(5):
        answers.append(member.post(f"{URL}/link", json=form()).status_code)
        assert member.post(f"{URL}/unlink").json() == {"unlinked": True}
    assert answers == [200] * 5
    write_limiter.reset()
    assert reason(member.post(f"{URL}/link", json=form())) == (429, "links_used_up")
    assert count(db, HoyolabLink) == 0
    only_usage(db).day -= timedelta(days=1)
    db.commit()
    assert member.post(f"{URL}/link", json=form()).status_code == 200
    assert only_usage(db).links_today == 1


@pytest.mark.parametrize("wanted", [{"autoCheckin": True}, {"autoRedeem": True}])
def test_a_link_needs_at_least_one_feature(member, db, wanted):
    neither = member.post(f"{URL}/link", json=form(autoCheckin=False))
    assert reason(neither) == (422, "nothing_chosen")
    assert count(db, HoyolabLink) == 0
    one = form(**{"autoCheckin": False, **wanted})
    assert member.post(f"{URL}/link", json=one).status_code == 200


def test_a_full_day_is_not_blamed_on_the_player(linked, bot, db):
    now = datetime.now(UTC)
    today = hoyolab_schedule.day_of(now)
    db.add(HoyolabWorker(id=1, calls_day=today, calls_today=20_000, heartbeat_at=now))
    db.commit()
    shown = linked.get(URL).json()
    assert shown["worker"]["full"] == ["link", "checkin", "redeem"]
    assert shown["worker"]["resetsAt"] == hoyolab_schedule.next_reset(now).isoformat()
    refused = linked.post(f"{URL}/checkin")
    assert reason(refused) == (503, "shared_limit")
    assert refused.json()["resetsAt"] == shown["worker"]["resetsAt"]
    assert reason(bot.post(on_discord("member", "/checkin"))) == (503, "shared_limit")
    assert linked.get(URL).json()["link"]["manualRunsLeft"] == 3
    db.scalar(select(HoyolabWorker)).calls_day = today - timedelta(days=1)
    db.commit()
    assert linked.get(URL).json()["worker"]["full"] == []
    assert linked.post(f"{URL}/checkin").status_code == 200


@pytest.mark.parametrize(
    ("skip_status", "tried", "left", "full"),
    [
        (False, False, 1, True),
        (False, False, 2, False),
        (False, True, 2, True),
        (True, False, 0, True),
        (True, False, 1, False),
        (True, True, 2, True),
        (True, True, 3, False),
    ],
)
def test_a_checkin_by_hand_needs_as_much_room_as_the_worker_does(
    linked, db, monkeypatch, skip_status, tried, left, full
):
    settings = get_settings()
    monkeypatch.setattr(settings, "hoyolab_checkin_skip_status", skip_status)
    monkeypatch.setattr(settings, "hoyolab_verify_share", 0.0)
    now = datetime.now(UTC)
    today = hoyolab_schedule.day_of(now)
    spent = settings.hoyolab_requests_per_day - left
    db.add(HoyolabWorker(id=1, calls_day=today, calls_today=spent, heartbeat_at=now))
    db.scalar(select(HoyolabLink)).checkin_tried_day = today if tried else None
    db.commit()
    if not tried:
        assert ("checkin" in linked.get(URL).json()["worker"]["full"]) is full
    answer = linked.post(f"{URL}/checkin")
    assert answer.status_code == (503 if full else 200)


def test_unlinking_does_not_give_the_runs_of_the_day_back(linked, db):
    assert linked.post(f"{URL}/checkin").status_code == 200
    spend(db, manual_today=3)
    linked.post(f"{URL}/unlink")
    linked.post(f"{URL}/link", json=form())
    settle_verification(db)
    assert linked.get(URL).json()["link"]["manualRunsLeft"] == 0
    assert reason(linked.post(f"{URL}/checkin")) == (429, "daily_limit")


def test_unlinking_on_a_later_day_leaves_nothing_at_all(linked, db):
    only_usage(db).day -= timedelta(days=1)
    db.commit()
    linked.post(f"{URL}/unlink")
    assert count(db, HoyolabUsage) == 0


def test_everything_needs_a_sign_in_and_the_csrf_token(linked, anon, make_bot):
    writes = ["/link", "/settings", "/checkin", "/redeem", "/resume", "/unlink"]
    assert anon.get(URL).status_code == 401
    everything = make_bot(name="all", scopes=(*ALL_SCOPES, SCOPE_HOYOLAB))
    assert everything.get(URL).status_code == 403
    for path in writes:
        assert anon.post(URL + path, json=form()).status_code == 401
        assert linked.client.post(URL + path, json=form()).status_code == 403
        assert everything.post(URL + path, json=form()).status_code == 403
    assert linked.get(URL).json()["link"] is not None


def test_nobody_reaches_another_persons_link(linked, login, db):
    other = login("member", "other")
    assert other.get(URL).json()["link"] is None
    for path in ("/settings", "/checkin", "/redeem", "/resume"):
        assert reason(other.post(URL + path, json={})) == (404, "not_linked")
    assert other.post(f"{URL}/unlink").json() == {"unlinked": False}
    assert other.get(on_discord("member")).status_code == 403
    assert login("admin").post(on_discord("member", "/unlink")).status_code == 403
    assert count(db, HoyolabLink) == 1


@pytest.mark.parametrize(
    ("setting", "value"),
    [
        ("hoyolab_enabled", False),
        ("hoyolab_allowed_discord_ids", ""),
        ("hoyolab_allowed_discord_ids", IDS["other"]),
        ("hoyolab_public_key", ""),
    ],
)
def test_only_unlinking_works_when_it_is_not_available(
    linked, bot, db, monkeypatch, setting, value
):
    monkeypatch.setattr(get_settings(), setting, value)
    assert linked.get(URL).json()["available"] is False
    assert reason(linked.post(f"{URL}/link", json=form())) == (403, "not_available")
    for path in ("/settings", "/checkin", "/redeem", "/resume"):
        assert reason(linked.post(URL + path, json={})) == (403, "not_available")
        assert reason(bot.post(on_discord("member", path), json={})) == (403, "not_available")
    assert linked.post(f"{URL}/unlink").json() == {"unlinked": True}
    assert count(db, HoyolabLink) == 0 and count(db, HoyolabJob) == 0


def test_the_bot_can_unlink_while_the_feature_is_off(linked, bot, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "hoyolab_enabled", False)
    assert bot.post(on_discord("member", "/unlink")).json() == {"unlinked": True}
    assert bot.post(on_discord("nobody", "/unlink")).json() == {"unlinked": False}
    assert count(db, HoyolabLink) == 0


def test_the_bot_routes_need_their_own_scope(linked, make_bot, anon):
    other_key = make_bot(name="mobai", scopes=(SCOPE_MARKET, SCOPE_PROFILE, *ALL_SCOPES))
    calls = [
        ("get", on_discord("member")),
        ("get", on_discord("member", "/jobs")),
        ("get", f"{URL}/notices"),
        ("post", f"{URL}/notices/delivered"),
        *[
            ("post", on_discord("member", path))
            for path in ("/settings", "/checkin", "/redeem", "/resume", "/unlink")
        ],
    ]
    for method, url in calls:
        body = {"json": {"ids": []}} if method == "post" else {}
        assert getattr(other_key, method)(url, **body).status_code == 403
        assert getattr(anon, method)(url, **body).status_code == 401
        assert getattr(linked, method)(url, **body).status_code == 403


def test_the_bot_can_ask_for_jobs_by_id(linked, bot, login, db):
    user_id = only_link(db).user_id
    now = datetime.now(UTC)
    jobs = [
        HoyolabJob(
            user_id=user_id,
            kind="redeem",
            source="discord",
            code=f"CODE{number:02}",
            state="done",
            result="ok",
            created_at=now - timedelta(minutes=number),
        )
        for number in range(30)
    ]
    db.add_all(jobs)
    db.commit()
    login("member", "other").post(f"{URL}/link", json=form())
    foreign = db.scalar(select(HoyolabJob.id).where(HoyolabJob.user_id != user_id))
    oldest, newest = str(jobs[-1].id), str(jobs[0].id)
    shown = bot.get(on_discord("member")).json()["link"]["jobs"]
    assert oldest not in [job["id"] for job in shown]
    wanted = [oldest, str(foreign), newest, str(uuid.uuid4()), oldest]
    answer = bot.get(on_discord("member", "/jobs"), params={"ids": wanted}).json()
    assert [job["id"] for job in answer["jobs"]] == [oldest, newest]
    assert answer["jobs"][1] == next(job for job in shown if job["id"] == newest)
    for name in ("nobody", "stranger"):
        found = bot.get(on_discord(name, "/jobs"), params={"ids": wanted}).json()
        assert found == {"jobs": []}
    too_many = {"ids": [str(uuid.uuid4()) for _ in range(51)]}
    assert bot.get(on_discord("member", "/jobs"), params=too_many).status_code == 422
    assert bot.get(on_discord("member", "/jobs")).status_code == 422


def test_lookups_are_limited_per_person_with_a_ceiling_for_the_key(linked, bot, monkeypatch):
    monkeypatch.setattr(hoyolab_links, "BOT_LOOKUPS_PER_MINUTE", 3)
    monkeypatch.setattr(hoyolab_links, "BOT_REQUESTS_PER_MINUTE", 8)
    assert [bot.get(on_discord("member")).status_code for _ in range(4)] == [200] * 3 + [429]
    assert [bot.get(on_discord("other")).status_code for _ in range(4)] == [200] * 3 + [429]
    assert bot.get(f"{URL}/notices").status_code == 429
    read_limiter.reset()
    assert bot.get(on_discord("member")).status_code == 200


def test_unlinking_from_discord_counts_as_an_action(linked, bot, monkeypatch):
    monkeypatch.setattr(hoyolab_links, "BOT_ACTIONS_PER_MINUTE", 2)
    answers = [bot.post(on_discord("member", "/unlink")).status_code for _ in range(3)]
    assert answers == [200, 200, 429]
    assert bot.post(on_discord("other", "/unlink")).status_code == 200


@pytest.mark.parametrize("status", ["no_cookies", "captcha", "linked_elsewhere"])
def test_a_link_without_an_account_has_one_problem_for_the_whole_link(linked, db, status):
    settle_verification(db, game_uid=None, checkin_status=status, redeem_status=status)
    (problem,) = linked.get(URL).json()["link"]["problems"]
    assert (problem["feature"], problem["status"]) == ("link", status)
    assert "for codes" not in problem["text"]


def test_missing_codes_cookies_are_no_problem_once_the_account_is_found(linked, db):
    settle_verification(db, redeem_status="no_cookies", has_redeem=False)
    assert linked.get(URL).json()["link"]["problems"] == []


def test_the_link_key_opens_nothing_else(bot):
    assert bot.get("/api/editor/naming-queue").status_code == 403
    assert bot.get(f"/api/editor/players/discord/{IDS['member']}").status_code == 403


def test_the_bot_sees_what_the_site_sees(linked, bot):
    assert bot.get(on_discord("member")).json() == {**linked.get(URL).json(), "discordLink": None}
    stranger = bot.get(on_discord("other")).json()
    assert stranger["available"] is True and stranger["link"] is None
    assert bot.get(on_discord("nobody")).json()["available"] is False
    assert reason(bot.post(on_discord("other", "/checkin"))) == (404, "not_linked")


@pytest.mark.parametrize("allowed", ["*", "", IDS["admin"]])
def test_the_answer_does_not_tell_whether_an_account_exists(member, bot, db, monkeypatch, allowed):
    monkeypatch.setattr(get_settings(), "hoyolab_allowed_discord_ids", allowed)
    assert db.scalar(select(User).where(User.discord_id == IDS["member"])) is not None
    assert db.scalar(select(User).where(User.discord_id == IDS["nobody"])) is None
    has_account = bot.get(on_discord("member"))
    has_none = bot.get(on_discord("nobody"))
    assert (has_account.status_code, has_none.status_code) == (200, 200)
    assert has_account.json() == has_none.json()
    assert has_none.json()["available"] is (allowed == "*")


def test_switches_change_one_at_a_time_and_plan_the_checkin(linked, bot, db):
    linked.post(f"{URL}/settings", json={"autoCheckin": False})
    shown = linked.post(f"{URL}/settings", json={"autoCheckin": True}).json()["link"]
    assert (shown["checkin"]["auto"], shown["redeem"]["auto"]) == (True, False)
    planned = datetime.fromisoformat(shown["checkin"]["nextAt"])
    assert planned > datetime.now(UTC)
    shown = bot.post(on_discord("member", "/settings"), json={"notify": "off"}).json()["link"]
    assert (shown["checkin"]["auto"], shown["notify"]) == (True, "off")
    assert datetime.fromisoformat(shown["checkin"]["nextAt"]) == planned
    shown = linked.post(f"{URL}/settings", json={"autoCheckin": False}).json()["link"]
    assert (shown["checkin"]["auto"], shown["checkin"]["nextAt"]) == (False, None)


def test_codes_need_their_cookies(linked, db):
    settle_verification(db, has_redeem=False, redeem_status="no_cookies")
    refused = linked.post(f"{URL}/settings", json={"autoRedeem": True})
    assert reason(refused) == (409, "missing_redeem_cookies")
    assert reason(linked.post(f"{URL}/redeem", json={})) == (409, "no_cookies")


def test_a_checkin_by_hand_is_queued_once(linked, bot, db):
    (job,) = linked.post(f"{URL}/checkin").json()["jobs"]
    assert (job["kind"], job["source"], job["state"]) == ("checkin", "site", "queued")
    assert bot.post(on_discord("member", "/checkin")).json()["jobs"] == [job]
    assert linked.get(URL).json()["link"]["manualRunsLeft"] == 2


def finish_jobs(db):
    for job in db.scalars(select(HoyolabJob).where(HoyolabJob.state == "queued")):
        job.state, job.result = "failed", "unknown"
    db.commit()


def test_three_requests_by_hand_a_day(linked, bot, db):
    for client, url in (
        (linked, f"{URL}/checkin"),
        (bot, on_discord("member", "/redeem")),
        (bot, on_discord("member", "/checkin")),
    ):
        assert client.post(url, json={"code": "PLANET"}).status_code == 200
        finish_jobs(db)
    assert reason(linked.post(f"{URL}/checkin")) == (429, "daily_limit")
    assert linked.get(URL).json()["link"]["manualRunsLeft"] == 0
    only_usage(db).day -= timedelta(days=1)
    db.commit()
    assert linked.post(f"{URL}/checkin").status_code == 200


def test_a_request_is_refused_while_something_is_in_the_way(linked, db):
    now = datetime.now(UTC)
    cases = [
        ({"checkin_status": "pending"}, (409, "not_ready")),
        ({"checkin_status": "captcha"}, (409, "captcha")),
        ({"checkin_status": "cookies_rejected"}, (409, "cookies_rejected")),
        ({"paused_until": now + timedelta(hours=1)}, (409, "waiting")),
        (
            {"paused_until": None, "last_checkin_day": hoyolab_schedule.day_of(now)},
            (409, "already_done"),
        ),
    ]
    for columns, expected in cases:
        settle_verification(db, **columns)
        assert reason(linked.post(f"{URL}/checkin")) == expected
    settle_verification(db, last_checkin_day=None)
    db.add(HoyolabWorker(id=1, paused_until=now + timedelta(hours=1), heartbeat_at=now))
    db.commit()
    assert reason(linked.post(f"{URL}/checkin")) == (503, "all_paused")
    worker = linked.get(URL).json()["worker"]
    assert worker["online"] is True and worker["pausedUntil"] is not None
    assert count(db, HoyolabJob) == 1


def test_redeeming_everything_queues_each_open_code(linked, db):
    rows = [
        {"code": "PLANET", "state": "official"},
        {"code": "CHECKED", "state": "reported", "verified": "2026-12-20"},
        {"code": "RUMOR", "state": "reported"},
        {"code": "DONE", "state": "official"},
        {"code": "SPENT", "state": "official"},
    ]
    table = {"sections": [{"id": "codes", "rows": rows}]}
    db.add(Dataset(key="redeem-codes", data=table))
    db.add(HoyolabWorker(id=1, retired_codes={"SPENT": "2026-12-26"}))
    user_id = only_link(db).user_id
    db.add(HoyolabRedemption(user_id=user_id, code="DONE", outcome="already_done"))
    db.commit()
    jobs = linked.post(f"{URL}/redeem", json={}).json()["jobs"]
    assert {job["code"] for job in jobs} == {"PLANET", "CHECKED"}
    finish_jobs(db)
    for code in ("done", "SPENT"):
        refused = linked.post(f"{URL}/redeem", json={"code": code})
        assert reason(refused) == (409, "nothing_to_try")
    assert reason(linked.post(f"{URL}/redeem", json={"code": "no way"})) == (422, "invalid_code")
    (job,) = linked.post(f"{URL}/redeem", json={"code": " rumor "}).json()["jobs"]
    assert job["code"] == "RUMOR"


def test_the_status_lists_the_newest_codes_only(linked, db):
    now, user_id = datetime.now(UTC), only_link(db).user_id
    for age in range(60):
        db.add(
            HoyolabRedemption(
                user_id=user_id,
                code=f"CODE{age:02}",
                outcome="ok",
                tried_at=now - timedelta(days=age),
            )
        )
    db.commit()
    shown = linked.get(URL).json()["link"]["redeem"]["codes"]
    assert [row["code"] for row in shown] == [f"CODE{age:02}" for age in range(50)]
    refused = linked.post(f"{URL}/redeem", json={"code": "CODE59"})
    assert reason(refused) == (409, "nothing_to_try")


def test_the_status_can_be_asked_for_far_more_often_than_the_page_does(linked, login):
    read_limiter.reset()
    answers = [linked.get(URL).status_code for _ in range(121)]
    assert answers == [200] * 120 + [429]
    assert login("member", "other").get(URL).status_code == 200


def test_resume_goes_on_after_a_captcha(linked, db):
    settle_verification(
        db, checkin_status="captcha", checkin_fails=2, checkin_unknowns=2, auto_checkin=True
    )
    shown = linked.get(URL).json()["link"]
    assert [problem["feature"] for problem in shown["problems"]] == ["checkin"]
    assert "captcha" in shown["problems"][0]["text"]
    shown = linked.post(f"{URL}/resume").json()["link"]
    assert (shown["checkin"]["status"], shown["problems"]) == ("active", [])
    assert datetime.fromisoformat(shown["checkin"]["nextAt"]) > datetime.now(UTC)
    link = only_link(db)
    assert (link.checkin_fails, link.checkin_unknowns) == (0, 0)
    assert reason(linked.post(f"{URL}/resume")) == (409, "nothing_paused")


def test_resume_does_not_shorten_a_wait(linked, db):
    wait = datetime.now(UTC) + timedelta(hours=20)
    settle_verification(db, checkin_status="captcha", paused_until=wait)
    assert linked.post(f"{URL}/resume").status_code == 200
    assert only_link(db).paused_until == wait


def test_resume_looks_for_the_account_again_when_there_was_none(linked, bot, db):
    settle_verification(db, game_uid=None, checkin_status="no_account", redeem_status="no_account")
    shown = bot.post(on_discord("member", "/resume")).json()["link"]
    assert (shown["checkin"]["status"], shown["redeem"]["status"]) == ("pending", "pending")
    assert [job["kind"] for job in shown["jobs"] if job["state"] == "queued"] == ["verify"]


def test_rejected_cookies_need_a_new_link(linked, db):
    settle_verification(db, checkin_status="cookies_rejected")
    assert reason(linked.post(f"{URL}/resume")) == (409, "relink_needed")


def test_notices_are_handed_over_once(linked, bot, db):
    user_id = only_link(db).user_id
    db.add(HoyolabNotice(user_id=user_id, kind="captcha", details={"feature": "checkin"}))
    db.commit()
    (notice,) = bot.get(f"{URL}/notices").json()["notices"]
    assert notice["discordId"] == IDS["member"]
    assert notice["text"].startswith("HoYoLAB asked for a captcha, so I stopped automatic")
    assert bot.get(f"{URL}/notices").json()["notices"] == [notice]
    body = {"ids": [notice["id"]]}
    assert bot.post(f"{URL}/notices/delivered", json=body).json() == {"delivered": 1}
    assert bot.post(f"{URL}/notices/delivered", json=body).json() == {"delivered": 0}
    assert bot.get(f"{URL}/notices").json() == {"notices": []}


def test_notices_wait_for_people_who_are_not_on_the_list(linked, bot, db, monkeypatch):
    db.add(HoyolabNotice(user_id=only_link(db).user_id, kind="captcha"))
    db.commit()
    monkeypatch.setattr(get_settings(), "hoyolab_allowed_discord_ids", IDS["other"])
    assert bot.get(f"{URL}/notices").json() == {"notices": []}
    monkeypatch.setattr(get_settings(), "hoyolab_allowed_discord_ids", "*")
    assert len(bot.get(f"{URL}/notices").json()["notices"]) == 1
    monkeypatch.setattr(get_settings(), "hoyolab_enabled", False)
    assert bot.get(f"{URL}/notices").json() == {"notices": []}


def test_every_route_is_described():
    assert len(routes.router.routes) == 17
    assert all(route.description for route in routes.router.routes)


def test_a_key_with_the_scope_can_be_made(db):
    user, key = auth_service.create_bot(db, "links", "member", (SCOPE_HOYOLAB,))
    assert SCOPE_HOYOLAB == "hoyolab:link" and SCOPE_HOYOLAB not in ALL_SCOPES
    assert auth_service.api_key_for(db, key).scopes == ["hoyolab:link"]
    assert db.get(User, user.id).is_bot


def test_the_whole_answer_is_plain_json(linked):
    body = linked.get(URL).json()
    assert json.loads(json.dumps(body)) == body
    assert set(body) == {"available", "consentVersion", "worker", "link"}
