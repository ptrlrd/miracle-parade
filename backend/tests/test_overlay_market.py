import pytest
from sqlalchemy import select

from app.config import get_settings
from app.deps import read_limiter
from app.models import MarketListing, PlanetKeep, PlanetScan, User
from app.request_text import SURROGATE_REFUSAL
from app.services import market, planet_scan
from app.services.editing import SCOPE_MARKET
from tests.test_market import (
    BROKEN_BODIES,
    HELD_WANTED,
    LISTING,
    TOKEN,
    listed,
    names_nothing_held,
    open_market,
    sent_raw,
    wanted_period,
)
from tests.test_overlay import bearer, me, signed_in_overlay
from tests.test_planet_scan import CODE, KEY, OTHER, partner, rested, stocked

SITE = "/api/editor/market"
OVERLAY = "/v1/overlay/market"
OVERLAY_ORIGIN = "overwolf-extension://some-extension-id"
SCAN = {"starCode": CODE}
CALLS = [
    ("GET", "/mine", None),
    ("POST", "/mine", LISTING),
    ("POST", "/mine/delete", {}),
    ("GET", "/catalog", None),
    ("GET", "/planet-scan", None),
    ("POST", "/planet-scan", SCAN),
    ("POST", "/planet-scan/stop", {}),
    ("POST", "/planet-scan/keep", {"keep": False}),
]
WRITES = [(path, body) for method, path, body in CALLS if method == "POST"]

__all__ = ["partner", "stocked"]


class Overlay:
    def __init__(self, client, token):
        self.client, self.token = client, token
        self.headers = {
            **bearer(token),
            "Origin": OVERLAY_ORIGIN,
            "Sec-Fetch-Site": "cross-site",
        }

    def call(self, method, path, json=None, **headers):
        extra = {"json": json} if json is not None else {}
        sent = {**self.headers, **headers}
        return self.client.request(method, f"{OVERLAY}{path}", headers=sent, **extra)

    def get(self, path, **headers):
        return self.call("GET", path, **headers)

    def post(self, path, json, **headers):
        return self.call("POST", path, json, **headers)


@pytest.fixture()
def signed_in(anon, login):
    token, member = signed_in_overlay(anon, login)
    return Overlay(anon, token), member


def answered(response):
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["access-control-allow-origin"] == "*"
    assert KEY not in response.text
    return response.json()


def test_a_listing_saved_in_the_overlay_is_the_one_on_the_site(signed_in, db, stocked):
    overlay, member = signed_in
    assert answered(overlay.get("/mine"))["listing"] is None

    saved = answered(overlay.post("/mine", LISTING))
    assert saved["token"] is None
    assert saved["listing"]["starCode"] == CODE
    assert saved["listing"]["crops"] == LISTING["crops"]
    assert answered(overlay.get("/mine")) == member.get(f"{SITE}/mine").json()
    assert db.scalars(select(MarketListing)).one().user_id == db.scalars(select(User.id)).one()

    changed = member.post(f"{SITE}/mine", json={**LISTING, "name": "Latte"}).json()["listing"]
    assert changed["id"] == saved["listing"]["id"]
    assert answered(overlay.get("/mine"))["listing"]["name"] == "Latte"

    assert answered(overlay.post("/mine/delete", {})) == {"listing": None}
    assert member.get(f"{SITE}/mine").json()["listing"] is None


def test_a_planet_is_scanned_kept_and_stopped_from_the_overlay(signed_in, db, stocked, partner):
    overlay, member = signed_in
    partner.queued = True
    started = answered(overlay.post("/planet-scan", {**SCAN, "name": "Mochi"}))
    assert started["scan"]["state"] == "waiting" and started["token"] is None
    assert started["listing"] is None and started["keep"] is None

    partner.queued = False
    rested(db)
    done = answered(overlay.get("/planet-scan"))
    assert done["scan"]["state"] == "done" and done["keepDays"] == planet_scan.MEMBER_KEEP_DAYS
    assert done["listing"]["name"] == "Mochi" and done["listing"]["source"] == "scanned"
    assert member.get(f"{SITE}/planet-scan").json() == done
    assert answered(overlay.get("/mine"))["planetScan"]["scan"] == done["scan"]

    kept = answered(overlay.post("/planet-scan/keep", {"keep": True}))
    assert kept["keep"]["starCode"] == CODE
    assert member.get(f"{SITE}/mine").json()["planetScan"]["keep"] == kept["keep"]
    assert answered(overlay.post("/planet-scan/keep", {"keep": False}))["keep"] is None

    partner.queued = True
    answered(overlay.post("/planet-scan", {"starCode": OTHER}))
    assert answered(overlay.post("/planet-scan/stop", {}))["stopped"] is True
    put_away = answered(overlay.post("/planet-scan/stop", {}))
    assert put_away["stopped"] is False and put_away["scan"] is None


@pytest.mark.parametrize(("method", "path", "body"), CALLS)
def test_only_an_overlay_token_opens_the_market_routes(
    anon, login, make_bot, db, stocked, partner, method, path, body
):
    member = login("member")
    bot = make_bot(role="admin", scopes=(SCOPE_MARKET,))
    extra = {"json": body} if body is not None else {}
    for client, headers in (
        (anon, {}),
        (anon, bearer("mpo_not-a-token")),
        (anon, {"Authorization": "Basic mpo_not-a-token"}),
        (bot.client, bot.headers),
        (member.client, {"X-CSRF-Token": member.csrf}),
    ):
        refused = client.request(method, f"{OVERLAY}{path}", headers=headers, **extra)
        assert refused.status_code == 401, (headers, refused.text)
        assert refused.json() == {"detail": "Sign in again from the overlay."}
        assert refused.headers["cache-control"] == "no-store"
    assert db.scalars(select(MarketListing)).all() == [] and partner.requests == []


def test_the_token_opens_nothing_after_signing_out(signed_in, stocked):
    overlay, _member = signed_in
    assert overlay.client.post("/v1/overlay/signout", headers=overlay.headers).status_code == 204
    assert overlay.get("/mine").status_code == 401
    assert overlay.post("/mine", LISTING).status_code == 401


@pytest.mark.parametrize("field", ["ownerRef", "owner_ref", "userId", "memberId", "token"])
@pytest.mark.parametrize(("path", "body"), WRITES)
def test_a_body_cannot_name_another_owner(signed_in, db, stocked, partner, path, body, field):
    overlay, _member = signed_in
    refused = overlay.post(path, {**body, field: "1234567890"})
    assert refused.status_code == 422, refused.text
    assert db.scalars(select(MarketListing)).all() == []
    assert db.scalars(select(PlanetScan)).all() == [] and partner.requests == []


def test_listings_of_others_and_of_devices_stay_out_of_reach(
    signed_in, make_client, login, make_bot, db, stocked, partner
):
    overlay, _member = signed_in
    other = login("member", "other")
    other.post(f"{SITE}/planet-scan", json={"starCode": OTHER, "keep": True})
    device = make_client().post(f"{SITE}/planet-scan", json={"starCode": "EUR-DEVICE77"})
    device_token = device.json()["token"]
    bot = make_bot(scopes=(SCOPE_MARKET,))
    ref = "1234567890"
    named = bot.post(f"{SITE}/mine", json={**LISTING, "starCode": "EUR-NAMED777", "ownerRef": ref})
    assert named.status_code == 200, named.text

    def held():
        db.expire_all()
        listings = db.execute(
            select(MarketListing.id, MarketListing.star_code, MarketListing.token_hash)
        ).all()
        return sorted(tuple(row) for row in listings if row.star_code != CODE)

    before = held()
    assert len(before) == 3
    db.commit()
    claims = {TOKEN: device_token, "Cookie": f"mp_session={other.client.cookies['mp_session']}"}
    query = f"?ownerRef={ref}"
    assert answered(overlay.get(f"/mine{query}", **claims))["listing"] is None
    assert answered(overlay.get(f"/planet-scan{query}", **claims))["listing"] is None
    assert overlay.post("/planet-scan/keep", {"keep": True}, **claims).status_code == 422
    answered(overlay.post(f"/mine{query}", {**LISTING, "overwrite": True}, **claims))
    answered(overlay.post(f"/planet-scan{query}", {**SCAN, "overwrite": True}, **claims))
    answered(overlay.post("/planet-scan/keep", {"keep": True, "overwrite": True}, **claims))
    answered(overlay.post(f"/planet-scan/keep{query}", {"keep": False}, **claims))
    answered(overlay.post(f"/planet-scan/stop{query}", {}, **claims))
    answered(overlay.post(f"/mine/delete{query}", {}, **claims))
    assert held() == before
    assert db.scalars(select(PlanetKeep.star_code)).all() == [OTHER]
    assert CODE not in db.scalars(select(MarketListing.star_code)).all()


@pytest.mark.parametrize("overlay_first", [True, False])
def test_the_site_and_the_overlay_share_one_allowance_of_scans(
    signed_in, db, stocked, partner, overlay_first
):
    overlay, member = signed_in

    def on_site(json):
        return member.post(f"{SITE}/planet-scan", json=json)

    def in_overlay(json):
        return overlay.post("/planet-scan", json)

    first, second = (in_overlay, on_site) if overlay_first else (on_site, in_overlay)
    for _ in range(planet_scan.PERSON_LIMITS.per_ten_minutes):
        assert first(SCAN).json()["scan"]["state"] == "done"
    sent = len(partner.requests)
    refused = second(SCAN)
    assert refused.status_code == 200
    assert refused.json()["scan"]["reason"] == "limit" and refused.json()["scan"]["retryAt"]
    assert len(partner.requests) == sent


@pytest.mark.parametrize("overlay_first", [True, False])
def test_saves_and_changes_share_one_allowance(signed_in, db, stocked, partner, overlay_first):
    overlay, member = signed_in

    def on_site(path, json):
        return member.post(f"{SITE}{path}", json=json)

    first, second = (overlay.post, on_site) if overlay_first else (on_site, overlay.post)
    for path, body, limit in (
        ("/mine", LISTING, market.SAVES_PER_MINUTE),
        ("/planet-scan/stop", {}, planet_scan.CHANGES_PER_MINUTE),
    ):
        for _ in range(limit):
            assert first(path, body).status_code == 200
        refused = second(path, body)
        assert refused.status_code == 429 and int(refused.headers["Retry-After"]) >= 1
        assert refused.json() == {"detail": "Too many requests. Slow down."}
    assert second("/mine/delete", {}).status_code == 429
    assert second("/planet-scan/keep", {"keep": False}).status_code == 429


def test_attempts_share_one_allowance_and_say_why(signed_in, db, stocked, partner):
    overlay, member = signed_in
    partner.queued = True
    for _ in range(planet_scan.ATTEMPTS_PER_MINUTE // 2):
        assert overlay.post("/planet-scan", SCAN).status_code == 200
        assert member.post(f"{SITE}/planet-scan", json=SCAN).status_code == 200
    for refused in (
        overlay.post("/planet-scan", SCAN),
        member.post(f"{SITE}/planet-scan", json=SCAN),
    ):
        assert refused.status_code == 429 and int(refused.headers["Retry-After"]) >= 1
        assert refused.json()["reason"] == "limit" and refused.json()["retryAt"]


def test_reads_share_one_allowance_with_the_site(signed_in, stocked, monkeypatch):
    overlay, member = signed_in
    monkeypatch.setattr(get_settings(), "read_rate_limit_per_minute", 3)
    read_limiter.reset()
    for path in ("/catalog", "/mine", "/planet-scan"):
        assert overlay.get(path).status_code == 200
    for path in ("/catalog", "/mine", "/planet-scan"):
        assert member.get(f"{SITE}{path}").status_code == 429


BAD_CALLS = [
    ("/mine", {**LISTING, "starCode": "EUR-1"}),
    ("/mine", {**LISTING, "starCode": "USA-ABCD1234"}),
    ("/mine", {**LISTING, "server": "mars"}),
    ("/mine", {**LISTING, "name": "discord.gg/abc"}),
    ("/mine", {**LISTING, "crops": [{"id": "tomato", "price": 9999}]}),
    ("/mine", {**LISTING, "crops": [{"id": "tomato", "price": 20}] * 201}),
    ("/mine", {**LISTING, "shop": ["furniture.hidden-throne"]}),
    ("/mine", {**LISTING, "crops": [*LISTING["crops"], {"id": "berry", "price": 20}]}),
    ("/mine", {**LISTING, "crops": [*LISTING["crops"], {"id": "berry", "price": 9999}]}),
    ("/mine", {**LISTING, "crops": [], "shop": []}),
    ("/planet-scan", {"starCode": "nope"}),
    ("/planet-scan", {"starCode": "E" * 61}),
    ("/planet-scan", {**SCAN, "name": "x" * 201}),
    ("/planet-scan/keep", {"keep": True}),
    ("/planet-scan/keep", {}),
]


@pytest.mark.parametrize(("path", "body"), BAD_CALLS)
def test_a_refusal_reads_the_same_as_on_the_site(signed_in, db, stocked, partner, path, body):
    overlay, member = signed_in
    here, there = overlay.post(path, body), member.post(f"{SITE}{path}", json=body)
    assert (here.status_code, here.json()) == (there.status_code, there.json())
    assert here.status_code == 422
    assert db.scalars(select(MarketListing)).all() == [] and partner.requests == []


def test_a_partner_that_is_away_reads_the_same_as_on_the_site(signed_in, db, stocked):
    overlay, member = signed_in
    for path, body in (("/planet-scan", SCAN), ("/planet-scan/keep", {"keep": True})):
        here, there = overlay.post(path, body), member.post(f"{SITE}{path}", json=body)
        assert here.status_code == there.status_code == 503
        assert here.json() == there.json()
        assert here.json()["reason"] == "unavailable"
    assert answered(overlay.get("/planet-scan"))["available"] is False


def test_a_paused_partner_says_when_to_come_back(signed_in, db, stocked, partner):
    overlay, _member = signed_in
    planet_scan._pause(db, planet_scan.GIVE_UP_AFTER)
    db.commit()
    refused = overlay.post("/planet-scan", SCAN)
    assert refused.status_code == 503 and int(refused.headers["Retry-After"]) > 60
    assert refused.json()["reason"] == "unavailable" and refused.json()["retryAt"]
    assert partner.requests == [] and KEY not in refused.text


def test_a_scan_has_to_be_sent_as_json(signed_in, db, stocked, partner):
    overlay, _member = signed_in
    for path in ("/mine", "/planet-scan", "/planet-scan/stop", "/planet-scan/keep"):
        sent = overlay.client.post(
            f"{OVERLAY}{path}",
            data={"starCode": CODE, "keep": "true"},
            headers=overlay.headers,
        )
        assert sent.status_code in (415, 422), sent.text
    assert partner.requests == [] and listed(overlay.client) == []


def test_the_catalog_names_nothing_unreleased(signed_in, db, stocked):
    overlay, member = signed_in
    berry = wanted_period("2020-01-08T06:00:00", "2999-01-01T05:59:59", ["Secret Berry", "Tomato"])
    open_market(db, {"seasons": [], "market": [berry]})
    served = overlay.get("/catalog")
    shown = answered(served)
    assert [crop["id"] for crop in shown["crops"]] == ["tomato", "pumpkin", "wheat"]
    assert shown["servers"]["europe"]["wanted"] == [["tomato"]]
    for secret in ("berry", "Berry", "hidden-throne"):
        assert secret not in served.text
    assert shown == member.get(f"{SITE}/catalog").json()


def test_a_held_crop_is_neither_required_nor_named_nor_accepted(signed_in, db, stocked):
    overlay, _member = signed_in
    open_market(db, HELD_WANTED)
    tomato, wheat = {"id": "tomato", "price": 20}, {"id": "wheat", "price": 6}
    for crops, detail in (
        ([], "Add the prices for Tomato and Wheat: every listing needs this week's market prices."),
        ([tomato], "Add the price for Wheat too: this week's market wants Tomato and Wheat."),
    ):
        refused = names_nothing_held(overlay.post("/mine", {**LISTING, "crops": crops}))
        assert refused.status_code == 422 and refused.json() == {"detail": detail}
    held = overlay.post("/mine", {**LISTING, "crops": [tomato, wheat, {"id": "berry", "price": 9}]})
    assert held.status_code == 422
    assert held.json() == {"detail": "'berry' is not a crop the Greenmarket buys."}
    assert db.scalars(select(MarketListing)).all() == []
    saved = overlay.post("/mine", {**LISTING, "crops": [tomato, wheat]})
    assert answered(names_nothing_held(saved))["listing"]["crops"] == [tomato, wheat]


@pytest.mark.parametrize("changes", BROKEN_BODIES)
def test_a_body_with_half_a_character_is_refused(signed_in, db, stocked, changes):
    overlay, _member = signed_in
    raw = sent_raw({**LISTING, **changes})
    headers = {**overlay.headers, **raw["headers"]}
    refused = overlay.client.post(f"{OVERLAY}/mine", content=raw["content"], headers=headers)
    assert refused.status_code == 400, refused.text
    assert refused.json() == {"detail": SURROGATE_REFUSAL}
    assert refused.headers["cache-control"] == "no-store"
    assert db.scalars(select(MarketListing)).all() == []


def test_a_scan_from_the_overlay_leaves_out_a_held_crop(signed_in, db, stocked, partner):
    overlay, _member = signed_in
    partner.planets[CODE] = partner.planet(CODE, ((1, "Tomato", 40), (2, "Secret Berry", 20)))
    done = answered(names_nothing_held(overlay.post("/planet-scan", SCAN)))
    assert done["listing"]["crops"] == [{"id": "tomato", "price": 40}]


def test_the_profile_has_the_saved_server(signed_in, anon):
    overlay, member = signed_in
    assert me(anon, overlay.token).json()["server"] is None
    player = {"name": "Mochi", "server": "asia"}
    assert member.post("/api/auth/planet", json={"player": player}).status_code == 200
    assert me(anon, overlay.token).json()["server"] == "asia"
