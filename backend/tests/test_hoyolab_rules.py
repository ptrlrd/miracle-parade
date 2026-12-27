import random
import uuid
from datetime import UTC, date, datetime, timedelta

import pytest

from app import cli
from app.config import get_settings
from app.services import hoyolab_client, hoyolab_schedule, hoyolab_try
from app.services.hoyolab_codes import usable_in
from tests.hoyolab_server import (
    ACCOUNTS,
    NO_RISK,
    PLANET_ACCOUNT,
    REDEEM,
    SIGN,
    STATUS,
    FakeHoyolab,
    answer,
    status,
)

NOW = datetime(2026, 12, 26, 12, 0, tzinfo=UTC)
SENTINEL = "sentinel-cookie-value"


def table(*rows):
    return {
        "sections": [{"id": "notes", "rows": [{"code": "NOTES"}]}, {"id": "codes", "rows": rows}]
    }


@pytest.mark.parametrize(
    ("row", "usable"),
    [
        ({"state": "official"}, True),
        ({"state": "reported"}, False),
        ({"state": "reported", "verified": "2026-12-20"}, True),
        ({"state": "reported", "verified": "soon"}, False),
        ({"state": "official", "claimed": "2026-12-20"}, False),
        ({"state": "official", "until": "2026-12-25T23:59:59+00:00"}, False),
        ({"state": "official", "until": "2026-12-26T23:59:59+08:00"}, True),
        ({"state": "official", "until": "2026-12-26T19:59:59+08:00"}, False),
        ({"state": "official", "until": "2026-12-26"}, False),
        ({"state": "official", "until": "2026-12-27"}, True),
        ({"state": "official", "until": None}, True),
        ({"state": "official", "until": "when it is over"}, False),
    ],
)
def test_which_codes_are_redeemed_automatically(row, usable):
    assert usable_in(table({"code": "Planet", **row}), NOW) == (["PLANET"] if usable else [])


def test_odd_rows_are_skipped_and_the_first_of_two_counts():
    rows = [
        {"code": "TWICE", "state": "reported"},
        {"code": "twice", "state": "official"},
        {"code": "no", "state": "official"},
        {"code": 7, "state": "official"},
        "text",
        {"code": "GOOD", "state": "official"},
    ]
    assert usable_in(table(*rows), NOW) == ["GOOD"]
    for empty in (None, {}, {"sections": []}, {"sections": [{"id": "codes"}]}):
        assert usable_in(empty, NOW) == []


def test_the_day_starts_at_midnight_in_utc_plus_eight():
    assert hoyolab_schedule.day_of(datetime(2026, 12, 26, 15, 59, tzinfo=UTC)) == date(2026, 12, 26)
    assert hoyolab_schedule.day_of(datetime(2026, 12, 26, 16, 0, tzinfo=UTC)) == date(2026, 12, 27)


def test_checkins_spread_over_the_day_and_keep_their_place():
    rng = random.Random(3)
    day = date(2026, 12, 27)
    start = hoyolab_schedule.day_start(day)
    users = [uuid.UUID(int=number) for number in range(400)]
    offsets = [hoyolab_schedule.checkin_on(user, day, rng) - start for user in users]
    assert min(offsets) >= timedelta(minutes=30)
    assert max(offsets) <= timedelta(hours=14, minutes=40)
    per_hour = [
        sum(timedelta(hours=hour) <= offset < timedelta(hours=hour + 1) for offset in offsets)
        for hour in range(1, 14)
    ]
    assert min(per_hour) > 10
    for user, offset in zip(users, offsets, strict=True):
        tomorrow = hoyolab_schedule.checkin_on(user, day + timedelta(days=1), rng)
        moved = tomorrow - start - timedelta(days=1) - offset
        assert abs(moved) <= timedelta(minutes=10)


def test_a_missed_slot_runs_soon_and_a_done_day_runs_tomorrow():
    rng = random.Random(3)
    user = uuid.UUID(int=1)
    late = hoyolab_schedule.day_start(date(2026, 12, 27)) + timedelta(hours=20)
    soon = hoyolab_schedule.next_checkin(user, late, None, rng) - late
    assert timedelta(minutes=1) <= soon <= timedelta(minutes=10)
    planned = hoyolab_schedule.next_checkin(user, late, date(2026, 12, 27), rng)
    assert hoyolab_schedule.day_of(planned) == date(2026, 12, 28)


TRIAL_ID = "1" * 18


@pytest.fixture()
def trial(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(settings, "hoyolab_enabled", True)
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", TRIAL_ID)
    monkeypatch.setattr(hoyolab_client, "REQUEST_TIMEOUT_SECONDS", 0.3)
    monkeypatch.setattr(settings, "hoyolab_request_gap_min_seconds", 0.0)
    monkeypatch.setattr(settings, "hoyolab_request_gap_max_seconds", 0.0)
    return settings


@pytest.fixture()
def cookie_file(tmp_path):
    file = tmp_path / "cookies.txt"
    pairs = {
        "ltuid_v2": "4000001",
        "ltoken_v2": SENTINEL,
        "ltmid_v2": "mid_hy",
        "account_id_v2": "4000001",
        "cookie_token_v2": SENTINEL,
        "account_mid_v2": "mid_hy",
    }
    file.write_text("\n".join(f"{name}={value}" for name, value in pairs.items()))
    return file


def try_it(monkeypatch, server, cookies, **options):
    said = []

    async def steps():
        return await hoyolab_try._steps(
            cookies, options.get("check_in", False), options.get("code"), said.append
        )

    return server.run(monkeypatch, steps), said


def test_the_live_check_only_reads_unless_told_otherwise(trial, cookie_file, monkeypatch):
    server = FakeHoyolab()
    server.reply(ACCOUNTS, answer({"list": [PLANET_ACCOUNT]}))
    server.reply(STATUS, status(False))
    cookies = hoyolab_try.read_cookies(cookie_file, redeem=False)
    fine, said = try_it(monkeypatch, server, cookies)
    assert fine and server.paths() == [ACCOUNTS, STATUS]
    assert said == [
        "Account lookup: ok (code 0)",
        "Check-in status: not_done (code 0)",
        "Requests sent: 2",
    ]


def test_the_live_check_writes_only_with_both_flags(trial, cookie_file, monkeypatch):
    server = FakeHoyolab()
    server.reply(ACCOUNTS, answer({"list": [PLANET_ACCOUNT]}))
    server.reply(STATUS, status(False), status(True))
    server.reply(SIGN, answer(NO_RISK))
    server.reply(REDEEM, answer(retcode=-2017))
    cookies = hoyolab_try.read_cookies(cookie_file, redeem=True)
    fine, said = try_it(monkeypatch, server, cookies, check_in=True, code="PLANET")
    assert fine and server.paths() == [ACCOUNTS, STATUS, SIGN, STATUS, REDEEM]
    assert said[1:] == [
        "Check-in: ok (code 0)",
        "Redeem: already_done (code -2017)",
        "Requests sent: 5",
    ]
    assert SENTINEL not in "".join(said) and "1700000001" not in "".join(said)


def test_the_live_check_stops_at_the_first_problem(trial, cookie_file, monkeypatch):
    server = FakeHoyolab()
    server.reply(ACCOUNTS, answer(retcode=-100, message=SENTINEL))
    cookies = hoyolab_try.read_cookies(cookie_file, redeem=True)
    fine, said = try_it(monkeypatch, server, cookies, check_in=True, code="PLANET")
    assert not fine and server.paths() == [ACCOUNTS]
    assert said == ["Account lookup: cookies_rejected (code -100)", "Requests sent: 1"]


def test_the_live_check_asks_only_for_the_cookies_it_needs():
    asked = []

    def ask(prompt):
        asked.append(prompt.split(" ")[0])
        return "4000001"

    assert hoyolab_try.read_cookies(None, redeem=False, ask=ask).has_redeem is False
    assert asked == ["ltuid_v2", "ltoken_v2", "ltmid_v2"]
    assert hoyolab_try.read_cookies(None, redeem=True, ask=ask).has_redeem is True
    assert len(asked) == 9


@pytest.mark.parametrize(
    ("setting", "value"),
    [
        ("environment", "production"),
        ("hoyolab_enabled", False),
        ("hoyolab_allowed_discord_ids", "*"),
        ("hoyolab_allowed_discord_ids", "2" * 18),
    ],
)
def test_the_live_check_refuses_outside_the_trial(trial, cookie_file, monkeypatch, setting, value):
    monkeypatch.setattr(trial, setting, value)
    monkeypatch.setattr(hoyolab_try, "run", lambda *_args, **_options: pytest.fail("it ran"))
    arguments = ["hoyolab-try", "--discord-id", TRIAL_ID, "--cookies-file", str(cookie_file)]
    assert cli.main(arguments) == 1


def test_a_bad_cookie_file_sends_nothing_and_shows_nothing(trial, tmp_path, monkeypatch, capsys):
    file = tmp_path / "cookies.txt"
    file.write_text(f"ltuid_v2=1; stoken={SENTINEL}")
    monkeypatch.setattr(hoyolab_try, "run", lambda *_args, **_options: pytest.fail("it ran"))
    arguments = ["hoyolab-try", "--discord-id", TRIAL_ID, "--cookies-file"]
    assert cli.main([*arguments, str(file)]) == 1
    assert cli.main([*arguments, str(tmp_path / "missing.txt")]) == 1
    printed = capsys.readouterr()
    assert "stoken_refused" in printed.err
    assert SENTINEL not in printed.out + printed.err
