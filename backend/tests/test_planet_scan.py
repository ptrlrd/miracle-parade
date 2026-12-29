import json
import logging
import math
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import httpx
import pytest
import sentry_sdk
from fastapi import HTTPException
from pydantic import SecretStr
from sqlalchemy import select, text, update

from app import cli, main
from app.config import Settings, get_settings
from app.deps import write_limiter
from app.models import (
    MarketListing,
    MarketObservation,
    PlanetKeep,
    PlanetKeepFlag,
    PlanetScan,
    PlanetScanPause,
    User,
)
from app.services import glenns_goods, market, planet_scan
from app.services.editing import SCOPE_MARKET
from app.services.friends import star_code_server
from app.services.importer import import_data
from tests.test_market import MARKET_DATA, TOKEN, listed, open_market, post
from tests.test_market import board as read_board

BASE = "/api/editor/market"
CODE = "EUR-ABCD1234"
OTHER = "EUR-ZZZZ9999"
KEY = "test-partner-key"
DAY = timedelta(days=1)
MARKET_LISTS = ("/api/market/planets", "/api/market/glenn")
THREE_CROPS = {
    "seasons": [],
    "market": [
        {
            "start": "2020-01-08T06:00:00",
            "end": "2999-01-01T05:59:59",
            "groups": [
                {"crops": [{"eng": "Wheat"}, {"eng": "Tomato"}, {"eng": "Pumpkin"}], "value": 50}
            ],
        }
    ],
}


def ahead(hours):
    return math.ceil((datetime.now(UTC) + timedelta(hours=hours)).timestamp())


def resets(hours, stock_hours):
    return {"glenn": ahead(stock_hours), "prices": ahead(hours)}


def read_now():
    return resets(hours=6, stock_hours=24)


def read_before_the_change(server="europe"):
    changed = market.last_price_change(server)
    return {
        "glenn": int((market.last_reset(server) + timedelta(hours=23)).timestamp()),
        "prices": int((changed + timedelta(hours=6, minutes=-1)).timestamp()),
    }


class Partner:
    def __init__(self):
        self.requests = []
        self.jobs = {}
        self.planets = {}
        self.next_id = 100
        self.queued = False
        self.refuse = None
        self.failure = None
        self.down = False
        self.lose = False
        self.refuse_polls = None
        self.delay = 0.0
        self.auto = set()
        self.wants_auto = set()
        self.posts = {"checked_at": None, "posts": []}

    def planet(self, code, crops=((1, "Tomato", 40), (2, "Wheat", 10)), **changes):
        server = {"EUR": "eu", "USA": "us", "ASI": "asia", "THM": "cht"}[code[:3]]
        return {
            "id": "abc",
            "server": server,
            "code": code,
            "current": True,
            "glenn": {"count": 51},
            "greenmarket": {
                "open": True,
                "crops": [
                    {"item_id": number, "name": name, "coin": coin, "pct": pct, "icon": None}
                    for number, name, coin, pct in ((*crop, 1)[:4] for crop in crops)
                ],
            },
            "resets": read_now(),
            **changes,
        }

    def answer(self, number, code):
        job = {"id": number, "code": code, "why": None, "position": 0, "wait_s": None}
        if self.failure:
            return {**job, "status": "failed", "why": self.failure, "planet": None}
        if self.queued:
            return {**job, "status": "queued", "position": 3, "wait_s": 36, "paused": False}
        planet = self.planets.get(code) or self.planet(code)
        if code in self.wants_auto:
            self.auto.add(code)
        return {**job, "status": "ok", "paused": False, "planet": planet}

    def __call__(self, request):
        assert request.headers["authorization"] == f"Bearer {KEY}"
        if request.url.path in MARKET_LISTS:
            return httpx.Response(200, json={"server": request.url.params["server"]})
        body = json.loads(request.content) if request.content else None
        self.requests.append((request.method, request.url.path, body))
        if self.delay:
            time.sleep(self.delay)
        if self.down:
            raise httpx.ConnectError("unreachable")
        if request.url.path == "/api/market/posts":
            return httpx.Response(200, json={"server": "x", "uid": "x", **self.posts})
        if request.method == "POST":
            if self.refuse:
                status, detail, headers = self.refuse
                return httpx.Response(status, json={"detail": detail}, headers=headers)
            if body.get("autolist") is False:
                self.auto.discard(body["code"])
            if body.get("autolist") is True and not self.failure:
                self.wants_auto.add(body["code"])
            elif not self.queued:
                self.wants_auto.discard(body["code"])
            self.next_id += 1
            self.jobs[self.next_id] = body["code"]
            return httpx.Response(200, json=self.answer(self.next_id, body["code"]))
        number = int(request.url.path.rsplit("/", 1)[1])
        if self.refuse_polls:
            status, detail, headers = self.refuse_polls
            return httpx.Response(status, json={"detail": detail}, headers=headers)
        if self.lose:
            return httpx.Response(404, json={"detail": {"status": "failed", "why": "not_found"}})
        return httpx.Response(200, json=self.answer(number, self.jobs[number]))

    @property
    def submitted(self):
        return [body for method, _path, body in self.requests if method == "POST"]


@pytest.fixture()
def partner(monkeypatch):
    fake = Partner()
    monkeypatch.setattr(get_settings(), "gg_api_key", SecretStr(KEY))
    monkeypatch.setattr(glenns_goods, "transport", httpx.MockTransport(fake))
    with ThreadPoolExecutor(glenns_goods.CALLS_AT_ONCE) as calls:
        monkeypatch.setattr(glenns_goods, "_calls", calls)
        yield fake


@pytest.fixture()
def stocked(db):
    import_data(db, MARKET_DATA)
    db.commit()


def scan(who, code=CODE, token=None, ip=None, **body):
    headers = {TOKEN: token} if token else {}
    if ip:
        headers["X-Real-IP"] = ip
    extra = {"headers": headers} if headers else {}
    response = who.post(f"{BASE}/planet-scan", json={"starCode": code, **body}, **extra)
    assert response.status_code == 200, response.text
    return response.json()


def look(who, token=None):
    headers = {TOKEN: token} if token else {}
    response = who.get(f"{BASE}/planet-scan", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def change(who, action, token=None, **body):
    extra = {"headers": {TOKEN: token}} if token else {}
    return who.post(f"{BASE}/planet-scan/{action}", json=body, **extra)


def rested(db):
    db.execute(update(PlanetScan).values(checked_at=datetime.now(UTC) - timedelta(minutes=1)))
    db.commit()


def test_scanning_is_off_without_a_key(anon, db, stocked):
    state = anon.get(f"{BASE}/mine").json()["planetScan"]
    assert state == {"available": False, "keepDays": 7, "scan": None, "keep": None}
    assert anon.post(f"{BASE}/planet-scan", json={"starCode": CODE}).status_code == 503
    posts = anon.post(f"{BASE}/official-posts", json={"server": "europe", "uid": "600000001"})
    assert posts.status_code == 503
    assert cli.main(["planet-scans"]) == 0


def test_a_visitor_waits_in_line_and_the_planet_is_listed(anon, db, stocked, partner):
    partner.queued = True
    started = scan(anon, "eur-abcd1234", name="Mochi")
    token, first = started["token"], started["scan"]
    assert len(token) >= 32
    assert (first["state"], first["position"], first["waitSeconds"]) == ("waiting", 3, 36)
    assert anon.get(f"{BASE}/mine", headers={TOKEN: token}).json()["planetScan"]["scan"] == first
    assert listed(anon) == []

    partner.queued = False
    assert look(anon, token)["scan"]["state"] == "waiting"
    assert len(partner.requests) == 1
    rested(db)
    done = look(anon, token)
    assert done["scan"]["state"] == "done"
    listing = done["listing"]
    assert listing["starCode"] == CODE and listing["name"] == "Mochi"
    assert listing["crops"] == [{"id": "tomato", "price": 40}, {"id": "wheat", "price": 10}]
    assert listing["source"] == "scanned"
    assert listing["scan"]["stockCount"] == 51
    assert listing["scan"]["by"] == "Glenn's Goods"
    offer = next(crop for crop in read_board(anon)["crops"] if crop["id"] == "tomato")["offers"][0]
    assert offer["source"] == "scanned" and offer["scan"]["stockCount"] == 51
    public = anon.get("/v1/market/board", params={"server": "europe"}).text
    for private in ("retryAt", "keep", "reason", token, "planetScan"):
        assert private not in public
    assert db.scalars(select(MarketObservation)).all() == []


def test_prices_are_held_in_the_range_and_a_missing_one_is_left_out(anon, db, stocked, partner):
    crops = ((1, "Tomato", 4), (2, "Wheat", 90), (3, "Pumpkin", None), (4, "Unknown", 9))
    partner.planets[CODE] = partner.planet(CODE, crops)
    open_market(db, THREE_CROPS)
    token = scan(anon)["token"]
    listing = look(anon, token)["listing"]
    assert listing["crops"] == [{"id": "tomato", "price": 12}, {"id": "wheat", "price": 24}]

    kept = post(anon, token=token, crops=listing["crops"], shop=["furniture.star-lamp"])
    assert kept.status_code == 200, kept.text
    assert kept.json()["listing"]["source"] == "scanned"
    assert kept.json()["listing"]["scan"] == listing["scan"]
    assert kept.json()["token"] is None
    assert post(anon, token=token, crops=listing["crops"][:1], shop=[]).status_code == 422


def test_a_scan_stores_and_shows_only_released_crops_and_items(anon, db, stocked, partner):
    crops = ((1, "Tomato", 40), (2, "Secret Berry", 20))
    partner.planets[CODE] = partner.planet(CODE, crops)
    token = scan(anon)["token"]
    stored = db.scalars(select(MarketListing)).one()
    assert stored.crops == [{"id": "tomato", "price": 40}]
    db.execute(
        update(MarketListing).values(
            crops=[*stored.crops, {"id": "berry", "price": 20}],
            shop=["furniture.star-lamp", "furniture.hidden-throne"],
            shop_saved_at=datetime.now(UTC),
        )
    )
    db.commit()
    shown = look(anon, token)["listing"]
    assert shown["crops"] == [{"id": "tomato", "price": 40}]
    assert shown["shop"] == ["furniture.star-lamp"]
    kept = post(anon, token=token, crops=shown["crops"], shop=shown["shop"])
    assert kept.status_code == 200 and kept.json()["listing"]["source"] == "scanned"


def test_a_planet_that_buys_only_held_crops_is_not_listed(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(CODE, ((2, "Secret Berry", 20),))
    failed = scan(anon)["scan"]
    assert (failed["state"], failed["reason"]) == ("failed", "noPrices")
    assert db.scalars(select(MarketListing)).all() == []


def test_a_price_of_zero_is_the_lowest_one(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 0, -100), (2, "Wheat", 6)))
    token = scan(anon)["token"]
    assert look(anon, token)["listing"]["crops"] == [
        {"id": "tomato", "price": 12},
        {"id": "wheat", "price": 6},
    ]


def test_a_scanned_listing_is_edited_under_the_rules_of_every_listing(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 4), (2, "Wheat", 10)))
    token = scan(anon)["token"]
    crops = [{"id": "tomato", "price": 12}, {"id": "wheat", "price": 11}]
    for shop in ([], ["furniture.star-lamp"]):
        edited = post(anon, token=token, crops=crops, shop=shop)
        assert edited.status_code == 200, edited.text
        assert edited.json()["listing"]["source"] == "player"
    as_read = [{"id": "tomato", "price": 4}, {"id": "wheat", "price": 11}]
    assert post(anon, token=token, crops=as_read).status_code == 422


def test_a_scan_kept_from_before_the_range_rule_is_shown_inside_it(anon, db, stocked, partner):
    token = scan(anon)["token"]
    db.execute(update(MarketListing).values(crops=[{"id": "tomato", "price": 4}]))
    db.commit()
    shown = look(anon, token)["listing"]
    assert shown["crops"] == [{"id": "tomato", "price": 12}]
    kept = post(anon, token=token, crops=shown["crops"], shop=["furniture.star-lamp"])
    assert kept.status_code == 200 and kept.json()["listing"]["source"] == "scanned"


@pytest.mark.parametrize("hours", [6, 30])
@pytest.mark.parametrize("code", ["USA-ABCD1234", CODE, "ASIA-ABCD1234", "THM-ABCD1234"])
def test_a_scan_ends_on_the_clock_of_its_server(anon, db, stocked, partner, code, hours):
    server = star_code_server(code)
    partner.planets[code] = partner.planet(code, resets=resets(hours, stock_hours=hours + 18))
    now = datetime.now(UTC)
    token = scan(anon, code)["token"]
    shown = look(anon, token)["listing"]["scan"]
    prices, stock = market.PRICE_CHANGE_LOCAL_HOURS, market.RESET_LOCAL_HOURS
    assert datetime.fromisoformat(shown["cropsUntil"]) == market.next_turn(server, prices, now)
    assert datetime.fromisoformat(shown["stockUntil"]) == market.next_turn(server, stock, now)


def test_a_reading_the_partner_calls_over_still_counts_until_our_change(
    anon, db, stocked, partner, monkeypatch
):
    changed = datetime.now(UTC) - timedelta(hours=8)
    monkeypatch.setattr(market, "last_price_change", lambda server, at=None: changed)
    partner.planets[CODE] = partner.planet(CODE, resets=resets(hours=-1, stock_hours=1))
    assert scan(anon)["scan"]["state"] == "done"


def test_editing_a_price_makes_the_listing_player_reported(anon, db, stocked, partner):
    token = scan(anon)["token"]
    crops = [{"id": "tomato", "price": 41}, {"id": "wheat", "price": 10}]
    listing = post(anon, token=token, crops=crops).json()["listing"]
    assert listing["source"] == "player" and listing["scan"] is None


@pytest.mark.parametrize(
    ("why", "reason"),
    [
        ("door", "closed"),
        ("not_found", "gone"),
        ("revoked", "gone"),
        ("shape", "shape"),
        ("server", "shape"),
        ("later", "busy"),
        ("day", "daily"),
        ("down", "down"),
        ("something-new", "down"),
    ],
)
def test_a_failed_scan_leaves_the_listing_and_is_remembered(
    anon, db, stocked, partner, why, reason
):
    token = post(anon).json()["token"]
    partner.failure = why
    failed = scan(anon, token=token)["scan"]
    assert (failed["state"], failed["reason"]) == ("failed", reason)
    wait = datetime.fromisoformat(failed["retryAt"]) - datetime.now(UTC)
    assert timedelta(minutes=9) < wait <= timedelta(minutes=10)
    assert "why" not in failed
    assert scan(anon, token=token)["scan"] == failed
    assert len(partner.requests) == 1
    assert listed(anon)[0]["crops"] == [{"id": "tomato", "price": 40}]
    partner.failure = None
    assert scan(anon, OTHER, token=token)["scan"]["state"] == "done"


@pytest.mark.parametrize(
    ("answer", "reason", "seconds"),
    [
        ((409, {"status": "failed", "why": "many"}, {}), "full", 60),
        ((429, {"status": "failed", "why": "cooldown"}, {"Retry-After": "300"}), "busy", 300),
        ((422, "Send a Star Code.", {}), "shape", 60),
        ((401, "No.", {}), "down", 60),
        ((503, "No.", {}), "down", 60),
    ],
)
def test_a_refused_scan_says_when_to_try_again(anon, db, stocked, partner, answer, reason, seconds):
    partner.refuse = answer
    failed = scan(anon)["scan"]
    assert failed["reason"] == reason
    wait = (datetime.fromisoformat(failed["retryAt"]) - datetime.now(UTC)).total_seconds()
    assert seconds - 5 < wait <= seconds


def test_no_answer_never_leaks_the_key_or_the_code(anon, db, stocked, partner, caplog):
    caplog.set_level(logging.INFO)
    partner.refuse = (403, "No.", {})
    scan(anon)
    assert "GG_API_KEY" in caplog.text
    assert KEY not in caplog.text and CODE not in caplog.text


def test_a_short_outage_while_waiting_does_not_fail_the_scan(anon, db, stocked, partner):
    partner.queued = True
    token = scan(anon)["token"]
    partner.down = True
    rested(db)
    assert look(anon, token)["scan"]["state"] == "waiting"
    old = datetime.now(UTC) - timedelta(minutes=3)
    db.execute(update(PlanetScan).values(checked_at=old, answered_at=old))
    db.commit()
    assert look(anon, token)["scan"]["reason"] == "down"


def test_a_lost_job_is_sent_once_more_and_then_given_up(anon, db, stocked, partner):
    partner.queued = partner.lose = True
    token = scan(anon)["token"]
    rested(db)
    assert look(anon, token)["scan"]["state"] == "waiting"
    assert len(partner.submitted) == 2
    rested(db)
    lost = look(anon, token)["scan"]
    assert lost["reason"] == "lost"
    assert datetime.fromisoformat(lost["retryAt"]) <= datetime.now(UTC)
    assert len(partner.submitted) == 2


def test_a_scan_is_given_up_after_half_an_hour(anon, db, stocked, partner):
    partner.queued = True
    token = scan(anon)["token"]
    for minutes, expected in ((6, ("waiting", True)), (31, ("failed", False))):
        started = datetime.now(UTC) - timedelta(minutes=minutes)
        db.execute(update(PlanetScan).values(started_at=started))
        rested(db)
        shown = look(anon, token)["scan"]
        assert (shown["state"], shown["slow"]) == expected


def test_a_scan_from_before_the_price_change_is_listed_by_default(anon, db, stocked, partner):
    assert Settings.model_fields["market_old_readings"].default == "show"
    old, crops = read_before_the_change(), ((1, "Tomato", 90), (2, "Wheat", 10))
    partner.planets[CODE] = partner.planet(CODE, crops, resets=old)
    started, now = scan(anon), datetime.now(UTC)
    assert started["scan"]["state"] == "done"
    listing = look(anon, started["token"])["listing"]
    assert listing["crops"] == [{"id": "tomato", "price": 48}, {"id": "wheat", "price": 10}]
    change = market.next_turn("europe", market.PRICE_CHANGE_LOCAL_HOURS, now)
    assert datetime.fromisoformat(listing["scan"]["cropsUntil"]) == change


def test_a_scan_from_before_the_price_change_is_refused_when_hidden(
    anon, db, stocked, partner, monkeypatch
):
    monkeypatch.setattr(get_settings(), "market_old_readings", "hide")
    partner.planets[CODE] = partner.planet(CODE, resets=read_before_the_change())
    refused = scan(anon)["scan"]
    assert refused["reason"] == "oldPrices" and listed(anon) == []
    wait = datetime.fromisoformat(refused["retryAt"]) - datetime.now(UTC)
    assert timedelta(minutes=9) < wait <= timedelta(minutes=10)


def test_a_kept_planet_waits_until_the_partner_reads_it_again(
    anon, db, stocked, partner, monkeypatch
):
    monkeypatch.setattr(get_settings(), "market_old_readings", "hide")
    token = scan(anon, keep=True)["token"]
    changed = datetime.now(UTC) - timedelta(minutes=2)
    monkeypatch.setattr(market, "last_price_change", lambda server, at=None: changed)
    old = resets(hours=2, stock_hours=24)
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 33),), resets=old)
    due(db)
    planet_scan.run_pass(cli.database.SessionLocal)
    state = look(anon, token)
    assert state["listing"]["crops"] == [] and state["keep"]["missed"] is False
    db.expire_all()
    again = db.scalars(select(PlanetKeep)).one().next_at
    assert again == datetime.fromtimestamp(old["prices"], UTC) + planet_scan.AFTER_CHANGE


def test_the_item_count_of_an_old_reading_is_left_out(anon, db, stocked, partner, monkeypatch):
    now = datetime.now(UTC)
    monkeypatch.setattr(market, "last_price_change", lambda server, at=None: now - DAY)
    monkeypatch.setattr(market, "last_reset", lambda server, at=None: now - timedelta(hours=3))
    counts = {}
    for name, prices, stock in (("old", 1, 20), ("prices", 4, 20), ("stock", 1, 22)):
        partner.planets[CODE] = partner.planet(CODE, resets=resets(prices, stock))
        token = scan(anon, ip=f"10.0.0.{prices + stock}")["token"]
        counts[name] = look(anon, token)["listing"]["scan"]["stockCount"]
    assert counts == {"old": None, "prices": 51, "stock": 51}


@pytest.mark.parametrize(
    "greenmarket",
    [
        {"open": False, "crops": [{"item_id": 1, "name": "Tomato", "coin": 20}]},
        {"open": True, "crops": [{"item_id": 1, "name": "Tomato", "coin": None}]},
        {"open": True, "crops": []},
    ],
)
def test_a_planet_without_prices_is_not_listed(anon, db, stocked, partner, greenmarket):
    partner.planets[CODE] = partner.planet(CODE, greenmarket=greenmarket)
    assert scan(anon)["scan"]["reason"] == "noPrices"
    assert listed(anon) == []


def test_an_answer_for_another_planet_is_not_listed(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(OTHER)
    assert scan(anon)["scan"]["reason"] == "down"
    assert listed(anon) == []


def test_pressing_twice_joins_and_stopping_ignores_the_answer(anon, db, stocked, partner):
    partner.queued = True
    token = scan(anon)["token"]
    assert scan(anon, token=token)["scan"]["state"] == "waiting"
    assert len(partner.submitted) == 1
    stopped = change(anon, "stop", token)
    assert stopped.status_code == 200 and stopped.json()["scan"] is None
    partner.queued = False
    rested(db)
    assert look(anon, token)["listing"] is None
    planet_scan.run_pass(cli.database.SessionLocal)
    assert listed(anon) == []


def test_a_failure_is_put_away_once_seen(anon, db, stocked, partner):
    partner.failure = "door"
    token = scan(anon)["token"]
    assert look(anon, token)["scan"]["reason"] == "closed"
    change(anon, "stop", token)
    assert look(anon, token)["scan"] is None
    assert scan(anon, token=token)["scan"]["reason"] == "closed"
    assert len(partner.requests) == 1


def test_a_scan_replaces_typed_prices_and_keeps_items_and_name(anon, db, stocked, partner):
    typed = post(anon, crops=[{"id": "tomato", "price": 13}]).json()
    token = typed["token"]
    two_minutes = datetime.now(UTC) - timedelta(minutes=2)
    db.execute(update(MarketListing).values(saved_at=two_minutes))
    db.commit()
    current = two_minutes >= market.last_reset("europe")
    scan(anon, token=token, name="Someone else")
    listing = look(anon, token)["listing"]
    assert listing["id"] == typed["listing"]["id"]
    assert listing["name"] == "Mochi" and listing["source"] == "scanned"
    assert listing["shop"] == (["furniture.star-lamp"] if current else [])
    if current:
        offer = read_board(anon)["shop"][0]["offers"][0]
        assert offer["source"] == "player" and offer["scan"] is None
        assert datetime.fromisoformat(offer["savedAt"]) == two_minutes

    scan(anon, OTHER, token=token)
    moved = look(anon, token)["listing"]
    assert (moved["starCode"], moved["name"], moved["shop"]) == (OTHER, "Mochi", [])


def test_scanned_prices_win_over_a_newer_typed_listing(anon, db, stocked, partner):
    scan(anon, ip="10.0.0.1")
    typed = post(anon, ip="10.0.0.2", crops=[{"id": "tomato", "price": 48}]).json()
    shown = read_board(anon)
    tomato = next(crop for crop in shown["crops"] if crop["id"] == "tomato")
    assert shown["planets"] == 1 and tomato["best"] == 40
    assert [offer["source"] for offer in tomato["offers"]] == ["scanned"]
    assert shown["shop"][0]["offers"][0]["listingId"] == typed["listing"]["id"]


def test_scanned_prices_leave_the_board_after_the_change(anon, db, stocked, partner):
    token = scan(anon)["token"]
    ended = datetime.now(UTC) - timedelta(seconds=1)
    db.execute(update(MarketListing).values(crops_until=ended, stock_until=ended))
    db.commit()
    assert read_board(anon)["crops"] == []
    own = look(anon, token)["listing"]
    assert own["cropsExpired"] is True and own["crops"] == [] and own["source"] == "scanned"
    assert own["scan"]["stockCount"] is None


def test_typing_a_listing_during_the_first_scan_keeps_the_scan(anon, db, stocked, partner):
    partner.queued = True
    token = scan(anon)["token"]
    assert post(anon, token=token).json()["token"] is None
    partner.queued = False
    rested(db)
    assert look(anon, token)["listing"]["source"] == "scanned"


def test_a_member_takes_over_what_the_device_scanned(anon, login, db, stocked, partner):
    token = scan(anon, keep=True)["token"]
    member = login("member")
    assert look(member, token)["listing"]["starCode"] == CODE
    scan(member, OTHER, token=token)
    stored = db.scalars(select(MarketListing)).one()
    assert stored.user_id is not None and stored.star_code == OTHER
    assert db.scalars(select(PlanetScan)).one().user_id == stored.user_id
    assert db.scalars(select(PlanetKeep)).all() == []
    assert look(anon, token)["listing"] is None


def test_the_keep_setting_moves_to_the_account_with_a_longer_end(anon, login, db, stocked, partner):
    token = scan(anon, keep=True)["token"]
    keep = db.scalars(select(PlanetKeep)).one()
    assert keep.until - keep.kept_since == timedelta(days=7)
    member = login("member")
    scan(member, token=token)
    db.expire_all()
    keep = db.scalars(select(PlanetKeep)).one()
    assert keep.user_id is not None and keep.until - keep.kept_since == timedelta(days=14)


def test_keeping_a_planet_tells_the_partner_once_on_and_once_off(anon, db, stocked, partner):
    def run():
        planet_scan.run_pass(cli.database.SessionLocal)

    token = scan(anon)["token"]
    run()
    assert partner.submitted == [{"code": CODE}]
    kept = change(anon, "keep", token, keep=True).json()["keep"]
    assert kept["starCode"] == CODE and kept["ended"] is False
    run()
    run()
    assert partner.submitted[1:] == [{"code": CODE, "autolist": True}]
    scan(anon, token=token)
    assert look(anon, token)["keep"]["starCode"] == CODE

    assert anon.post(f"{BASE}/mine/delete", headers={TOKEN: token}).status_code == 200
    run()
    run()
    assert partner.submitted[2:] == [{"code": CODE}, {"code": CODE, "autolist": False}]
    assert db.scalars(select(PlanetKeepFlag)).all() == []


def test_the_partner_keeps_a_planet_until_the_last_owner_lets_go(anon, db, stocked, partner):
    first = scan(anon, ip="10.0.0.1", keep=True)["token"]
    second = scan(anon, ip="10.0.0.2", keep=True)["token"]
    planet_scan.run_pass(cli.database.SessionLocal)
    change(anon, "keep", first, keep=False)
    planet_scan.run_pass(cli.database.SessionLocal)
    assert [body for body in partner.submitted if body.get("autolist") is False] == []
    change(anon, "keep", second, keep=False)
    planet_scan.run_pass(cli.database.SessionLocal)
    assert partner.submitted[-1] == {"code": CODE, "autolist": False}


def due(db):
    db.execute(update(PlanetKeep).values(next_at=datetime.now(UTC) - timedelta(seconds=1)))
    old = datetime.now(UTC) - timedelta(minutes=5)
    db.execute(update(MarketListing).values(scanned_at=old, crops_until=old, saved_at=old))
    db.commit()


def test_a_kept_planet_is_read_again_after_a_price_change(anon, db, stocked, partner):
    token = scan(anon, keep=True)["token"]
    due(db)
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 33),))
    planet_scan.run_pass(cli.database.SessionLocal)
    state = look(anon, token)
    assert state["listing"]["crops"] == [{"id": "tomato", "price": 33}]
    assert state["listing"]["cropsExpired"] is False
    assert state["scan"] is None
    db.expire_all()
    assert db.scalars(select(PlanetKeep)).one().next_at > datetime.now(UTC)


def test_a_kept_planet_ends_after_four_misses(anon, db, stocked, partner):
    token = scan(anon, keep=True)["token"]
    planet_scan.run_pass(cli.database.SessionLocal)
    partner.failure = "door"
    for miss in range(1, 5):
        due(db)
        planet_scan.run_pass(cli.database.SessionLocal)
        state = look(anon, token)
        assert state["scan"] is None
        assert state["keep"]["missed"] is (miss < 4) and state["keep"]["ended"] is (miss == 4)
    planet_scan.run_pass(cli.database.SessionLocal)
    assert partner.submitted[-1] == {"code": CODE, "autolist": False}


def test_a_kept_planet_ends_when_its_code_is_gone(anon, db, stocked, partner):
    token = scan(anon, keep=True)["token"]
    partner.failure = "revoked"
    due(db)
    planet_scan.run_pass(cli.database.SessionLocal)
    assert look(anon, token)["keep"]["ended"] is True


def test_an_outage_is_tried_again_without_counting_as_a_miss(anon, db, stocked, partner):
    token = scan(anon, keep=True)["token"]
    due(db)
    partner.down = True
    planet_scan.run_pass(cli.database.SessionLocal)
    assert look(anon, token)["keep"]["missed"] is False
    db.expire_all()
    wait = db.scalars(select(PlanetKeep)).one().next_at - datetime.now(UTC)
    assert timedelta(0) < wait <= timedelta(minutes=1)


def test_a_waiting_scan_finishes_without_the_browser(anon, db, stocked, partner):
    partner.queued = True
    scan(anon)
    partner.queued = False
    rested(db)
    assert cli.main(["planet-scans"]) == 0
    assert [entry["starCode"] for entry in listed(anon)] == [CODE]


def test_old_scans_and_ended_keeps_are_forgotten(anon, db, stocked, partner):
    scan(anon, keep=True)
    old = datetime.now(UTC) - timedelta(hours=25)
    db.execute(update(PlanetScan).values(finished_at=old))
    db.execute(update(PlanetKeep).values(until=old))
    db.commit()
    planet_scan.run_pass(cli.database.SessionLocal)
    db.expire_all()
    assert db.scalars(select(PlanetScan)).all() == []
    assert db.scalars(select(PlanetKeep)).all() == []


def test_a_device_scans_three_times_in_ten_minutes(anon, db, stocked, partner):
    token = scan(anon)["token"]
    assert [scan(anon, token=token)["scan"]["state"] for _ in range(2)] == ["done", "done"]
    refused = scan(anon, token=token)["scan"]
    assert (refused["state"], refused["reason"]) == ("failed", "limit")
    assert datetime.fromisoformat(refused["retryAt"]) > datetime.now(UTC)
    assert len(partner.submitted) == 3


def test_a_device_scans_three_star_codes_a_day(anon, db, stocked, partner):
    token = None
    for at in range(3):
        token = scan(anon, f"EUR-AAAA000{at}", token=token)["token"] or token
    write_limiter._hits = {
        key: hits for key, hits in write_limiter._hits.items() if not key.startswith("planet-scan:")
    }
    assert scan(anon, "EUR-AAAA0009", token=token)["scan"]["reason"] == "dayCodes"
    assert scan(anon, "EUR-AAAA0001", token=token)["scan"]["state"] == "done"


def test_an_address_makes_five_new_listings_a_day_before_anything_is_sent(
    anon, login, db, stocked, partner
):
    for _ in range(5):
        assert scan(anon)["scan"]["state"] == "done"
    sent = len(partner.requests)
    refused = scan(anon)
    assert refused["scan"]["reason"] == "newListings" and refused["token"] is None
    assert len(partner.requests) == sent
    assert scan(login("member"))["scan"]["state"] == "done"


def test_the_whole_site_has_forty_scans_waiting_at_most(anon, db, stocked, partner, monkeypatch):
    monkeypatch.setattr(planet_scan, "SCANS_AT_ONCE", 1)
    partner.queued = True
    scan(anon)
    assert scan(anon, OTHER)["scan"]["reason"] == "full"
    assert len(partner.requests) == 1


def test_a_scan_has_to_come_from_the_site(anon, login, db, stocked, partner):
    cross = {"Origin": "https://elsewhere.example"}
    body = {"starCode": CODE}
    assert anon.post(f"{BASE}/planet-scan", json=body, headers=cross).status_code == 403
    member = login("member")
    assert member.client.post(f"{BASE}/planet-scan", json=body).status_code == 403
    assert anon.post(f"{BASE}/planet-scan", json={"starCode": "nonsense"}).status_code == 422
    assert anon.post(f"{BASE}/planet-scan/stop", json={}).status_code == 401
    assert partner.requests == []


def test_a_bot_scans_for_a_person(make_bot, anon, db, stocked, partner):
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    ref = {"ownerRef": "1234567890"}
    started = scan(bot, keep=True, **ref)
    assert started["token"] is None and started["scan"]["state"] == "done"
    state = bot.get(f"{BASE}/planet-scan", params=ref).json()
    assert state["keepDays"] == 14 and state["keep"]["starCode"] == CODE
    assert state["listing"]["source"] == "scanned"
    assert bot.post(f"{BASE}/planet-scan", json={"starCode": CODE}).status_code == 403
    assert change(bot, "keep", keep=False, **ref).json()["keep"] is None
    assert change(anon, "stop", **ref).status_code == 403
    for _ in range(planet_scan.POLLS_PER_MINUTE - 1):
        assert bot.get(f"{BASE}/planet-scan", params=ref).status_code == 200
    assert bot.get(f"{BASE}/planet-scan", params=ref).status_code == 429
    other = bot.get(f"{BASE}/planet-scan", params={"ownerRef": "9876543210"})
    assert other.status_code == 200 and other.json()["listing"] is None
    weak = make_bot(name="weak", scopes=())
    assert weak.get(f"{BASE}/planet-scan", params=ref).status_code == 403


def test_the_share_card_says_when_its_prices_were_scanned(anon, db, stocked, partner):
    token = scan(anon)["token"]
    listing = look(anon, token)["listing"]
    card = anon.get(f"{BASE}/listings/{listing['id']}/card").json()
    assert card["scanned"] is True
    typed = post(anon, ip="10.0.0.9", starCode=OTHER).json()["listing"]
    assert anon.get(f"{BASE}/listings/{typed['id']}/card").json()["scanned"] is False


def lookup(who, uid="600000001", server="europe", **extra):
    return who.post(f"{BASE}/official-posts", json={"server": server, "uid": uid}, **extra)


def test_official_posts_are_shown_and_never_stored(anon, db, stocked, partner, caplog):
    caplog.set_level(logging.INFO)
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                {
                    "key": "furniture.30219",
                    "kind": "furniture",
                    "visibility": "public",
                    "slug": "lamp",
                    "name": {"eng": "Lamp"},
                    "description": {"eng": "Lamp."},
                    "game": {"category": "functional"},
                }
            ],
        },
    )
    db.commit()
    partner.posts = {
        "checked_at": 1_798_668_455,
        "posts": [
            {"item_id": 30219, "name": "Lamp", "price": 18, "code": CODE},
            {"item_id": 777, "name": "Odd Thing", "price": 5, "code": "not a code"},
        ],
    }
    found = lookup(anon)
    assert found.status_code == 200, found.text
    body = found.json()
    assert body["readAt"].startswith("2026-12-30")
    assert body["posts"][0]["item"]["slug"] == "lamp" and body["posts"][0]["starCode"] == CODE
    assert body["posts"][1] == {"name": "Odd Thing", "price": 5, "starCode": None, "item": None}
    assert "600000001" not in caplog.text
    tables = db.scalars(
        text("select table_name from information_schema.tables where table_schema = 'public'")
    ).all()
    for table in tables:
        held = db.scalar(
            text(f"select count(*) from \"{table}\" t where t::text like '%600000001%'")
        )
        assert held == 0, table


def test_official_posts_tell_not_read_from_nothing_posted(anon, db, stocked, partner):
    assert lookup(anon).json() == {"server": "europe", "readAt": None, "posts": []}
    partner.posts["checked_at"] = 1_798_668_455
    assert lookup(anon).json()["readAt"] is not None
    assert lookup(anon, uid="12345").status_code == 422
    partner.down = True
    assert lookup(anon).status_code == 503


def test_official_posts_are_limited(anon, make_bot, db, stocked, partner):
    for _ in range(planet_scan.POST_LOOKUPS_PER_MINUTE):
        assert lookup(anon).status_code == 200
    assert lookup(anon).status_code == 429
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    assert lookup(bot).status_code == 403


def test_deleting_an_account_stops_keeping_its_planet(login, db, stocked, partner):
    member = login("member")
    scan(member, keep=True)
    planet_scan.run_pass(cli.database.SessionLocal)
    db.delete(db.scalars(select(User)).one())
    db.commit()
    planet_scan.run_pass(cli.database.SessionLocal)
    assert partner.submitted[-1] == {"code": CODE, "autolist": False}


def passes(times=1):
    for _ in range(times):
        planet_scan.run_pass(cli.database.SessionLocal)


def flags_due(db):
    db.execute(update(PlanetKeepFlag).values(next_at=datetime.now(UTC) - timedelta(seconds=1)))
    db.commit()


def signals(partner):
    return [body["autolist"] for body in partner.submitted if "autolist" in body]


REFUSALS = [
    (429, {"status": "failed", "why": "day"}, {}),
    (429, {"status": "failed", "why": "cooldown"}, {"Retry-After": "120"}),
    (409, {"status": "failed", "why": "many"}, {}),
    (409, {"status": "failed", "why": "door"}, {}),
    (400, {"status": "failed", "why": "something-new"}, {}),
    (401, "No.", {}),
    (503, "No.", {}),
]


@pytest.mark.parametrize("refusal", REFUSALS)
def test_turning_keep_off_is_repeated_until_the_partner_takes_it(
    anon, db, stocked, partner, refusal
):
    token = scan(anon, keep=True)["token"]
    passes()
    assert partner.auto == {CODE}
    change(anon, "keep", token, keep=False)
    partner.refuse = refusal
    passes()
    assert signals(partner) == [True, False] and partner.auto == {CODE}
    passes()
    assert signals(partner) == [True, False]
    partner.refuse = None
    db.execute(text("delete from planet_scan_pauses"))
    flags_due(db)
    passes(2)
    assert signals(partner) == [True, False, False] and partner.auto == set()
    assert db.scalars(select(PlanetKeepFlag)).all() == []


def test_turning_keep_off_is_repeated_while_an_earlier_request_is_in_line(
    anon, db, stocked, partner
):
    token = scan(anon, keep=True)["token"]
    partner.queued = True
    passes()
    change(anon, "keep", token, keep=False)
    passes()
    partner.queued = False
    partner.auto.add(CODE)
    flags_due(db)
    passes(2)
    assert partner.auto == set()
    assert signals(partner)[-1] is False
    assert db.scalars(select(PlanetKeepFlag)).all() == []


@pytest.mark.parametrize("refusal", REFUSALS[:-1])
def test_a_choice_made_elsewhere_is_never_turned_off(anon, db, stocked, partner, refusal):
    partner.auto = {CODE}
    token = scan(anon, keep=True)["token"]
    partner.refuse = refusal
    passes()
    change(anon, "keep", token, keep=False)
    partner.refuse = None
    db.execute(text("delete from planet_scan_pauses"))
    db.commit()
    flags_due(db)
    passes(2)
    assert False not in signals(partner) and partner.auto == {CODE}


def test_an_unanswered_request_that_may_have_arrived_is_taken_back(anon, db, stocked, partner):
    token = scan(anon, keep=True)["token"]
    partner.refuse = REFUSALS[-1]
    passes()
    change(anon, "keep", token, keep=False)
    partner.refuse = None
    flags_due(db)
    passes()
    assert signals(partner) == [True, False]


def test_stuck_signals_do_not_block_the_others(anon, db, stocked, partner, monkeypatch):
    monkeypatch.setattr(planet_scan, "FLAGS_PER_PASS", 1)
    first = scan(anon, ip="10.0.0.1", keep=True)["token"]
    second = scan(anon, OTHER, ip="10.0.0.2", keep=True)["token"]
    passes(2)
    assert partner.auto == {CODE, OTHER}
    for token in (first, second):
        change(anon, "keep", token, keep=False)
    partner.refuse = REFUSALS[3]
    passes()
    partner.refuse = None
    passes()
    assert len(partner.auto) == 1


def test_scans_of_visitors_do_not_hold_back_kept_planets(anon, db, stocked, partner, monkeypatch):
    monkeypatch.setattr(planet_scan, "AUTOMATIC_AT_ONCE", 1)
    scan(anon, ip="10.0.0.1", keep=True)
    partner.queued = True
    scan(anon, OTHER, ip="10.0.0.2")
    due(db)
    sent = len(partner.submitted)
    passes()
    assert {"code": CODE} in partner.submitted[sent:]
    monkeypatch.setattr(planet_scan, "SCANS_AT_ONCE", 2)
    assert scan(anon, "EUR-QQQQ1111", ip="10.0.0.3")["scan"]["state"] == "waiting"


def test_a_full_line_of_rereads_does_not_hold_back_the_off_signal(
    anon, db, stocked, partner, monkeypatch
):
    token = scan(anon, ip="10.0.0.1", keep=True)["token"]
    scan(anon, OTHER, ip="10.0.0.2", keep=True)
    passes()
    change(anon, "keep", token, keep=False)
    due(db)
    monkeypatch.setattr(planet_scan, "AUTOMATIC_AT_ONCE", 0)
    passes()
    assert partner.auto == {OTHER}


def test_a_crowded_partner_keeps_the_scan_and_is_left_alone(anon, db, stocked, partner):
    partner.queued = True
    token = scan(anon)["token"]
    partner.refuse_polls = (429, {"status": "failed", "why": "cooldown"}, {"Retry-After": "300"})
    rested(db)
    assert look(anon, token)["scan"]["state"] == "waiting"
    asked = len(partner.requests)
    rested(db)
    passes()
    assert look(anon, token)["scan"]["state"] == "waiting"
    assert len(partner.requests) == asked
    db.expire_all()
    wait = db.scalars(select(PlanetScan)).one().retry_at - datetime.now(UTC)
    assert timedelta(seconds=290) < wait <= timedelta(seconds=300)

    partner.refuse_polls, partner.queued = None, False
    db.execute(update(PlanetScan).values(retry_at=datetime.now(UTC)))
    rested(db)
    assert look(anon, token)["scan"]["state"] == "done"
    assert len(partner.submitted) == 1


def test_a_lost_job_waits_when_it_cannot_be_sent_again(anon, db, stocked, partner):
    partner.queued = partner.lose = True
    token = scan(anon)["token"]
    partner.refuse = REFUSALS[1]
    rested(db)
    assert look(anon, token)["scan"]["state"] == "waiting"


def test_a_running_job_counts_as_working(anon, db, stocked, partner):
    partner.queued = True
    token = scan(anon)["token"]
    answer = partner.answer
    partner.answer = lambda number, code: {**answer(number, code), "status": "running"}
    rested(db)
    assert look(anon, token)["scan"]["state"] == "working"


def test_every_start_is_limited_even_when_it_only_joins(anon, make_bot, db, stocked, partner):
    partner.queued = True
    token = scan(anon)["token"]
    for _ in range(planet_scan.ATTEMPTS_PER_MINUTE - 1):
        assert scan(anon, token=token)["scan"]["state"] == "waiting"
    refused = anon.post(f"{BASE}/planet-scan", json={"starCode": CODE}, headers={TOKEN: token})
    assert refused.status_code == 429
    assert refused.json()["reason"] == "limit" and int(refused.headers["Retry-After"]) > 0
    assert len(partner.submitted) == 1

    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    for _ in range(planet_scan.ATTEMPTS_PER_MINUTE):
        scan(bot, OTHER, ownerRef="1234567890")
    body = {"starCode": OTHER, "ownerRef": "1234567890"}
    assert bot.post(f"{BASE}/planet-scan", json=body).json()["reason"] == "limit"


@pytest.mark.parametrize("action", ["poll", "stop", "keep"])
def test_a_bot_cannot_escape_its_limit_by_naming_more_people(
    make_bot, db, stocked, partner, monkeypatch, action
):
    monkeypatch.setattr(planet_scan, "BOT_POLLS_PER_MINUTE", 3)
    monkeypatch.setattr(planet_scan, "BOT_CHANGES_PER_MINUTE", 3)
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))

    def ask(caller, person):
        ref = {"ownerRef": f"123456789{person}"}
        if action == "poll":
            return caller.get(f"{BASE}/planet-scan", params=ref).status_code
        body = {**ref, "keep": False} if action == "keep" else ref
        return change(caller, action, **body).status_code

    assert [ask(bot, person) for person in range(5)] == [200, 200, 200, 429, 429]
    assert ask(make_bot(name="other", scopes=(SCOPE_MARKET,)), 3) == 200


def test_a_slow_partner_does_not_hold_the_request(anon, db, stocked, partner, monkeypatch):
    monkeypatch.setattr(glenns_goods, "DEADLINE_SECONDS", 0.3)
    partner.delay = 1.0
    began = time.monotonic()
    started = scan(anon)
    assert time.monotonic() - began < 0.9
    assert started["scan"]["state"] == "waiting"
    assert len(partner.requests) == 1
    time.sleep(0.9)
    partner.delay = 0
    monkeypatch.setattr(glenns_goods, "DEADLINE_SECONDS", 6.0)
    rested(db)
    assert look(anon, started["token"])["scan"]["state"] == "done"


def test_a_partner_that_never_answers_is_given_up_after_two_minutes(
    anon, db, stocked, partner, monkeypatch
):
    monkeypatch.setattr(glenns_goods, "DEADLINE_SECONDS", 0.1)
    partner.delay = 0.2
    token = scan(anon)["token"]
    old = datetime.now(UTC) - timedelta(minutes=3)
    db.execute(update(PlanetScan).values(started_at=old))
    rested(db)
    assert look(anon, token)["scan"]["reason"] == "down"


def test_a_call_without_a_free_line_returns_at_once(anon, db, stocked, partner, monkeypatch):
    monkeypatch.setattr(glenns_goods, "_slots", threading.BoundedSemaphore(1))
    glenns_goods._slots.acquire()
    began = time.monotonic()
    started = scan(anon)
    assert started["scan"]["state"] == "waiting" and lookup(anon).status_code == 503
    assert time.monotonic() - began < 0.9
    assert partner.requests == []
    glenns_goods._slots.release()
    rested(db)
    assert look(anon, started["token"])["scan"]["state"] == "done"


def test_a_refused_key_stops_the_calls_until_it_is_replaced(
    anon, db, stocked, partner, monkeypatch
):
    partner.queued = True
    waiting = scan(anon, ip="10.0.0.1", keep=True)["token"]
    scan(anon, OTHER, ip="10.0.0.2")
    partner.refuse_polls = partner.refuse = (401, "No.", {})
    for refusals in range(1, planet_scan.REFUSALS_TO_PAUSE + 1):
        rested(db)
        refused = look(anon, waiting)
        assert refused["available"] is (refusals < planet_scan.REFUSALS_TO_PAUSE)
    assert refused["scan"]["reason"] == "unavailable"
    asked = len(partner.requests)
    rested(db)
    passes(3)
    assert look(anon, waiting)["scan"]["state"] == "failed"
    off = anon.post(f"{BASE}/planet-scan", json={"starCode": CODE})
    assert off.status_code == 503 and off.json()["reason"] == "unavailable"
    assert 0 < int(off.headers["Retry-After"]) <= 600
    assert lookup(anon).status_code == 503
    assert len(partner.requests) == asked
    assert {row.state for row in db.scalars(select(PlanetScan))} == {"failed"}

    monkeypatch.setattr(get_settings(), "gg_api_key", SecretStr("another-key"))
    assert anon.get(f"{BASE}/mine").json()["planetScan"]["available"] is True


@pytest.mark.parametrize("status", [401, 403])
def test_one_refused_answer_pauses_nobody_and_loses_no_scan(anon, db, stocked, partner, status):
    partner.queued = True
    waiting = scan(anon, ip="10.0.0.1")["token"]
    for _ in range(planet_scan.REFUSALS_TO_PAUSE + 1):
        partner.refuse_polls = (status, "No.", {})
        rested(db)
        refused = look(anon, waiting)
        assert refused["available"] is True and refused["scan"]["state"] == "waiting"
        partner.refuse_polls = None
        rested(db)
        assert look(anon, waiting)["scan"]["state"] == "waiting"
    partner.queued = False
    assert scan(anon, OTHER, ip="10.0.0.2")["scan"]["state"] == "done"


def test_old_refusals_do_not_add_up_and_a_pause_ends_by_itself(anon, db, stocked, partner):
    def refuse(code):
        partner.refuse = (403, "No.", {})
        failed = scan(anon, code)["scan"]
        partner.refuse = None
        return failed["reason"]

    def later(minutes):
        change = {"until": PlanetScanPause.until - timedelta(minutes=minutes)}
        db.execute(update(PlanetScanPause).values(change))
        db.commit()

    assert [refuse("EUR-AAAA0001"), refuse("EUR-AAAA0002")] == ["down", "down"]
    later(6)
    assert refuse("EUR-AAAA0003") == "down"
    assert look(anon)["available"] is True
    assert [refuse("EUR-AAAA0004"), refuse("EUR-AAAA0005")] == ["down", "unavailable"]
    assert look(anon)["available"] is False
    later(11)
    assert look(anon)["available"] is True
    assert scan(anon, ip="10.0.0.3")["scan"]["state"] == "done"
    passes()
    assert db.scalars(select(PlanetScanPause)).all() == []


@pytest.mark.parametrize("action", ["stop", "keep"])
def test_made_up_device_keys_cannot_push_out_the_limits_of_others(
    anon, db, stocked, partner, monkeypatch, action
):
    monkeypatch.setattr(write_limiter, "MAX_KEYS", 10)
    write_limiter.check("someone-else", 1)
    before = write_limiter.size()
    answers = [
        change(anon, action, token=f"made-up-{number}", keep=False)
        if action == "keep"
        else change(anon, action, token=f"made-up-{number}")
        for number in range(planet_scan.CHANGES_PER_MINUTE + 20)
    ]
    assert answers[-1].status_code == 429
    assert write_limiter.size() == before + 1
    with pytest.raises(HTTPException):
        write_limiter.check("someone-else", 1)


def test_the_device_owns_its_first_scan_before_the_partner_answers(
    make_client, db, stocked, partner
):
    visitor, reloaded = make_client(), make_client()
    token = visitor.post(f"{BASE}/device-key", json={}).json()["token"]
    partner.delay = 1.5
    with ThreadPoolExecutor(1) as pool:
        leaving = pool.submit(scan, visitor, token=token, name="Mochi")
        time.sleep(0.7)
        shown = reloaded.get(f"{BASE}/mine", headers={TOKEN: token}).json()["planetScan"]["scan"]
        assert shown is not None and shown["state"] == "waiting"
        answer = leaving.result()
    assert answer["token"] is None and answer["scan"]["state"] == "done"
    assert look(reloaded, token)["listing"]["starCode"] == CODE
    assert reloaded.post(f"{BASE}/mine/delete", headers={TOKEN: token}).status_code == 200
    assert listed(reloaded) == []


def test_only_keys_made_here_are_taken_from_a_device(anon, db, stocked, partner):
    token = anon.post(f"{BASE}/device-key", json={}).json()["token"]
    assert scan(anon, token=token)["token"] is None
    assert scan(anon, token="made-up")["token"] is not None
    assert scan(anon, token=f"{token[:-1]}x")["token"] is not None
    for _ in range(planet_scan.KEYS_PER_MINUTE - 1):
        assert anon.post(f"{BASE}/device-key", json={}).status_code == 200
    assert anon.post(f"{BASE}/device-key", json={}).status_code == 429


@pytest.mark.parametrize("codes", [(CODE, CODE), (CODE, OTHER)])
def test_two_starts_at_once_share_the_scan(make_client, db, stocked, partner, codes):
    clients = [make_client(), make_client()]
    partner.queued = True
    for round_number in range(6):
        write_limiter.reset()
        address = f"10.0.1.{round_number}"
        token = clients[0].post(f"{BASE}/device-key", json={}).json()["token"]
        together = threading.Barrier(2)

        def press(at, token=token, address=address, together=together):
            together.wait()
            headers = {TOKEN: token, "X-Real-IP": address}
            body = {"starCode": codes[at]}
            return clients[at].post(f"{BASE}/planet-scan", json=body, headers=headers)

        sent = len(partner.submitted)
        with ThreadPoolExecutor(2) as pool:
            answers = list(pool.map(press, range(2)))
        assert [answer.status_code for answer in answers] == [200, 200]
        assert {answer.json()["scan"]["state"] for answer in answers} == {"waiting"}
        charged = len(write_limiter._hits[f"planet-scan:{address}"])
        assert charged == len(set(codes))
        assert len(partner.submitted) - sent <= len(set(codes))
        rows = db.scalars(select(PlanetScan).execution_options(populate_existing=True)).all()
        assert len(rows) == round_number + 1
        db.commit()


def test_a_start_that_was_replaced_meanwhile_still_answers(anon, db, stocked, partner):
    token = anon.post(f"{BASE}/device-key", json={}).json()["token"]
    submit = partner.answer

    def replaced(number, code):
        with cli.database.SessionLocal() as other:
            other.query(PlanetScan).delete()
            other.commit()
        return submit(number, code)

    partner.answer = replaced
    assert scan(anon, token=token)["scan"]["state"] == "stopped"


def test_a_second_listing_on_the_device_is_removed_only_when_confirmed(
    anon, login, db, stocked, partner
):
    member = login("member")
    assert post(member).status_code == 200
    token = scan(anon, OTHER)["token"]
    sent = len(partner.requests)
    headers = {TOKEN: token}
    asked = member.post(f"{BASE}/planet-scan", json={"starCode": CODE}, headers=headers)
    assert asked.status_code == 409
    assert (asked.json()["reason"], asked.json()["starCode"]) == ("overwrite", OTHER)
    assert post(member, token=token).status_code == 409
    kept = member.post(f"{BASE}/planet-scan/keep", json={"keep": True}, headers=headers)
    assert kept.status_code == 409
    assert len(partner.requests) == sent and look(anon, token)["listing"]["starCode"] == OTHER

    assert scan(member, token=token, overwrite=True)["scan"]["state"] == "done"
    assert look(anon, token)["listing"] is None
    assert db.scalars(select(MarketListing.star_code)).all() == [CODE]


def test_a_finished_start_and_keep_say_what_is_listed(make_bot, db, stocked, partner):
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    ref = {"ownerRef": "1234567890"}
    done = scan(bot, keep=True, **ref)
    assert done["listing"]["starCode"] == CODE and done["keep"]["starCode"] == CODE
    kept = change(bot, "keep", keep=False, **ref).json()
    assert kept["listing"]["starCode"] == CODE and kept["keep"] is None
    assert change(bot, "stop", **ref).json()["stopped"] is False
    partner.queued = True
    waiting = scan(bot, OTHER, **ref)
    assert waiting["listing"] is None and waiting["keep"] is None
    assert change(bot, "stop", **ref).json()["stopped"] is True
    assert change(bot, "stop", **ref).json()["stopped"] is False


def test_scans_and_star_codes_of_a_day_have_their_own_reasons(make_bot, db, stocked, partner):
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    limits = planet_scan.PERSON_LIMITS

    def rest():
        write_limiter._hits = {
            key: hits
            for key, hits in write_limiter._hits.items()
            if not key.startswith(("planet-scan:", "planet-scan-try:"))
        }

    for at in range(limits.codes_per_day):
        rest()
        scan(bot, f"EUR-AAAA000{at}", ownerRef="1234567890")
    rest()
    assert scan(bot, "EUR-AAAA0009", ownerRef="1234567890")["scan"]["reason"] == "dayCodes"
    for _ in range(limits.per_day - limits.codes_per_day):
        rest()
        assert scan(bot, "EUR-AAAA0001", ownerRef="1234567890")["scan"]["state"] == "done"
    rest()
    assert scan(bot, "EUR-AAAA0001", ownerRef="1234567890")["scan"]["reason"] == "dayScans"


def test_a_price_without_its_change_is_missing(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(
        CODE, ((1, "Tomato", 4, -83), (2, "Wheat", 90, 900), (3, "Pumpkin", 50, None))
    )
    token = scan(anon)["token"]
    assert look(anon, token)["listing"]["crops"] == [
        {"id": "tomato", "price": 12},
        {"id": "wheat", "price": 24},
    ]


def test_a_scan_above_the_highest_price_counts_as_the_highest(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 140, 190), (2, "Wheat", 3, -80)))
    scan(anon, ip="10.0.0.1")
    post(anon, ip="10.0.0.2", starCode=OTHER, crops=[{"id": "tomato", "price": 13}])
    crops = {crop["id"]: crop for crop in read_board(anon)["crops"]}
    assert crops["tomato"]["best"] == 48
    assert [offer["price"] for offer in crops["tomato"]["offers"]] == [48, 13]
    assert (crops["wheat"]["best"], crops["wheat"]["offers"][0]["price"]) == (6, 6)


def test_unreleased_items_never_appear_in_official_posts(anon, db, stocked, partner):
    held = [
        ("furniture.30300", "Moon Throne", "held"),
        ("furniture.30301", "Seen Chair", "held"),
        ("furniture.30302", "Seen Chair", "public"),
        ("neighbor.90001", "Zephyrine", "held"),
        ("clothing.30303", "Quiet Hat", "dormant"),
    ]
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                {
                    "key": key,
                    "kind": key.split(".")[0],
                    "visibility": visibility,
                    "slug": f"{name.lower().replace(' ', '-')}-{key[-3:]}",
                    "name": {"eng": name},
                    "description": {"eng": f"{name}."},
                    "game": {},
                }
                for key, name, visibility in held
            ],
        },
    )
    db.commit()
    names = {
        30300: "Something",
        30303: "Quiet Hat",
        1: "moon throne",
        2: "Zephyrine's Lamp",
        3: "Seen Chair",
        4: "Plain Stool",
    }
    partner.posts = {
        "checked_at": 1_798_668_455,
        "posts": [
            {"item_id": number, "name": name, "price": 5, "code": CODE}
            for number, name in names.items()
        ],
    }
    shown = lookup(anon).json()["posts"]
    assert [(post["name"], post["item"]) for post in shown] == [
        ("Seen Chair", None),
        ("Plain Stool", None),
    ]


@pytest.mark.parametrize(
    ("address", "environment", "fits"),
    [
        ("https://glennsgoods.com", "production", True),
        ("https://glennsgoods.com/", "production", True),
        ("http://localhost:9000", "development", True),
        ("http://127.0.0.1:9000", "test", True),
        ("http://localhost:9000", "production", False),
        ("http://glennsgoods.com", "development", False),
        ("https://user:pass@glennsgoods.com", "development", False),
        ("https://", "development", False),
        ("glennsgoods.com", "development", False),
        ("https://glennsgoods.com/other?x=1", "development", False),
        ("https://glennsgoods.com:port", "development", False),
        ("", "development", False),
    ],
)
def test_the_partner_address_is_checked_at_startup(address, environment, fits):
    production = {"secret_key": "s" * 40, "cookie_secure": True}
    settings = Settings(glenns_goods_url=address, environment=environment, **production)
    if fits:
        settings.check_startup()
        return
    with pytest.raises(RuntimeError, match="MP_GLENNS_GOODS_URL"):
        settings.check_startup()


def test_error_reports_never_hold_the_device_key(monkeypatch):
    started = {}
    monkeypatch.setattr(sentry_sdk, "init", lambda **options: started.update(options))
    main._start_error_reporting("https://key@errors.example/1", "test")
    event = {
        "request": {"headers": {"X-Market-Token": "secret-key", "Accept": "text/html"}},
        "extra": {"environ": {"HTTP_X_MARKET_TOKEN": "secret-key"}},
        "contexts": {
            "scope": {"headers": [("x-market-token", "secret-key"), ("x-csrf-token", "c")]}
        },
    }
    for hook in ("before_send", "before_send_transaction"):
        cleaned = started[hook](event, {})
        assert "secret-key" not in json.dumps(cleaned)
        assert cleaned["request"]["headers"]["Accept"] == "text/html"
