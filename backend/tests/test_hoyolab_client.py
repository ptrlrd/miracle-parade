import asyncio
import json
import logging
import socket
from asyncio.selector_events import BaseSelectorEventLoop
from functools import partial

import pytest
from aiohttp import web

from app.services import hoyolab_client
from app.services.hoyolab_client import HoyolabClient, LinkCheck, Outcome, Result
from app.services.hoyolab_cookies import parse_cookies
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
CHECKIN = {"ltuid_v2": "4000001", "ltoken_v2": f"v2_{SENTINEL}==", "ltmid_v2": "mid_hy"}
REDEEM_COOKIES = {
    "account_id_v2": "4000001",
    "cookie_token_v2": f"v2_other-{SENTINEL}",
    "account_mid_v2": "mid_hy",
}
COOKIES = parse_cookies({**CHECKIN, **REDEEM_COOKIES})
LOCAL = ("127.0.0.1", "::1", "localhost")


@pytest.fixture(autouse=True)
def outside_hosts(monkeypatch):
    contacted = []
    real_connect = BaseSelectorEventLoop.sock_connect
    real_lookup = socket.getaddrinfo

    async def connect(loop, sock, address):
        if address[0] not in LOCAL:
            contacted.append(address[0])
            raise OSError("outside host")
        return await real_connect(loop, sock, address)

    def lookup(host, *args, **kwargs):
        if host not in (*LOCAL, None):
            contacted.append(host)
            raise socket.gaierror("outside host")
        return real_lookup(host, *args, **kwargs)

    monkeypatch.setattr(BaseSelectorEventLoop, "sock_connect", connect)
    monkeypatch.setattr(socket, "getaddrinfo", lookup)
    yield contacted
    assert contacted == []


@pytest.fixture()
def server():
    return FakeHoyolab()


def redeem(client):
    return client.redeem("PLANET", game_uid="1700000001", region="prod_test")


def run(server, monkeypatch, action, cookies=COOKIES):
    return server.run(monkeypatch, lambda: action(HoyolabClient(cookies)))


@pytest.mark.parametrize("host", ["example.invalid", "192.0.2.1"])
def test_the_guard_catches_any_other_host(outside_hosts, host):
    manager = hoyolab_client._SingleAttemptCookies(CHECKIN)
    with pytest.raises(hoyolab_client._Refused):
        asyncio.run(manager.request(f"http://{host}/"))
    assert outside_hosts == [host]
    outside_hosts.clear()


def test_verify_link_finds_the_petit_planet_account(server, monkeypatch):
    other_game = {**PLANET_ACCOUNT, "game_biz": "hk4e_global", "game_uid": "7", "level": 60}
    smaller = {**PLANET_ACCOUNT, "game_uid": "1700000002", "level": 2}
    server.reply(ACCOUNTS, answer({"list": [other_game, smaller, PLANET_ACCOUNT]}))
    check = run(server, monkeypatch, HoyolabClient.verify_link)
    assert check == LinkCheck(
        Result.OK,
        0,
        game_uid="1700000001",
        region="prod_test",
        owned_uids=frozenset({"1700000001", "1700000002"}),
    )
    assert [request.cookies for request in server.seen] == [CHECKIN]


@pytest.mark.parametrize("accounts", [[], [{**PLANET_ACCOUNT, "game_biz": "nap_global"}]])
def test_verify_link_without_a_petit_planet_account(server, monkeypatch, accounts):
    server.reply(ACCOUNTS, answer({"list": accounts}))
    assert run(server, monkeypatch, HoyolabClient.verify_link).result is Result.NO_ACCOUNT


@pytest.mark.parametrize(
    ("signed", "expected"), [(True, Result.ALREADY_DONE), (False, Result.NOT_DONE)]
)
def test_checkin_status(server, monkeypatch, signed, expected):
    server.reply(STATUS, status(signed))
    assert run(server, monkeypatch, HoyolabClient.checkin_status) == Outcome(expected, 0)
    (request,) = server.seen
    assert request.cookies == CHECKIN
    assert request.query["act_id"] == "test"
    assert request.headers["x-rpc-signgame"] == "hyg"


def test_check_in_signs_and_confirms(server, monkeypatch):
    server.reply(STATUS, status(False), status(True))
    server.reply(SIGN, answer(NO_RISK))
    assert run(server, monkeypatch, HoyolabClient.check_in) == Outcome(Result.OK, 0)
    assert server.paths() == [STATUS, SIGN, STATUS]
    assert server.seen[1].method == "POST"
    assert all(request.cookies == CHECKIN for request in server.seen)


def test_check_in_does_not_sign_twice(server, monkeypatch):
    server.reply(STATUS, status(True))
    assert run(server, monkeypatch, HoyolabClient.check_in).result is Result.ALREADY_DONE
    assert server.paths() == [STATUS]


def test_a_first_try_signs_without_reading_and_still_confirms(server, monkeypatch):
    server.reply(SIGN, answer(NO_RISK))
    server.reply(STATUS, status(True))
    check_in = partial(HoyolabClient.check_in, read_first=False)
    assert run(server, monkeypatch, check_in) == Outcome(Result.OK, 0)
    assert server.paths() == [SIGN, STATUS]


def test_a_first_try_on_a_signed_day_ends_with_one_request(server, monkeypatch):
    server.reply(SIGN, already_signed())
    check_in = partial(HoyolabClient.check_in, read_first=False)
    assert run(server, monkeypatch, check_in).result is Result.ALREADY_DONE
    assert server.paths() == [SIGN]


claim_only = partial(HoyolabClient.check_in, read_first=False, trust_claim=True)


@pytest.mark.parametrize("data", [NO_RISK, {"gt_result": NO_RISK}])
def test_a_clear_claim_is_enough_when_it_is_trusted(server, monkeypatch, data):
    server.reply(SIGN, answer(data))
    assert run(server, monkeypatch, claim_only) == Outcome(Result.OK, 0)
    assert server.paths() == [SIGN]
    assert server.seen[0].method == "POST" and server.seen[0].cookies == CHECKIN


def test_a_trusted_claim_tells_an_already_signed_day_apart(server, monkeypatch):
    server.reply(SIGN, already_signed())
    assert run(server, monkeypatch, claim_only) == Outcome(Result.ALREADY_DONE, -5003)
    assert server.paths() == [SIGN]


@pytest.mark.parametrize(
    "data",
    [
        None,
        {},
        {"code": "ok"},
        {"gt_result": None},
        {**NO_RISK, "success": 1},
        {key: value for key, value in NO_RISK.items() if key != "risk_code"},
    ],
)
@pytest.mark.parametrize(("signed", "expected"), [(True, Result.OK), (False, Result.UNCONFIRMED)])
def test_an_unclear_claim_is_still_confirmed(server, monkeypatch, data, signed, expected):
    server.reply(SIGN, answer(data))
    server.reply(STATUS, status(signed))
    assert run(server, monkeypatch, claim_only).result is expected
    assert server.paths() == [SIGN, STATUS]


RISKS = pytest.mark.parametrize(
    "risk",
    [
        {**NO_RISK, "risk_code": 5001},
        {**NO_RISK, "risk_code": "5001"},
        {**NO_RISK, "is_risk": True},
        {**NO_RISK, "risk_code": 5001, "gt": "a", "challenge": "b", "success": 1},
        {"gt_result": {**NO_RISK, "risk_code": 375}},
    ],
)


@RISKS
def test_a_trusted_claim_still_sees_a_captcha(server, monkeypatch, risk):
    server.reply(SIGN, answer(risk))
    assert run(server, monkeypatch, claim_only).result is Result.CAPTCHA
    assert server.paths() == [SIGN]


@RISKS
def test_a_captcha_dressed_as_success_is_a_captcha(server, monkeypatch, risk):
    server.reply(STATUS, status(False))
    server.reply(SIGN, answer(risk))
    assert run(server, monkeypatch, HoyolabClient.check_in).result is Result.CAPTCHA
    assert server.paths() == [STATUS, SIGN]


def test_a_success_the_status_does_not_confirm_is_not_a_success(server, monkeypatch):
    server.reply(STATUS, status(False), status(False))
    server.reply(SIGN, answer(NO_RISK))
    assert run(server, monkeypatch, HoyolabClient.check_in).result is Result.UNCONFIRMED


def test_a_failed_confirmation_reports_the_failure(server, monkeypatch):
    server.reply(STATUS, status(False), answer(retcode=-110))
    server.reply(SIGN, answer(NO_RISK))
    assert run(server, monkeypatch, HoyolabClient.check_in).result is Result.TOO_FREQUENT


def test_redeem_sends_only_the_redeem_cookies(server, monkeypatch):
    server.reply(REDEEM, answer({"msg": "Redeemed"}))
    assert run(server, monkeypatch, redeem) == Outcome(Result.OK, 0)
    (request,) = server.seen
    assert request.method == "POST"
    assert request.cookies == REDEEM_COOKIES
    sent = {name: request.body[name] for name in ("cdkey", "uid", "region", "game_biz")}
    assert sent == {
        "cdkey": "PLANET",
        "uid": 1700000001,
        "region": "prod_test",
        "game_biz": "hyg_global",
    }


def test_redeem_without_redeem_cookies_makes_no_request(server, monkeypatch):
    outcome = run(server, monkeypatch, redeem, cookies=parse_cookies(CHECKIN))
    assert outcome == Outcome(Result.COOKIES_MISSING)
    assert server.seen == []


ANSWERS = [
    (-100, "cookies_rejected"),
    (10001, "cookies_rejected"),
    (10103, "cookies_rejected"),
    (-1071, "cookies_rejected"),
    (-110, "too_frequent"),
    (1028, "too_frequent"),
    (10101, "too_frequent"),
    (-500004, "too_frequent"),
    (-5003, "already_done"),
    (-2017, "already_done"),
    (-2018, "already_done"),
    (-1065, "invalid_code"),
    (-2003, "invalid_code"),
    (-2004, "invalid_code"),
    (-2001, "expired"),
    (-2006, "used_up"),
    (-2008, "wrong_region"),
    (-2011, "level_too_low"),
    (-2021, "level_too_low"),
    (-2014, "not_active"),
    (-2016, "cooldown"),
    (-1073, "no_account"),
    (-10002, "no_account"),
    (-1, "unavailable"),
    (10307, "unavailable"),
    (1034, "captcha"),
    (5003, "captcha"),
    (10035, "captcha"),
    (10041, "captcha"),
    (-987654, "unknown"),
]


ACTIONS = [redeem, HoyolabClient.verify_link, HoyolabClient.check_in, claim_only]


def test_every_known_retcode_is_covered():
    assert {retcode for retcode, _ in ANSWERS} - {-987654} == set(hoyolab_client.RETCODES)


@pytest.mark.parametrize("action", ACTIONS)
@pytest.mark.parametrize(("retcode", "expected"), ANSWERS)
def test_every_answer_maps_to_our_result_in_one_request(
    server, monkeypatch, action, retcode, expected
):
    for path in (REDEEM, ACCOUNTS, STATUS, SIGN):
        server.reply(path, answer(retcode=retcode, message=f"no {SENTINEL}"))
    outcome = run(server, monkeypatch, action)
    assert (outcome.result, outcome.retcode) == (expected, retcode)
    assert len(server.seen) == 1


def broken_replies():
    return [
        (web.Response(status=429, text="slow down"), "too_frequent"),
        (web.Response(status=403, text="<html>blocked"), "too_frequent"),
        (web.Response(status=502, text="bad gateway"), "unavailable"),
        (web.Response(text=f"<html>{SENTINEL}", content_type="text/html"), "unreadable"),
        (web.Response(body=b"\xff\xfe", content_type="application/json"), "unreadable"),
        (web.Response(status=302, headers={"Location": "http://example.invalid/"}), "unreadable"),
        (web.json_response(["list"]), "unreadable"),
        (web.json_response({"data": {}}), "unreadable"),
        (web.json_response({"retcode": True}), "unreadable"),
        ("drop", "unavailable"),
        ("hang", "timeout"),
    ]


@pytest.mark.parametrize("action", ACTIONS)
@pytest.mark.parametrize("case", range(len(broken_replies())))
def test_broken_replies_are_tried_once(server, monkeypatch, action, case):
    monkeypatch.setattr(hoyolab_client, "REQUEST_TIMEOUT_SECONDS", 0.3)
    reply, expected = broken_replies()[case]
    for path in (REDEEM, ACCOUNTS, STATUS, SIGN):
        server.reply(path, reply)
    outcome = run(server, monkeypatch, action)
    assert outcome.result == expected
    assert len(server.seen) == 1


@pytest.mark.parametrize(
    ("size", "expected"),
    [
        (hoyolab_client.MAX_BODY_BYTES, Result.ALREADY_DONE),
        (hoyolab_client.MAX_BODY_BYTES + 1, Result.UNREADABLE),
    ],
)
def test_an_answer_over_the_size_limit_is_unreadable(server, monkeypatch, size, expected):
    body = json.dumps(status(True)).encode()
    server.reply(STATUS, web.Response(body=body.ljust(size), content_type="application/json"))
    assert run(server, monkeypatch, HoyolabClient.checkin_status).result is expected


def test_reading_stops_at_the_size_limit(server, monkeypatch):
    sent = []

    async def flood(request):
        response = web.StreamResponse()
        await response.prepare(request)
        for _ in range(200):
            await response.write(b" " * 100_000)
            sent.append(100_000)
        return response

    monkeypatch.setattr(server, "handle", flood)
    assert run(server, monkeypatch, HoyolabClient.checkin_status).result is Result.UNREADABLE
    assert sum(sent) < 20_000_000


@pytest.mark.parametrize("data", [None, {}, {"list": [{"game_biz": "hyg_global"}]}])
def test_an_answer_without_the_expected_shape_is_unreadable(server, monkeypatch, data):
    server.reply(ACCOUNTS, answer(data))
    assert run(server, monkeypatch, HoyolabClient.verify_link).result is Result.UNREADABLE


def test_the_caller_is_asked_before_every_request(server, monkeypatch):
    server.reply(STATUS, status(False), status(True))
    server.reply(SIGN, answer(NO_RISK))
    sent_before = []

    async def before_request():
        sent_before.append(len(server.seen))

    server.run(monkeypatch, lambda: HoyolabClient(COOKIES, before_request).check_in())
    assert sent_before == [0, 1, 2]


def test_the_caller_can_stop_a_request(server, monkeypatch):
    class Stopped(Exception):
        pass

    async def before_request():
        raise Stopped

    with pytest.raises(Stopped):
        server.run(monkeypatch, lambda: HoyolabClient(COOKIES, before_request).check_in())
    assert server.seen == []


def test_cookies_never_reach_logs_results_or_reprs(server, monkeypatch, caplog, capfd):
    caplog.set_level(logging.DEBUG)
    monkeypatch.setattr(hoyolab_client, "REQUEST_TIMEOUT_SECONDS", 0.3)
    leaky = web.json_response(answer(retcode=-100, message=SENTINEL))
    leaky.set_cookie("ltoken_v2", SENTINEL)
    leaky.set_cookie("extra", SENTINEL)
    replies = [leaky, answer(retcode=-110, message=SENTINEL), answer({"list": [SENTINEL]})]
    replies += [reply for reply, _ in broken_replies()]
    shown = [repr(COOKIES), str(COOKIES), repr(hoyolab_client._SingleAttemptCookies(CHECKIN))]
    for reply in replies:
        server.reply(ACCOUNTS, reply)
        client = HoyolabClient(COOKIES)
        outcome = server.run(monkeypatch, client.verify_link)
        shown += [repr(outcome), str(outcome), repr(client)]
    assert len(server.seen) == len(replies)
    assert SENTINEL in server.seen[0].cookies["ltoken_v2"]
    printed = capfd.readouterr()
    assert SENTINEL not in "".join([*shown, caplog.text, printed.out, printed.err])


def test_a_refusal_carries_no_library_exception(server, monkeypatch):
    server.reply("/", web.Response(text=SENTINEL))

    async def ask():
        from genshin import Region
        from genshin.client import routes

        manager = hoyolab_client._SingleAttemptCookies(CHECKIN)
        return await manager.request(routes.TAKUMI_URL.get_url(Region.OVERSEAS))

    with pytest.raises(hoyolab_client._Refused) as caught:
        server.run(monkeypatch, ask)
    assert caught.value.__context__ is None and caught.value.__cause__ is None
    assert caught.value.args == ("unreadable",)
