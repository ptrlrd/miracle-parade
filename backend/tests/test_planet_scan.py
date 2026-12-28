import json
import logging
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import select, text, update

from app import cli
from app.config import get_settings
from app.deps import write_limiter
from app.models import (
    MarketListing,
    MarketObservation,
    PlanetKeep,
    PlanetKeepFlag,
    PlanetScan,
    User,
)
from app.services import glenns_goods, market, planet_scan
from app.services.editing import SCOPE_MARKET
from app.services.importer import import_data
from tests.test_market import MARKET_DATA, TOKEN, listed, open_market, post
from tests.test_market import board as read_board

BASE = "/api/editor/market"
CODE = "EUR-ABCD1234"
OTHER = "EUR-ZZZZ9999"
KEY = "test-partner-key"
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
    return int((datetime.now(UTC) + timedelta(hours=hours)).timestamp())


def resets(hours, stock_hours):
    return {"glenn": ahead(stock_hours), "prices": ahead(hours)}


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
                    {"item_id": number, "name": name, "coin": coin, "pct": 1, "icon": None}
                    for number, name, coin in crops
                ],
            },
            "resets": resets(hours=1, stock_hours=2),
            **changes,
        }

    def answer(self, number, code):
        job = {"id": number, "code": code, "why": None, "position": 0, "wait_s": None}
        if self.failure:
            return {**job, "status": "failed", "why": self.failure, "planet": None}
        if self.queued:
            return {**job, "status": "queued", "position": 3, "wait_s": 36, "paused": False}
        planet = self.planets.get(code) or self.planet(code)
        return {**job, "status": "ok", "paused": False, "planet": planet}

    def __call__(self, request):
        assert request.headers["authorization"] == f"Bearer {KEY}"
        body = json.loads(request.content) if request.content else None
        self.requests.append((request.method, request.url.path, body))
        if self.down:
            raise httpx.ConnectError("unreachable")
        if request.url.path == "/api/market/posts":
            return httpx.Response(200, json={"server": "x", "uid": "x", **self.posts})
        if request.method == "POST":
            if self.refuse:
                status, detail, headers = self.refuse
                return httpx.Response(status, json={"detail": detail}, headers=headers)
            self.next_id += 1
            self.jobs[self.next_id] = body["code"]
            return httpx.Response(200, json=self.answer(self.next_id, body["code"]))
        number = int(request.url.path.rsplit("/", 1)[1])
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
    return fake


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


def test_prices_are_listed_as_they_were_read(anon, db, stocked, partner):
    crops = ((1, "Tomato", 4), (2, "Wheat", 90), (3, "Pumpkin", None), (4, "Unknown", 9))
    partner.planets[CODE] = partner.planet(CODE, crops)
    open_market(db, THREE_CROPS)
    token = scan(anon)["token"]
    listing = look(anon, token)["listing"]
    assert listing["crops"] == [{"id": "tomato", "price": 4}, {"id": "wheat", "price": 90}]

    kept = post(anon, token=token, crops=listing["crops"], shop=["furniture.star-lamp"])
    assert kept.status_code == 200, kept.text
    assert kept.json()["listing"]["source"] == "scanned"
    assert kept.json()["listing"]["scan"] == listing["scan"]
    assert kept.json()["token"] is None
    assert post(anon, token=token, crops=listing["crops"][:1], shop=[]).status_code == 422


def test_a_price_of_zero_is_left_out(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 0), (2, "Wheat", 1)))
    token = scan(anon)["token"]
    assert look(anon, token)["listing"]["crops"] == [{"id": "wheat", "price": 1}]


def test_a_scanned_price_outside_the_usual_range_survives_later_edits(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 4), (2, "Wheat", 10)))
    token = scan(anon)["token"]
    crops = [{"id": "tomato", "price": 4}, {"id": "wheat", "price": 11}]
    for shop in ([], ["furniture.star-lamp"]):
        edited = post(anon, token=token, crops=crops, shop=shop)
        assert edited.status_code == 200, edited.text
        assert edited.json()["listing"]["source"] == "player"
    typed = [{"id": "tomato", "price": 5}, {"id": "wheat", "price": 11}]
    assert post(anon, token=token, crops=typed).status_code == 422
    assert post(anon, token=token, starCode=OTHER, crops=crops).status_code == 422


@pytest.mark.parametrize("server", ["america", "europe", "asia", "tw"])
def test_a_scan_ends_at_the_earlier_of_the_two_clocks(server):
    now = datetime.now(UTC)
    ours = market.next_turn(server, market.PRICE_CHANGE_LOCAL_HOURS, now)
    hours = market.PRICE_CHANGE_LOCAL_HOURS
    early, late = ours - timedelta(minutes=1), ours + timedelta(minutes=1)
    assert market.scan_end(server, hours, early, now) == early
    assert market.scan_end(server, hours, late, now) == ours
    assert market.scan_end(server, hours, None, now) == ours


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


def test_a_reading_that_already_ended_is_not_listed(anon, db, stocked, partner):
    partner.planets[CODE] = partner.planet(CODE, resets=resets(hours=-1, stock_hours=1))
    assert scan(anon)["scan"]["reason"] == "down"
    assert listed(anon) == []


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
    assert scan(anon, "EUR-AAAA0009", token=token)["scan"]["reason"] == "limitDay"
    assert scan(anon, "EUR-AAAA0001", token=token)["scan"]["state"] == "done"


def test_an_address_makes_five_new_listings_a_day_before_anything_is_sent(
    anon, db, stocked, partner
):
    for _ in range(5):
        assert scan(anon)["scan"]["state"] == "done"
    sent = len(partner.requests)
    refused = scan(anon)
    assert refused["scan"]["reason"] == "limitDay" and refused["token"] is None
    assert len(partner.requests) == sent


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
