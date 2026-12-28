import asyncio
import json
import logging
import random
from datetime import UTC, datetime, timedelta

import pytest
from pydantic import SecretStr
from sqlalchemy import func, select

from app.config import Settings, get_settings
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
from app.services import (
    hoyolab_budget,
    hoyolab_cleanup,
    hoyolab_client,
    hoyolab_links,
    hoyolab_notices,
    hoyolab_outcomes,
    hoyolab_schedule,
    hoyolab_vault,
    hoyolab_worker,
)
from app.services.hoyolab_cookies import parse_cookies
from app.services.hoyolab_states import FeatureStatus, JobSource, Notify
from app.services.hoyolab_worker import Worker
from tests.hoyolab_server import (
    ACCOUNTS,
    NO_RISK,
    PLANET_ACCOUNT,
    REDEEM,
    SIGN,
    STATUS,
    FakeHoyolab,
    already_signed,
    answer,
    status,
)

SENTINEL = "sentinel-cookie-value"
CHECKIN_COOKIES = {"ltuid_v2": "4000001", "ltoken_v2": SENTINEL, "ltmid_v2": "mid_hy"}
REDEEM_COOKIES = {
    "account_id_v2": "4000001",
    "cookie_token_v2": SENTINEL,
    "account_mid_v2": "mid_hy",
}
START = datetime(2026, 12, 27, 18, 0, tzinfo=UTC)
TODAY = hoyolab_schedule.day_of(START)
DAY = timedelta(days=1)
HOUR = timedelta(hours=1)
LATE = START + 19 * HOUR


class FakeClock:
    def __init__(self):
        self.time = START
        self.stopping = False

    def now(self):
        return self.time

    async def sleep(self, seconds):
        self.time += timedelta(seconds=seconds)
        await asyncio.sleep(0)


class FrozenTime:
    def __init__(self, clock):
        self.clock = clock

    def now(self, _zone):
        return self.clock.now()


class World:
    def __init__(self, db, sessions, monkeypatch):
        self.db = db
        self.sessions = sessions
        self.monkeypatch = monkeypatch
        self.clock = FakeClock()
        self.server = FakeHoyolab()
        self.alerts = []
        self.times = []
        self.added = 0
        self.server.on_request = lambda _path: self.times.append(self.clock.now())
        self.worker = self.new_worker()

    def new_worker(self):
        return Worker(self.sessions, self.clock, random.Random(7), self.alerts.append)

    def add(self, name="player", *, redeem=True, **columns):
        user = User(username=name, discord_id=f"id-{name}")
        self.db.add(user)
        self.db.flush()
        cookies = parse_cookies({**CHECKIN_COOKIES, **(REDEEM_COOKIES if redeem else {})})
        sealed = hoyolab_vault.seal(user.id, cookies)
        self.added += 1
        link = {
            "game_uid": str(1700000100 + self.added),
            "region": "prod_test",
            "checkin_status": "active",
            "redeem_status": "active",
            "has_redeem": redeem,
            "consent_version": 1,
            "consented_at": START,
            **columns,
        }
        self.db.add(
            HoyolabLink(
                user_id=user.id,
                key_id=sealed.key_id,
                secret=sealed.secret,
                **link,
            )
        )
        self.db.commit()
        return user.id

    def spend(self, user_id, **counts):
        self.db.add(HoyolabUsage(user_id=user_id, day=TODAY, **counts))
        self.db.commit()

    def usage(self, user_id):
        return self.db.get(HoyolabUsage, user_id, populate_existing=True)

    def paste_again(self, user_id, consent_version=1, notify=Notify.PROBLEMS):
        with self.sessions.begin() as session:
            hoyolab_links.link_account(
                session,
                session.get(User, user_id),
                parse_cookies({**CHECKIN_COOKIES, **REDEEM_COOKIES}),
                auto_checkin=True,
                auto_redeem=False,
                notify=notify,
                agreed_version=consent_version,
            )
        self.refresh()

    def ask(self, user_id, kind="checkin", source="site", code=None, **columns):
        job = HoyolabJob(
            user_id=user_id,
            kind=kind,
            source=source,
            code=code,
            created_at=self.clock.now(),
            **columns,
        )
        self.db.add(job)
        self.db.commit()
        return job.id

    def codes(self, *rows):
        table = {"sections": [{"id": "codes", "rows": list(rows)}]}
        self.db.merge(Dataset(key="redeem-codes", data=table))
        self.db.commit()

    def refresh(self):
        self.db.rollback()
        self.db.expire_all()

    def drain(self, worker=None):
        worker = worker or self.worker

        async def until_idle():
            for _ in range(200):
                if not await worker.tick():
                    return
            raise AssertionError("the worker never went idle")

        self.server.run(self.monkeypatch, until_idle)
        self.refresh()

    def run_for(self, length, step=None):
        step = step or (60 if length <= 2 * HOUR else 1200)
        end = self.clock.now() + length

        async def until_end():
            while self.clock.now() < end:
                if not await self.worker.tick():
                    await self.clock.sleep(step)

        self.server.run(self.monkeypatch, until_end)
        self.refresh()

    def link(self, user_id):
        return self.db.get(HoyolabLink, user_id, populate_existing=True)

    def job(self, job_id):
        return self.db.get(HoyolabJob, job_id, populate_existing=True)

    def results(self):
        return list(self.db.scalars(select(HoyolabJob.result).order_by(HoyolabJob.finished_at)))

    def notices(self):
        rows = self.db.scalars(select(HoyolabNotice).order_by(HoyolabNotice.created_at))
        return [(row.kind, row.details.get("feature")) for row in rows]

    def tried(self, user_id, code):
        return self.db.get(HoyolabRedemption, (user_id, code), populate_existing=True)

    def gaps(self):
        pairs = zip(self.times, self.times[1:], strict=False)
        return [later - earlier for earlier, later in pairs]


@pytest.fixture()
def world(db, session_factory, monkeypatch):
    public, private = hoyolab_vault.new_keys()
    settings = get_settings()
    monkeypatch.setattr(settings, "hoyolab_enabled", True)
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", "*")
    monkeypatch.setattr(settings, "hoyolab_public_key", public)
    monkeypatch.setattr(settings, "hoyolab_private_keys", SecretStr(private))
    monkeypatch.setattr(hoyolab_client, "REQUEST_TIMEOUT_SECONDS", 0.3)
    world = World(db, session_factory, monkeypatch)
    monkeypatch.setattr(hoyolab_links, "datetime", FrozenTime(world.clock))
    return world


def official(code, **more):
    return {"code": code, "state": "official", **more}


def found(*uids):
    return answer({"list": [{**PLANET_ACCOUNT, "game_uid": uid} for uid in uids]})


def signs_in(server, times=1):
    for _ in range(times):
        server.reply(SIGN, answer(NO_RISK))
        server.reply(STATUS, status(True))


def test_a_new_link_is_verified_and_its_first_checkin_planned(world):
    user = world.add(
        game_uid=None, checkin_status="pending", redeem_status="pending", auto_checkin=True
    )
    job = world.ask(user, "verify")
    world.server.reply(ACCOUNTS, answer({"list": [PLANET_ACCOUNT]}))
    world.drain()
    link = world.link(user)
    assert (link.game_uid, link.region) == ("1700000001", "prod_test")
    assert (link.checkin_status, link.redeem_status) == ("active", "active")
    assert world.job(job).state == "done"
    assert link.next_checkin_at > world.clock.now()
    assert hoyolab_schedule.day_of(link.next_checkin_at) == TODAY


def test_a_link_without_redeem_cookies_only_checks_in(world):
    user = world.add(game_uid=None, redeem=False, checkin_status="pending")
    world.ask(user, "verify")
    world.server.reply(ACCOUNTS, answer({"list": [PLANET_ACCOUNT]}))
    world.drain()
    link = world.link(user)
    assert (link.checkin_status, link.redeem_status) == ("active", "no_cookies")


def test_an_automatic_checkin_runs_once_a_day(world):
    user = world.add(auto_checkin=True, next_checkin_at=START, notify="all")
    signs_in(world.server, 3)
    world.run_for(2 * DAY + 14 * HOUR)
    assert world.server.paths() == [SIGN, STATUS] * 3
    assert {request.cookies["ltoken_v2"] for request in world.server.seen} == {SENTINEL}
    assert world.notices() == [("checkin_result", None)] * 3
    days = {hoyolab_schedule.day_of(moment) for moment in world.times}
    assert days == {TODAY, TODAY + DAY, TODAY + 2 * DAY}
    assert world.link(user).last_checkin_day == TODAY + 2 * DAY


def test_already_checked_in_counts_as_done(world):
    user = world.add()
    job = world.ask(user)
    world.server.reply(SIGN, answer(retcode=-5003))
    world.drain()
    assert (world.job(job).state, world.job(job).result) == ("done", "already_done")
    assert world.link(user).last_checkin_day == TODAY
    again = world.ask(user)
    world.drain()
    assert world.job(again).result == "already_done"
    assert world.server.paths() == [SIGN]


def test_without_the_status_a_checkin_is_one_request_with_the_same_result(world):
    allow(world, checkin_skip_status=True)
    fresh, signed = (
        world.add(name, auto_checkin=True, next_checkin_at=START, notify="all", checkin_unknowns=2)
        for name in ("fresh", "signed")
    )
    world.server.reply(SIGN, answer(NO_RISK), already_signed())
    world.run_for(HOUR)
    assert world.server.paths() == [SIGN, SIGN]
    assert sorted(world.results()) == ["already_done", "ok"]
    assert world.notices() == [("checkin_result", None)] * 2
    for user in (fresh, signed):
        link = world.link(user)
        assert (link.last_checkin_day, link.checkin_unknowns) == (TODAY, 0)
        assert hoyolab_schedule.day_of(link.next_checkin_at) == TODAY + DAY
        assert world.usage(user).calls_today == 1
    row = world.db.get(HoyolabWorker, 1, populate_existing=True)
    assert (row.calls_today, row.checkin_calls_today) == (2, 2)


def test_without_the_status_a_second_try_still_reads_it_first(world):
    allow(world, checkin_skip_status=True)
    user = world.add(auto_checkin=True, next_checkin_at=START)
    world.server.reply(SIGN, "drop", answer(NO_RISK))
    world.server.reply(STATUS, status(False), status(True))
    world.run_for(2 * HOUR)
    assert world.server.paths() == [SIGN, STATUS, SIGN, STATUS]
    assert world.link(user).last_checkin_day == TODAY


def test_without_the_status_an_unclear_claim_is_confirmed_while_there_is_room(world):
    allow(world, checkin_skip_status=True, requests_per_day=3, verify_share=0.0)
    for name in ("first", "second"):
        world.ask(world.add(name))
    world.server.reply(SIGN, answer({}), answer(NO_RISK))
    world.server.reply(STATUS, status(True))
    world.drain()
    assert world.server.paths() == [SIGN, STATUS, SIGN]
    assert world.results() == ["ok", "ok"]


@pytest.mark.parametrize(("total", "for_links"), [(1, 0.0), (2, 0.5)])
def test_an_unclear_claim_without_room_to_confirm_it_is_not_done(world, total, for_links):
    allow(world, checkin_skip_status=True, requests_per_day=total, verify_share=for_links)
    user = world.add(auto_checkin=True, next_checkin_at=START)
    world.server.reply(SIGN, answer({}), already_signed())
    world.run_for(HOUR)
    assert world.server.paths() == [SIGN]
    link = world.link(user)
    assert (link.last_checkin_day, link.checkin_skipped_day) == (None, TODAY)
    assert world.results() == ["shared_limit"]
    assert world.notices() == [("checkin_skipped", None)]
    world.run_for(24 * HOUR)
    assert world.server.paths() == [SIGN, SIGN]
    assert world.link(user).last_checkin_day == TODAY + DAY


@pytest.mark.parametrize(
    ("claim", "result", "last_day"), [(NO_RISK, "ok", TODAY), ({}, "daily_limit", None)]
)
@pytest.mark.parametrize("by_hand", [False, True])
def test_the_last_request_of_an_account_only_counts_with_a_clear_answer(
    world, by_hand, claim, result, last_day
):
    allow(world, checkin_skip_status=True)
    user = world.add(auto_checkin=not by_hand, next_checkin_at=START)
    world.spend(user, calls_today=39)
    if by_hand:
        world.ask(user)
    world.server.reply(SIGN, answer(claim))
    world.run_for(HOUR)
    assert world.server.paths() == [SIGN]
    assert world.results() == [result]
    assert world.link(user).last_checkin_day == last_day


def test_an_already_claimed_code_counts_as_done(world):
    user = world.add(checkin_fails=2, redeem_fails=2)
    job = world.ask(user, "redeem", code="PLANET")
    world.server.reply(REDEEM, answer(retcode=-2017))
    world.drain()
    assert world.job(job).state == "done"
    assert world.tried(user, "PLANET").outcome == "already_done"
    assert (world.link(user).redeem_fails, world.link(user).checkin_fails) == (0, 2)


@pytest.mark.parametrize(
    ("reply", "result"),
    [
        (answer(retcode=-100), "cookies_rejected"),
        (answer({**NO_RISK, "risk_code": 5001}), "captcha"),
        (answer(retcode=1034), "captcha"),
        (answer(retcode=-10002), "no_account"),
    ],
)
def test_a_refused_checkin_pauses_only_checkin_and_tells_the_player_once(world, reply, result):
    user = world.add(auto_checkin=True, auto_redeem=True, next_checkin_at=START)
    world.codes(official("PLANET"))
    world.server.reply(SIGN, reply)
    world.server.reply(REDEEM, answer({"msg": "ok"}))
    world.run_for(3 * DAY)
    link = world.link(user)
    assert (link.checkin_status, link.redeem_status) == (result, "active")
    assert world.notices() == [(result, "checkin")]
    assert sorted(world.server.paths()) == sorted([SIGN, REDEEM])


@pytest.mark.parametrize(
    ("retcode", "result"), [(-1071, "cookies_rejected"), (10035, "captcha"), (-1073, "no_account")]
)
def test_a_refused_code_pauses_only_codes(world, retcode, result):
    user = world.add(auto_checkin=True, auto_redeem=True, next_checkin_at=START)
    world.codes(official("PLANET"), official("SECOND"))
    signs_in(world.server)
    world.server.reply(REDEEM, answer(retcode=retcode))
    world.run_for(HOUR)
    link = world.link(user)
    assert (link.checkin_status, link.redeem_status) == ("active", result)
    assert world.server.paths().count(REDEEM) == 1
    assert world.notices() == [(result, "redeem")]
    assert "paused" in world.results()


def test_the_captcha_message_is_the_agreed_one():
    assert hoyolab_notices.text("captcha", {"feature": "checkin"}) == (
        "HoYoLAB asked for a captcha, so I stopped automatic check-in for your account. "
        "Check in once yourself on HoYoLAB, then press Resume in `/hoyolab status`."
    )


NEW = {"game_uid": None, "checkin_status": "pending", "redeem_status": "pending"}


def seen_by(world, user_id):
    world.refresh()
    return hoyolab_links.status(world.db, world.db.get(User, user_id))["link"]


@pytest.mark.parametrize("same_top_account", [True, False])
def test_a_verified_account_stays_with_the_first_link(world, same_top_account):
    first = world.add("first", game_uid="1700000001", auto_checkin=True)
    second = world.add("second", **NEW, auto_checkin=True)
    job = world.ask(second, "verify")
    before = world.link(first).updated_at
    uids = ["1700000001"] if same_top_account else ["1700000009", "1700000001"]
    world.server.reply(ACCOUNTS, found(*uids))
    world.drain()
    assert (world.job(job).state, world.job(job).result) == ("failed", "linked_elsewhere")
    refused = world.link(second)
    assert (refused.secret, refused.key_id, refused.game_uid) == (b"", "", None)
    assert (refused.auto_checkin, refused.has_redeem) == (False, False)
    kept = world.link(first)
    assert (kept.game_uid, kept.checkin_status, kept.updated_at) == ("1700000001", "active", before)
    assert world.notices() == [("linked_elsewhere", "link")]
    shown = seen_by(world, second)
    assert [(each["feature"], each["status"]) for each in shown["problems"]] == [
        ("link", "linked_elsewhere")
    ]
    with pytest.raises(hoyolab_links.HoyolabRefusal) as refusal:
        hoyolab_links.resume(world.db, world.db.get(User, second), JobSource.SITE)
    assert refusal.value.reason == "relink_needed"


def test_a_refused_second_link_is_gone_after_a_week_and_can_be_replaced(world):
    world.add("first", game_uid="1700000001")
    second, third = world.add("second", **NEW), world.add("third", **NEW)
    for user in (second, third):
        world.ask(user, "verify")
        world.server.reply(ACCOUNTS, found("1700000001"))
        world.drain()
    world.paste_again(third)
    world.server.reply(ACCOUNTS, found("1700000003"))
    world.drain()
    assert world.link(third).game_uid == "1700000003"
    world.run_for(6 * DAY)
    assert world.link(second) is not None
    world.run_for(DAY + 2 * HOUR)
    assert world.link(second) is None
    assert world.link(third) is not None


@pytest.mark.parametrize("reply", [answer(retcode=-100), found()])
def test_cookies_that_prove_nothing_reveal_and_change_nothing(world, reply):
    world.add("holder", game_uid="1700000001")
    guesser = world.add("guesser", **NEW)
    world.ask(guesser, "verify")
    world.server.reply(ACCOUNTS, reply)
    world.drain()
    assert world.link(guesser).checkin_status in ("cookies_rejected", "no_account")
    assert "linked_elsewhere" not in world.results()


def test_two_verifications_finishing_together_leave_one_link(world, monkeypatch):
    first, second = world.add("first", **NEW), world.add("second", **NEW)
    job = world.ask(second, "verify")

    def other_one_finishes(_path):
        with world.sessions.begin() as session:
            session.get(HoyolabLink, first).game_uid = "1700000001"

    real = hoyolab_outcomes.select
    monkeypatch.setattr(
        hoyolab_outcomes,
        "select",
        lambda *columns: real(*columns).where(HoyolabLink.game_uid != "1700000001")
        if columns == (HoyolabLink.user_id,)
        else real(*columns),
    )
    world.server.on_request = other_one_finishes
    world.server.reply(ACCOUNTS, found("1700000001"))
    world.drain()
    assert world.link(first).game_uid == "1700000001"
    assert (world.link(second).game_uid, world.link(second).secret) == (None, b"")
    assert world.job(job).result == "linked_elsewhere"


def test_the_same_person_can_link_the_same_account_again(world):
    user = world.add(game_uid="1700000001")
    world.paste_again(user)
    assert world.link(user).game_uid is None
    world.server.reply(ACCOUNTS, found("1700000001"))
    world.drain()
    assert (world.link(user).game_uid, world.link(user).checkin_status) == ("1700000001", "active")


def test_new_terms_stop_everything_and_ask_once(world, monkeypatch):
    ready = world.add("ready", auto_checkin=True, auto_redeem=True, next_checkin_at=START)
    fresh = world.add("fresh", **NEW)
    world.codes(official("PLANET"))
    waiting = [world.ask(ready), world.ask(fresh, "verify")]
    monkeypatch.setattr(hoyolab_links, "CONSENT_VERSION", 2)
    assert seen_by(world, ready)["checkin"]["status"] == "consent_outdated"
    world.run_for(2 * DAY)
    assert world.server.seen == []
    assert [world.job(job).result for job in waiting] == ["paused"] * 2
    assert world.notices() == [("consent_outdated", "link")] * 2
    shown = seen_by(world, ready)
    assert (shown["checkin"]["status"], shown["redeem"]["status"]) == ("consent_outdated",) * 2
    assert [(each["feature"], each["status"]) for each in shown["problems"]] == [
        ("link", "consent_outdated")
    ]
    assert "review them and link again" in shown["problems"][0]["text"]
    player = world.db.get(User, ready)
    for ask in (hoyolab_links.resume, hoyolab_links.request_checkin):
        with pytest.raises(hoyolab_links.HoyolabRefusal) as refusal:
            ask(world.db, player, JobSource.SITE)
        assert refusal.value.reason in ("relink_needed", "consent_outdated")
        world.refresh()
    world.paste_again(ready, consent_version=2)
    world.server.reply(ACCOUNTS, found("1700000001"))
    world.drain()
    assert world.link(ready).checkin_status == "active"
    world.ask(ready)
    signs_in(world.server)
    world.drain()
    assert world.link(ready).last_checkin_day == hoyolab_schedule.day_of(world.clock.now())


def test_new_terms_for_discord_leave_links_from_the_site_alone(world, monkeypatch):
    here = world.add("here", redeem=False, source="discord")
    there = world.add("there")
    monkeypatch.setattr(hoyolab_links, "DISCORD_CONSENT_VERSION", 2)
    world.run_for(DAY)
    statuses = [world.link(user).checkin_status for user in (here, there)]
    assert statuses == [FeatureStatus.CONSENT_OUTDATED, FeatureStatus.ACTIVE]
    assert world.notices() == [("consent_outdated", "link")]


def test_new_terms_stop_a_job_before_the_link_is_marked(world, monkeypatch):
    user = world.add()
    monkeypatch.setattr(hoyolab_links, "CONSENT_VERSION", 2)
    world.worker._planned_at = START
    job = world.ask(user)
    world.drain()
    assert world.link(user).checkin_status == FeatureStatus.ACTIVE
    assert (world.server.seen, world.job(job).result) == ([], "paused")


def test_a_refused_verification_puts_the_whole_link_on_hold(world):
    user = world.add(game_uid=None, checkin_status="pending", redeem_status="pending")
    world.ask(user, "verify")
    world.server.reply(ACCOUNTS, answer(retcode=-100))
    world.drain()
    assert world.link(user).checkin_status == world.link(user).redeem_status == "cookies_rejected"
    assert world.notices() == [("cookies_rejected", "link")]


def test_a_verification_without_an_answer_is_tried_twice_and_then_reported(world):
    user = world.add(game_uid=None, checkin_status="pending", redeem_status="pending")
    world.ask(user, "verify")
    world.server.reply(ACCOUNTS, "hang", "drop")
    world.run_for(HOUR)
    assert world.results() == ["timeout", "unavailable"]
    assert world.link(user).checkin_status == "pending"
    assert [kind for kind, _feature in world.notices()] == ["unreachable"]


def test_too_frequent_backs_off_longer_each_time_and_then_pauses(world):
    world.clock.time = LATE
    user = world.add(auto_checkin=True, next_checkin_at=LATE)
    world.server.reply(SIGN, *[answer(retcode=-110)] * 4)
    world.server.reply(STATUS, *[answer(retcode=-110)] * 4)
    world.run_for(4 * DAY)
    assert len(world.times) == 4
    for gap, wanted in zip(world.gaps(), [HOUR, 6 * HOUR, 24 * HOUR], strict=True):
        assert wanted <= gap < wanted + timedelta(minutes=22)
    assert world.link(user).checkin_status == "too_frequent"
    assert world.notices() == [("too_frequent", "checkin")]


def test_a_back_off_holds_every_request_of_that_account_only(world):
    slowed, other = world.add("slowed"), world.add("other")
    world.server.reply(REDEEM, answer(retcode=1028))
    world.ask(slowed, "redeem", code="PLANET")
    world.drain()
    held, free = world.ask(slowed), world.ask(other)
    signs_in(world.server)
    world.drain()
    assert (world.job(held).result, world.job(free).result) == ("paused", "ok")


def test_too_frequent_codes_back_off_and_then_pause(world):
    world.clock.time = LATE
    user = world.add(auto_redeem=True)
    world.codes(official("PLANET"), official("SECOND"))
    world.server.reply(REDEEM, *[answer(retcode=-500004)] * 4)
    world.run_for(4 * DAY)
    assert world.server.paths() == [REDEEM] * 4
    assert world.link(user).redeem_status == "too_frequent"
    assert world.notices() == [("too_frequent", "redeem")]


def test_after_a_timeout_the_status_is_read_first(world):
    world.add(auto_checkin=True, next_checkin_at=START)
    world.server.reply(STATUS, status(True))
    world.server.reply(SIGN, "hang")
    world.run_for(12 * HOUR)
    assert world.server.paths() == [SIGN, STATUS]
    assert world.results() == ["timeout", "already_done"]
    assert world.times[1] - world.times[0] >= HOUR


@pytest.mark.parametrize("reply", ["hang", answer(retcode=-1)])
def test_an_unreachable_site_gets_one_more_try_that_day(world, reply):
    user = world.add(auto_checkin=True, next_checkin_at=START)
    world.server.reply(SIGN, reply)
    world.server.reply(STATUS, reply)
    world.run_for(12 * HOUR)
    assert world.server.paths() == [SIGN, STATUS]
    by_hand = world.ask(user)
    world.drain()
    assert world.job(by_hand).result == "daily_limit"
    assert len(world.server.seen) == 2
    link = world.link(user)
    assert link.checkin_status == "active"
    assert hoyolab_schedule.day_of(link.next_checkin_at) == TODAY + DAY


def test_a_code_that_times_out_is_tried_once_more_that_day(world):
    world.add(auto_redeem=True)
    world.codes(official("PLANET"))
    world.server.reply(REDEEM, "hang", "hang", answer(retcode=-2017))
    world.run_for(20 * HOUR)
    assert world.server.paths() == [REDEEM] * 2
    world.run_for(12 * HOUR)
    assert world.results() == ["timeout", "timeout", "already_done"]


@pytest.mark.parametrize("path", [SIGN, REDEEM])
def test_three_unknown_answers_pause_and_log_only_the_number(world, path, caplog):
    caplog.set_level(logging.INFO)
    user = world.add(auto_checkin=path == SIGN, auto_redeem=path == REDEEM, next_checkin_at=START)
    world.codes(official("PLANET"))
    world.server.reply(path, *[answer(retcode=-987654, message=SENTINEL)] * 3)
    world.run_for(6 * DAY)
    assert world.server.paths() == [path] * 3
    feature = "checkin" if path == SIGN else "redeem"
    assert getattr(world.link(user), f"{feature}_status") == "unknown_answer"
    assert world.notices() == [("unknown_answer", feature)]
    assert "-987654" in caplog.text and SENTINEL not in caplog.text


def test_a_success_forgets_earlier_unknown_answers(world):
    user = world.add(auto_checkin=True, next_checkin_at=START, checkin_unknowns=2)
    signs_in(world.server)
    world.run_for(HOUR)
    assert world.link(user).checkin_unknowns == 0


def troubled(world, accounts, tried):
    users = [world.add(f"player{number}") for number in range(tried)]
    for user in users:
        world.ask(user)
    signs_in(world.server, tried - accounts)
    world.server.replies[SIGN][-1:] = [
        *world.server.replies[SIGN][-1:],
        *[answer(retcode=1034)] * accounts,
    ]
    world.drain()
    return users


def the_pause(world):
    row = world.db.get(HoyolabWorker, 1, populate_existing=True)
    return row.paused_until and row.paused_until - world.clock.now()


@pytest.mark.parametrize("skip_status", [False, True])
@pytest.mark.parametrize(
    ("accounts", "tried", "pauses"), [(3, 20, True), (3, 30, True), (3, 31, False), (2, 4, False)]
)
def test_captchas_pause_everyone_only_when_they_are_many_and_a_tenth(
    world, accounts, tried, pauses, skip_status
):
    allow(world, checkin_skip_status=skip_status)
    troubled(world, accounts, tried)
    assert (the_pause(world) is not None) is pauses
    assert len(world.alerts) == int(pauses)


@pytest.mark.parametrize("retcode", [1034, -110])
def test_a_pause_lasts_two_hours_and_then_everyone_goes_on(world, retcode):
    users = [world.add(f"player{number}") for number in range(5)]
    for user in users[:4]:
        world.ask(user)
    world.server.reply(SIGN, *[answer(retcode=retcode)] * 3)
    world.drain()
    assert len(world.server.seen) == 3
    assert timedelta(minutes=119) < the_pause(world) <= 2 * HOUR
    assert world.db.get(HoyolabWorker, 1).pause_reason == "3 of 3 accounts were stopped"
    assert len(world.alerts) == 1 and "paused for 2 hours" in world.alerts[0]["content"]
    world.ask(users[4])
    world.run_for(timedelta(minutes=110))
    assert len(world.server.seen) == 3
    signs_in(world.server, 2)
    world.run_for(HOUR)
    assert world.results().count("ok") == 2
    assert len(world.alerts) == 1


def test_captchas_after_a_pause_bring_longer_ones_up_to_a_day(world):
    for number in range(12):
        world.ask(world.add(f"player{number}"))
    world.server.reply(SIGN, *[answer(retcode=1034)] * 12)
    lengths = []
    for _ in range(5):
        world.drain()
        pause = the_pause(world)
        lengths.append(round(pause / HOUR))
        world.clock.time += pause
    assert lengths == [2, 4, 8, 16, 24]
    assert len(world.server.seen) == 3 + 4 * 2


def test_one_captcha_among_the_first_after_a_pause_is_not_enough(world):
    troubled(world, 3, 3)
    world.clock.time += the_pause(world)
    for number in range(5):
        world.ask(world.add(f"later{number}"))
    world.server.reply(SIGN, answer(retcode=1034))
    signs_in(world.server, 4)
    world.drain()
    assert the_pause(world) <= timedelta(0)
    assert world.results().count("ok") == 4
    assert world.db.get(HoyolabWorker, 1).pauses_in_a_row == 1


def test_a_quiet_hour_after_a_pause_starts_over_with_two_hours(world):
    troubled(world, 3, 3)
    world.clock.time += the_pause(world)
    for number in range(6):
        world.ask(world.add(f"later{number}"))
    signs_in(world.server, 7)
    world.drain()
    assert world.db.get(HoyolabWorker, 1).pauses_in_a_row == 1
    world.clock.time += HOUR
    world.ask(world.add("calm"))
    world.drain()
    assert world.db.get(HoyolabWorker, 1, populate_existing=True).pauses_in_a_row == 0


def test_two_captchas_long_after_a_pause_are_no_reason_for_another(world):
    troubled(world, 3, 3)
    world.clock.time += the_pause(world) + 26 * HOUR
    for number in range(2):
        world.ask(world.add(f"later{number}"))
    world.server.reply(SIGN, *[answer(retcode=1034)] * 2)
    world.drain()
    assert len(world.alerts) == 1
    assert world.db.get(HoyolabWorker, 1, populate_existing=True).pauses_in_a_row == 0


def test_trouble_spread_over_time_does_not_stop_everything(world):
    for number in range(3):
        world.ask(world.add(f"player{number}"))
        world.server.reply(SIGN, answer(retcode=1034))
        world.drain()
        world.clock.time += timedelta(minutes=31)
    assert len(world.server.seen) == 3
    assert the_pause(world) is None


def test_trouble_on_one_account_does_not_stop_everything(world):
    user = world.add()
    for _ in range(3):
        world.link(user).checkin_status = "active"
        world.link(user).checkin_tried_day = None
        world.db.commit()
        world.ask(user)
        world.server.reply(SIGN, answer(retcode=1034))
        world.drain()
    assert len(world.server.seen) == 3
    assert the_pause(world) is None


def ready_again(world, user):
    link, usage = world.link(user), world.usage(user)
    link.checkin_status, link.checkin_fails, link.paused_until = "active", 0, None
    link.checkin_tried_day = None
    if usage is not None:
        usage.calls_today = usage.troubles_today = 0
    world.db.commit()


def test_three_accounts_cannot_keep_everyone_waiting(world):
    world.drain()
    slowed = [world.add(f"slowed{number}") for number in range(3)]
    end = START + 3 * DAY
    paused, honest, tried_at = timedelta(0), 0, None
    while world.clock.now() < end:
        pause = the_pause(world)
        if pause and pause > timedelta(0):
            paused += pause
            world.clock.time += pause
            tried_at = None
        if tried_at is None or world.clock.now() - tried_at >= HOUR:
            tried_at = world.clock.now()
            for user in slowed:
                ready_again(world, user)
                world.ask(user)
            world.server.reply(SIGN, *[answer(retcode=-110)] * 3)
            world.drain()
        if (the_pause(world) or timedelta(0)) <= timedelta(0):
            honest += 1
            world.ask(world.add(f"honest{honest}"))
            signs_in(world.server)
            world.drain()
            world.clock.time += timedelta(minutes=10)
    assert 1 <= len(world.alerts) <= 3
    assert paused <= 6 * HOUR
    assert world.results().count("ok") == honest > 350


def test_linking_again_does_not_make_an_account_count_twice(world):
    users = troubled(world, 3, 3)
    pause = the_pause(world)
    for user in users:
        assert hoyolab_links.unlink(world.db, user)
        world.db.commit()
        world.paste_again(user)
    world.clock.time += pause
    world.server.reply(ACCOUNTS, *[answer(retcode=-110)] * 3)
    world.drain()
    assert world.server.paths().count(ACCOUNTS) == 3
    assert len(world.alerts) == 1 and the_pause(world) <= timedelta(0)


def test_an_account_counts_again_a_day_after_the_pause(world):
    users = troubled(world, 3, 3)
    world.clock.time += the_pause(world) + 25 * HOUR
    for user in users:
        ready_again(world, user)
        world.ask(user)
    world.server.reply(SIGN, *[answer(retcode=1034)] * 3)
    world.drain()
    assert len(world.alerts) == 2


def test_captchas_after_a_pause_also_have_to_be_a_share_of_the_accounts(world):
    allow(world, captcha_share=0.5)
    troubled(world, 3, 3)
    world.clock.time += the_pause(world)
    for number in range(5):
        world.ask(world.add(f"later{number}"))
    signs_in(world.server, 3)
    world.server.reply(SIGN, *[answer(retcode=1034)] * 2)
    world.drain()
    assert world.results().count("captcha") == 5
    assert len(world.alerts) == 1


def stopped_again(world, user, reply):
    before = len(world.server.seen)
    world.link(user).checkin_tried_day = None
    world.ask(user)
    world.server.reply(SIGN, reply)
    world.drain()
    assert len(world.server.seen) == before + 1
    return world.link(user)


def resumed(world, user):
    hoyolab_links.resume(world.db, world.db.get(User, user), JobSource.SITE)
    world.link(user).paused_until = None
    world.db.commit()


def test_the_third_stop_in_a_day_needs_a_new_link(world):
    user = world.add()
    assert stopped_again(world, user, answer(retcode=1034)).checkin_status == "captcha"
    resumed(world, user)
    stopped_again(world, user, answer(retcode=-110))
    world.link(user).paused_until = None
    world.db.commit()
    link = stopped_again(world, user, answer(retcode=1034))
    assert (link.checkin_status, link.redeem_status) == ("stopped_too_often",) * 2
    assert world.notices() == [("captcha", "checkin"), ("stopped_too_often", "link")]
    (problem,) = seen_by(world, user)["problems"]
    assert (problem["feature"], problem["status"]) == ("link", "stopped_too_often")
    assert "link again the next day" in problem["text"]
    with pytest.raises(hoyolab_links.HoyolabRefusal) as refusal:
        resumed(world, user)
    assert refusal.value.reason == "relink_needed"
    world.refresh()


def test_a_new_link_keeps_the_stops_of_the_day_and_the_next_day_starts_over(world):
    user = world.add()
    world.spend(user, troubles_today=3)
    hoyolab_links.unlink(world.db, user)
    world.db.commit()
    for day in range(2):
        world.paste_again(user)
        world.server.reply(ACCOUNTS, answer(retcode=1034))
        world.drain()
        wanted = "captcha" if day else "stopped_too_often"
        assert world.link(user).checkin_status == wanted
        world.clock.time += DAY


def test_trouble_is_remembered_over_a_restart(world):
    for number in range(2):
        world.ask(world.add(f"player{number}"))
        world.server.reply(SIGN, answer(retcode=1034))
    world.drain()
    world.ask(world.add("third"))
    world.server.reply(SIGN, answer(retcode=1034))
    restarted = world.new_worker()
    restarted.recover()
    world.drain(restarted)
    assert the_pause(world) is not None


@pytest.mark.parametrize("gap", [(4, 9), (2, 5)])
def test_requests_are_as_far_apart_as_the_setting_says(world, gap):
    allow(world, request_gap_min_seconds=gap[0], request_gap_max_seconds=gap[1])
    for number in range(6):
        world.ask(world.add(f"player{number}"))
    signs_in(world.server, 6)
    world.drain()
    gaps = [each.total_seconds() for each in world.gaps()]
    assert len(world.times) == 12
    assert world.times[0] - START >= timedelta(seconds=gap[0])
    assert all(gap[0] <= each <= gap[1] for each in gaps)
    assert len({round(each, 3) for each in gaps}) > 5


def test_codes_on_one_account_are_twenty_to_forty_seconds_apart(world):
    world.add(auto_redeem=True)
    world.codes(*[official(f"CODE{number}") for number in range(5)])
    world.server.reply(REDEEM, *[answer({"msg": "ok"})] * 5)
    world.run_for(timedelta(minutes=5), step=1)
    assert len(world.times) == 5
    assert all(20 <= gap.total_seconds() <= 50 for gap in world.gaps())


def test_ten_automatic_codes_a_day(world):
    user = world.add(auto_redeem=True)
    world.codes(*[official(f"CODE{number:02}") for number in range(13)])
    world.server.reply(REDEEM, *[answer({"msg": "ok"})] * 13)
    world.run_for(20 * HOUR)
    assert len(world.server.seen) == 10
    world.run_for(6 * HOUR)
    assert len({request.body["cdkey"] for request in world.server.seen}) == 13
    assert world.usage(user).codes_today == 3


def test_forty_requests_per_account_a_day(world):
    user = world.add(auto_checkin=True, next_checkin_at=START)
    world.spend(user, calls_today=39)
    by_hand = world.ask(user)
    world.drain()
    assert world.server.seen == []
    assert world.job(by_hand).result == "daily_limit"
    signs_in(world.server)
    world.run_for(12 * HOUR)
    assert world.server.seen == []
    world.run_for(12 * HOUR)
    assert len(world.server.seen) == 2
    assert world.link(user).last_checkin_day == TODAY + DAY


def test_unlinking_does_not_give_the_requests_of_the_day_back(world):
    user = world.add()
    world.spend(user, calls_today=39, codes_today=10)
    with world.sessions.begin() as session:
        hoyolab_links.unlink(session, user)
    world.paste_again(user)
    world.server.reply(ACCOUNTS, found("1700000001"))
    world.drain()
    link = world.link(user)
    link.auto_redeem = True
    world.codes(official("PLANET"))
    world.ask(user)
    world.run_for(HOUR)
    assert len(world.server.seen) == 1
    assert (world.usage(user).calls_today, world.usage(user).codes_today) == (40, 10)


def test_counts_are_deleted_once_their_day_is_over(world):
    user = world.add()
    world.spend(user, calls_today=5, manual_today=1, codes_today=2, links_today=1)
    world.drain()
    assert world.usage(user).calls_today == 5
    world.run_for(24 * HOUR)
    assert world.usage(user) is None


def spend_together(world, calls, **counts):
    world.db.merge(HoyolabWorker(id=1, calls_day=TODAY, calls_today=calls, **counts))
    world.db.commit()


def allow(world, **limits):
    for name, value in limits.items():
        world.monkeypatch.setattr(get_settings(), f"hoyolab_{name}", value)


def test_the_total_of_the_day_is_twenty_thousand_and_nothing_goes_over_it(world):
    assert Settings.model_fields["hoyolab_requests_per_day"].default == 20_000
    spend_together(world, 19_999)
    jobs = [world.ask(world.add(name, **NEW), "verify") for name in ("first", "second")]
    world.server.reply(ACCOUNTS, found("1700000001"), found("1700000002"))
    world.drain()
    assert len(world.server.seen) == 1
    assert sorted(world.job(job).state for job in jobs) == ["done", "queued"]
    world.run_for(24 * HOUR)
    assert len(world.server.seen) == 2
    assert world.db.get(HoyolabWorker, 1).calls_today == 1


def test_a_new_link_on_a_full_day_says_so_and_is_checked_after_the_reset(world):
    user = world.add(**NEW)
    job = world.ask(user, "verify")
    spend_together(world, 20_000)
    world.drain()
    reset = hoyolab_schedule.next_reset(START)
    assert world.server.seen == [] and world.notices() == []
    (shown,) = seen_by(world, user)["jobs"]
    assert (shown["state"], shown["result"]) == ("queued", "shared_limit")
    waits = world.job(job).not_before - reset
    assert timedelta(0) <= waits <= timedelta(minutes=10)
    world.server.reply(ACCOUNTS, found("1700000001"))
    world.run_for(reset - START + HOUR)
    assert world.link(user).checkin_status == "active"
    assert world.notices() == [("link_checked", None)]


def test_a_link_checked_right_away_sends_no_message(world):
    world.ask(world.add(**NEW), "verify")
    world.server.reply(ACCOUNTS, found("1700000001"))
    world.drain()
    assert world.notices() == []


def test_a_checkin_by_hand_on_a_full_day_blames_the_shared_limit(world):
    user = world.add()
    world.spend(user, manual_today=2)
    job = world.ask(user)
    spend_together(world, 20_000)
    world.drain()
    assert (world.job(job).state, world.job(job).result) == ("failed", "shared_limit")
    assert world.usage(user).manual_today == 1
    with pytest.raises(hoyolab_links.HoyolabRefusal) as refusal:
        hoyolab_links.request_checkin(world.db, world.db.get(User, user), JobSource.SITE)
    assert refusal.value.reason == "shared_limit"


def test_codes_leave_enough_for_every_checkin_of_the_day(world):
    allow(world, requests_per_day=20, checkin_share=0.0, verify_share=0.0)
    late = [
        world.add(f"player{number}", auto_checkin=True, next_checkin_at=START + 3 * HOUR)
        for number in range(6)
    ]
    world.add("codes", auto_redeem=True)
    world.codes(*[official(f"CODE{number:02}") for number in range(10)])
    world.server.reply(REDEEM, *[answer({"msg": "ok"})] * 10)
    signs_in(world.server, 6)
    world.run_for(6 * HOUR)
    assert world.server.paths().count(REDEEM) == 8
    assert {world.link(user).last_checkin_day for user in late} == {TODAY}


@pytest.mark.parametrize(("skip_status", "codes"), [(False, 2), (True, 8)])
def test_codes_keep_only_as_many_requests_free_as_checkins_need(world, skip_status, codes):
    allow(world, requests_per_day=14, checkin_share=0.0, verify_share=0.0)
    allow(world, checkin_skip_status=skip_status)
    for number in range(6):
        world.add(f"player{number}", auto_checkin=True, next_checkin_at=START + 3 * HOUR)
    world.add("codes", auto_redeem=True)
    world.codes(*[official(f"CODE{number:02}") for number in range(10)])
    world.server.reply(REDEEM, *[answer({"msg": "ok"})] * 10)
    world.run_for(2 * HOUR)
    assert world.server.paths().count(REDEEM) == codes


@pytest.mark.parametrize(("skip_status", "codes"), [(False, 2), (True, 4)])
def test_a_tight_day_is_used_up_without_skipping_a_checkin(world, skip_status, codes):
    allow(world, requests_per_day=6, checkin_share=0.0, verify_share=0.0)
    allow(world, checkin_skip_status=skip_status)
    late = [
        world.add(f"player{number}", auto_checkin=True, next_checkin_at=START + 3 * HOUR)
        for number in range(2)
    ]
    world.add("codes", auto_redeem=True)
    world.codes(*[official(f"CODE{number:02}") for number in range(10)])
    world.server.reply(REDEEM, *[answer({"msg": "ok"})] * 10)
    signs_in(world.server, 2)
    world.run_for(6 * HOUR)
    assert world.server.paths().count(REDEEM) == codes
    assert len(world.server.seen) == 6
    assert {world.link(user).last_checkin_day for user in late} == {TODAY}
    assert world.notices() == []


def test_checkins_have_a_share_that_codes_never_touch(world):
    allow(world, requests_per_day=20, checkin_share=0.5, verify_share=0.1)
    world.add(auto_redeem=True)
    world.codes(*[official(f"CODE{number:02}") for number in range(10)])
    world.server.reply(REDEEM, *[answer({"msg": "ok"})] * 10)
    world.run_for(HOUR)
    assert len(world.server.seen) == 8


def test_new_links_have_a_share_that_checkins_never_touch(world):
    allow(world, requests_per_day=10, checkin_share=0.5, verify_share=0.2)
    for number in range(6):
        world.ask(world.add(f"player{number}"))
    signs_in(world.server, 6)
    world.drain()
    assert world.server.paths() == [SIGN, STATUS] * 4
    assert world.results().count("shared_limit") == 2
    links = [world.ask(world.add(f"new{number}", **NEW), "verify") for number in range(3)]
    world.server.reply(ACCOUNTS, *[found(str(1700009000 + number)) for number in range(3)])
    world.drain()
    assert sorted(world.job(job).state for job in links) == ["done", "done", "queued"]


def test_checkins_go_before_codes(world):
    world.codes(official("PLANET"))
    world.add("codes", auto_redeem=True)
    world.add("checkin", auto_checkin=True, next_checkin_at=START)
    signs_in(world.server)
    world.server.reply(REDEEM, answer({"msg": "ok"}))
    world.drain()
    assert world.server.paths() == [SIGN, STATUS, REDEEM]


def test_a_late_checkin_goes_before_codes_by_hand_and_after_other_requests_by_hand(world):
    late = world.add("late", auto_checkin=True, next_checkin_at=START - HOUR)
    on_time = world.add("on time", auto_checkin=True, next_checkin_at=START)
    codes, by_hand = world.add("codes"), world.add("by hand")
    world.ask(codes, "redeem", code="PLANET")
    world.ask(by_hand)
    signs_in(world.server, 3)
    world.server.reply(REDEEM, answer({"msg": "ok"}))
    world.drain()
    jobs = world.db.scalars(select(HoyolabJob).order_by(HoyolabJob.started_at))
    assert [job.user_id for job in jobs] == [by_hand, late, codes, on_time]


def test_players_who_do_not_fit_take_turns_and_hear_it_once(world):
    allow(world, requests_per_day=8, checkin_share=1.0, verify_share=0.0)
    users = [
        world.add(f"player{number}", auto_checkin=True, next_checkin_at=START)
        for number in range(6)
    ]
    signs_in(world.server, 60)
    missed = []
    for day in range(6):
        world.run_for(hoyolab_schedule.next_reset(world.clock.now()) - world.clock.now())
        today = TODAY + day * DAY
        missed.append({user for user in users if world.link(user).last_checkin_day != today})
    assert [len(each) for each in missed] == [2] * 6
    turns = [sum(user in each for each in missed) for user in users]
    assert turns == [2] * 6
    assert all(first.isdisjoint(second) for first, second in zip(missed, missed[1:], strict=False))
    told = [kind for kind, _feature in world.notices()]
    assert told == ["checkin_skipped"] * 12


def test_a_skipped_player_is_told_what_to_do_while_it_still_helps(world):
    user = world.add(auto_checkin=True, next_checkin_at=START)
    spend_together(world, 20_000)
    world.drain()
    shown = seen_by(world, user)["checkin"]
    reset = hoyolab_schedule.next_reset(START)
    (notice,) = hoyolab_notices.undelivered(world.db, START)
    assert "check in yourself on hoyolab" in notice["text"].lower()
    assert f"<t:{int(reset.timestamp())}:f>" in notice["text"]
    assert datetime.fromisoformat(shown["nextAt"]) > reset
    assert world.link(user).checkin_skipped_day == TODAY
    assert hoyolab_notices.undelivered(world.db, reset) == []


def test_linking_again_on_a_skipped_day_brings_no_second_message(world):
    user = world.add(auto_checkin=True, next_checkin_at=START, game_uid="1700000001")
    spend_together(world, 20_000)
    world.drain()
    world.paste_again(user)
    world.db.query(HoyolabWorker).update({"calls_today": 19_999})
    world.db.commit()
    world.server.reply(ACCOUNTS, found("1700000001"))
    world.run_for(20 * HOUR)
    assert world.server.paths() == [ACCOUNTS]
    assert world.notices() == []
    assert world.link(user).checkin_skipped_day == TODAY


def test_time_left_counts_as_much_as_the_total(world):
    before_reset = hoyolab_schedule.next_reset(START) - timedelta(seconds=60)
    world.clock.time = before_reset
    for number in range(8):
        world.add(f"player{number}", auto_checkin=True, next_checkin_at=START)
    signs_in(world.server, 8)
    world.drain()
    assert world.notices() == [("checkin_skipped", None)] * 4
    assert world.results().count("ok") == 4


@pytest.mark.parametrize(
    ("gap", "skip_status", "places"),
    [
        ((4, 9), False, 240),
        ((4, 9), True, 480),
        ((3, 6), False, 327),
        ((3, 6), True, 654),
        ((2, 5), False, 400),
        ((2, 5), True, 800),
    ],
)
def test_the_hours_left_hold_as_many_checkins_as_the_settings_allow(
    world, gap, skip_status, places
):
    allow(world, request_gap_min_seconds=gap[0], request_gap_max_seconds=gap[1])
    allow(world, checkin_skip_status=skip_status)
    assert hoyolab_budget.today(world.db, START).checkins_before(HOUR) == places


@pytest.mark.parametrize("relink", [False, True])
def test_unlinking_during_a_job_ends_it_and_nothing_comes_back(world, relink):
    user = world.add()
    world.ask(user)

    def leave(_path):
        with world.sessions.begin() as session:
            assert hoyolab_links.unlink(session, user)
            if relink:
                sealed = hoyolab_vault.seal(user, parse_cookies(CHECKIN_COOKIES))
                session.add(
                    HoyolabLink(
                        user_id=user,
                        key_id=sealed.key_id,
                        secret=sealed.secret,
                        consent_version=1,
                        consented_at=START,
                    )
                )

    world.server.on_request = leave
    world.server.reply(SIGN, answer(NO_RISK))
    world.drain()
    assert world.server.paths() == [SIGN]
    for model in (HoyolabJob, HoyolabNotice, HoyolabRedemption):
        assert world.db.scalar(select(func.count()).select_from(model)) == 0
    if relink:
        assert world.link(user).last_checkin_day is None
        assert world.link(user).checkin_status == "pending"
    else:
        assert world.link(user) is None


def test_unlinking_before_the_last_answer_keeps_the_result_out(world):
    user = world.add()
    world.ask(user, "redeem", code="PLANET")

    def leave(_path):
        with world.sessions.begin() as session:
            hoyolab_links.unlink(session, user)

    world.server.on_request = leave
    world.server.reply(REDEEM, answer({"msg": "ok"}))
    world.drain()
    assert world.link(user) is None and world.tried(user, "PLANET") is None


def test_a_code_reported_spent_by_three_accounts_is_dropped_for_everyone(world):
    users = [world.add(f"player{number}", auto_redeem=True) for number in range(5)]
    row = official("PLANET")
    world.codes(row)
    spent = [answer(retcode=retcode) for retcode in (-2001, -2006, -2001)]
    world.server.reply(REDEEM, *spent)
    world.run_for(HOUR)
    assert len(world.server.seen) == 3
    assert list(world.db.get(HoyolabWorker, 1).retired_codes) == ["PLANET"]
    assert len(world.alerts) == 1 and "`PLANET`" in world.alerts[0]["content"]
    assert world.db.get(Dataset, "redeem-codes").data["sections"][0]["rows"] == [row]
    for user in users[:3]:
        with world.sessions.begin() as session:
            hoyolab_links.unlink(session, user)
    world.run_for(HOUR)
    assert len(world.server.seen) == 3 and len(world.alerts) == 1


@pytest.mark.parametrize(
    ("retcode", "wait"),
    [(-2016, timedelta(hours=1)), (-2014, timedelta(days=1)), (-2011, timedelta(days=7))],
)
def test_a_code_that_is_not_ready_is_tried_later(world, retcode, wait):
    user = world.add(auto_redeem=True)
    world.codes(official("PLANET"))
    world.server.reply(REDEEM, answer(retcode=retcode), answer({"msg": "ok"}))
    world.run_for(wait + HOUR)
    assert world.server.paths() == [REDEEM] * 2
    assert wait <= world.times[1] - world.times[0]
    assert world.tried(user, "PLANET").outcome == "ok"


@pytest.mark.parametrize("retcode", [0, -2017, -2001, -2006, -2008, -2003])
def test_a_final_answer_is_never_repeated(world, retcode):
    world.add(auto_redeem=True)
    world.codes(official("PLANET"))
    world.server.reply(REDEEM, answer(retcode=retcode))
    world.run_for(3 * DAY)
    assert len(world.server.seen) == 1


def test_a_code_without_an_answer_is_given_up_after_five_tries(world):
    world.add(auto_redeem=True)
    world.codes(official("PLANET"))
    world.server.reply(REDEEM, *[answer(retcode=-1)] * 5)
    world.run_for(6 * DAY)
    assert len(world.server.seen) == 5


def test_only_confirmed_codes_are_redeemed_without_asking(world):
    user = world.add(auto_redeem=True)
    world.codes(official("PLANET"), {"code": "RUMOR", "state": "reported"})
    world.server.reply(REDEEM, answer({"msg": "ok"}), answer({"msg": "ok"}))
    world.run_for(HOUR)
    assert [request.body["cdkey"] for request in world.server.seen] == ["PLANET"]
    world.ask(user, "redeem", code="RUMOR")
    world.drain()
    assert [request.body["cdkey"] for request in world.server.seen] == ["PLANET", "RUMOR"]


def test_people_outside_the_list_are_left_alone(world, monkeypatch):
    user = world.add(auto_checkin=True, auto_redeem=True, next_checkin_at=START)
    world.codes(official("PLANET"))
    job = world.ask(user)
    monkeypatch.setattr(get_settings(), "hoyolab_allowed_discord_ids", "9" * 18)
    world.run_for(HOUR)
    assert world.server.seen == []
    assert world.job(job).result == "not_available"


def without_access(world, setting="allowed_discord_ids", value="9" * 18):
    allow(world, **{setting: value})


def clean_for(world, length):
    end = world.clock.now() + length
    while world.clock.now() < end:
        world.clock.time += HOUR
        hoyolab_cleanup.run(world.sessions, world.clock.now())
    world.refresh()


def bot_feed(world):
    return hoyolab_notices.undelivered(world.db, world.clock.now())


@pytest.mark.parametrize(
    ("setting", "value"),
    [("allowed_discord_ids", "9" * 18), ("allowed_discord_ids", ""), ("enabled", False)],
)
def test_a_link_without_access_is_deleted_after_a_week_and_one_message(world, setting, value):
    users = [world.add("first"), world.add("second")]
    world.ask(users[0], "redeem", code="PLANET", state="done", finished_at=START)
    without_access(world, setting, value)
    clean_for(world, 23 * HOUR)
    assert world.notices() == []
    clean_for(world, 6 * DAY)
    assert world.notices() == [("access_withdrawn", None)] * 2
    told = bot_feed(world)
    assert {notice["discordId"] for notice in told} == {"id-first", "id-second"}
    deletion = int((START + HOUR + 7 * DAY).timestamp())
    assert all(f"<t:{deletion}:D>" in notice["text"] for notice in told)
    clean_for(world, HOUR)
    assert all(world.link(user).secret for user in users)
    clean_for(world, HOUR)
    assert [world.link(user) for user in users] == [None, None]
    assert list(world.db.scalars(select(HoyolabJob))) == []
    assert world.notices() == []


def test_the_worker_deletes_only_the_links_without_access(world):
    gone, kept = world.add("gone"), world.add("kept")
    world.db.get(User, kept).discord_id = "8" * 18
    world.db.commit()
    without_access(world, value="8" * 18)
    world.run_for(7 * DAY + 2 * HOUR)
    assert world.link(gone) is None
    assert world.link(kept).excluded_since is None


def test_access_that_comes_back_starts_the_week_over(world):
    user = world.add()
    without_access(world)
    clean_for(world, 6 * DAY)
    assert len(world.notices()) == 1
    without_access(world, value="*")
    assert bot_feed(world) == []
    clean_for(world, HOUR)
    assert (world.link(user).excluded_since, world.notices()) == (None, [])
    without_access(world)
    clean_for(world, 7 * DAY)
    assert world.link(user) is not None
    assert len(world.notices()) == 1
    clean_for(world, HOUR)
    assert world.link(user) is None


def test_time_nobody_watched_does_not_count_toward_the_week(world):
    user = world.add()
    without_access(world)
    clean_for(world, 2 * HOUR)
    world.clock.time += 8 * DAY
    clean_for(world, 7 * DAY)
    assert world.link(user) is not None
    clean_for(world, HOUR)
    assert world.link(user) is None


def test_someone_who_wants_no_messages_gets_none_before_the_link_is_deleted(world):
    user = world.add(notify="off")
    without_access(world)
    clean_for(world, 7 * DAY)
    assert (world.notices(), world.link(user) is None) == ([], False)
    clean_for(world, HOUR)
    assert world.link(user) is None


def test_a_switch_turned_off_stops_jobs_already_in_line(world):
    user = world.add(auto_checkin=False, auto_redeem=False)
    jobs = [world.ask(user, source="auto"), world.ask(user, "redeem", "auto", "PLANET")]
    world.drain()
    assert [world.job(job).result for job in jobs] == ["switched_off"] * 2
    assert world.server.seen == []


def test_a_request_by_hand_goes_before_scheduled_ones(world):
    scheduled = world.add("scheduled", auto_checkin=True, next_checkin_at=START - HOUR)
    waiting = world.add("waiting")
    world.ask(waiting)
    signs_in(world.server, 2)
    world.drain()
    first, last = (
        world.db.scalar(select(HoyolabJob.started_at).where(HoyolabJob.user_id == user))
        for user in (waiting, scheduled)
    )
    assert first < last


def test_a_job_cut_short_is_treated_like_a_timeout(world):
    user = world.add(auto_checkin=True, next_checkin_at=START, checkin_tried_day=TODAY)
    world.ask(user, source="auto", state="running", started_at=START)
    world.worker.recover()
    world.server.reply(STATUS, status(True))
    world.run_for(2 * HOUR)
    assert world.results() == ["timeout", "already_done"]


def test_stopping_the_worker_puts_the_job_back(world):
    job = world.ask(world.add())

    def stop(_path):
        world.clock.stopping = True

    world.server.on_request = stop
    world.server.reply(SIGN, answer(NO_RISK))
    world.server.run(world.monkeypatch, world.worker.run)
    world.refresh()
    assert world.server.paths() == [SIGN]
    assert (world.job(job).state, world.job(job).started_at) == ("queued", None)
    world.clock.stopping = False
    world.server.on_request = lambda _path: None
    world.server.reply(STATUS, status(True))
    world.drain(world.new_worker())
    assert world.server.paths() == [SIGN, STATUS]
    assert world.job(job).result == "already_done"


def test_a_link_sealed_with_a_missing_key_waits(world, monkeypatch):
    job = world.ask(world.add())
    other = hoyolab_vault.new_keys()[1]
    monkeypatch.setattr(get_settings(), "hoyolab_private_keys", SecretStr(other))
    world.drain()
    assert world.server.seen == [] and world.notices() == []
    assert world.job(job).state == "queued"
    assert world.job(job).not_before == world.clock.now() + HOUR


def test_one_bad_key_entry_does_not_hold_up_the_jobs(world, monkeypatch, caplog):
    job = world.ask(world.add())
    good = get_settings().hoyolab_private_keys.get_secret_value()
    monkeypatch.setattr(get_settings(), "hoyolab_private_keys", SecretStr(f"not-a-key,{good}"))
    world.server.reply(SIGN, answer(retcode=-5003))
    world.drain()
    assert world.job(job).result == "already_done"
    assert "not-a-key" not in caplog.text and good not in caplog.text


def test_a_damaged_link_has_to_be_made_again(world):
    user = world.add()
    world.ask(user)
    world.link(user).secret = b"damaged"
    world.db.commit()
    world.drain()
    assert world.server.seen == []
    assert world.link(user).checkin_status == "cookies_rejected"


def test_messages_follow_the_player_choice(world):
    for name, notify in (("quiet", "off"), ("everything", "all"), ("normal", "problems")):
        user = world.add(name, notify=notify, auto_checkin=True, next_checkin_at=START)
        world.ask(user, "redeem", code="PLANET")
    signs_in(world.server, 3)
    world.server.reply(REDEEM, *[answer(retcode=-100)] * 3)
    world.run_for(HOUR)
    kinds = sorted(kind for kind, _feature in world.notices())
    assert kinds == ["checkin_result", "cookies_rejected", "cookies_rejected"]


def test_old_jobs_and_notices_are_removed_and_the_heartbeat_moves(world):
    user = world.add()
    old = START - timedelta(days=8)
    kept = world.ask(user, state="done", finished_at=START - 6 * DAY)
    world.ask(user, state="done", finished_at=old)
    world.db.add(HoyolabNotice(user_id=user, kind="captcha", created_at=old))
    world.db.commit()
    world.drain()
    assert list(world.db.scalars(select(HoyolabJob.id))) == [kept]
    assert world.notices() == []
    assert world.db.get(HoyolabWorker, 1).heartbeat_at == START


def test_cookies_stay_out_of_logs_tables_and_alerts(world, caplog, capfd):
    caplog.set_level(logging.DEBUG)
    users = [world.add(f"player{number}", notify="all") for number in range(4)]
    for user in users:
        world.ask(user)
    captcha = answer(retcode=1034, message=SENTINEL)
    world.server.reply(STATUS, status(True), answer(retcode=-1, message=SENTINEL), "hang", "drop")
    world.server.reply(REDEEM, answer(retcode=-100, message=SENTINEL), *[captcha] * 3)
    world.drain()
    for user in users:
        world.ask(user, "redeem", code="PLANET")
    world.drain()
    assert len(world.server.seen) == 8 and len(world.alerts) == 1
    stored = [
        [str(value) for value in vars(row).values()]
        for model in (HoyolabJob, HoyolabNotice, HoyolabRedemption, HoyolabWorker)
        for row in world.db.scalars(select(model))
    ]
    printed = capfd.readouterr()
    shown = json.dumps([stored, world.alerts]) + caplog.text + printed.out + printed.err
    assert SENTINEL not in shown


@pytest.mark.parametrize("enabled", [False, True])
def test_the_worker_does_not_serve_when_off_or_without_its_key(world, monkeypatch, enabled):
    monkeypatch.setattr(get_settings(), "hoyolab_enabled", enabled)
    monkeypatch.setattr(get_settings(), "hoyolab_private_keys", SecretStr(""))
    monkeypatch.setattr(hoyolab_worker, "_log_to_console", lambda: None)
    assert hoyolab_worker.serve(world.sessions) == int(enabled)
