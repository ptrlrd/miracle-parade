import gzip
import json
import threading
import time
import tracemalloc
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import select, update

from app import cli, deps, seller_budget
from app.config import get_settings
from app.deps import RateLimiter, write_limiter
from app.models import MarketListing, PartnerMarket, PartnerSellers
from app.seller_budget import SellerBudget
from app.services import glenns_goods, market, market_feed
from app.services.importer import import_data
from tests.test_market import (
    MARKET_DATA,
    OFFER_FIELDS,
    TOKEN,
    grown,
    listed,
    post,
    row,
    section,
    sold,
    species,
)
from tests.test_market import board as read_board
from tests.test_planet_scan import KEY, read_before_the_change, read_now, resets

OFFERS = "/v1/market/offers"
FIRST, SECOND, THIRD = "EUR-AAAA1111", "EUR-BBBB2222", "EUR-CCCC3333"
LAMP, SOFA, THRONE = "furniture.501", "furniture.502", "furniture.503"
NUMBERED = {
    "format": 1,
    "entities": [
        grown("crop.101", "Tomato"),
        grown("crop.102", "Wheat"),
        sold(LAMP, "Star Lamp"),
        sold(SOFA, "Cloud Sofa"),
        sold(THRONE, "Hidden Throne", visibility="held"),
    ],
    "datasets": {
        **MARKET_DATA["datasets"],
        "greenmarket-crops": {
            "title": {"eng": "Greenmarket crops"},
            "sections": [
                section(
                    "crops",
                    [
                        species("tomato", "Tomato", 12, 48, "crop.101"),
                        species("wheat", "Wheat", 6, 24, "crop.102"),
                    ],
                )
            ],
        },
        "shops": {
            "title": {"eng": "Shops"},
            "sections": [
                section("glenn-furniture", [row(LAMP, 300), row(SOFA, 900), row(THRONE, 5000)])
            ],
        },
    },
}


def in_seconds(seconds):
    return int((datetime.now(UTC) + timedelta(seconds=seconds)).timestamp())


class Lists:
    def __init__(self):
        self.asked = Counter()
        self.planets = {}
        self.stock = {}
        self.sellers = {}
        self.restocks_at = in_seconds(86_400)
        self.down = set()
        self.status = None

    def scanned(self, code, tomato=40, wheat=10, **changes):
        self.planets[code] = {
            "id": "abc",
            "server": "eu",
            "code": code,
            "current": True,
            "glenn": {"count": 50},
            "greenmarket": {
                "open": True,
                "crops": [
                    {"item_id": 101, "name": "Tomato", "coin": tomato, "pct": 5, "icon": None},
                    {"item_id": 102, "name": "Wheat", "coin": wheat, "pct": -71, "icon": None},
                ],
            },
            "resets": read_now(),
            **changes,
        }

    def sells(self, number, planets, *sellers):
        self.stock[number] = {
            "item_id": number,
            "price": min((price for _code, price in sellers), default=1),
            "planets": planets,
            "name": f"Partner name {number}",
            "kind": "Planet Building",
            "icon": None,
        }
        self.sellers[number] = [{"code": code, "price": price} for code, price in sellers]

    def __call__(self, request):
        assert request.headers["authorization"] == f"Bearer {KEY}"
        path, server = request.url.path, request.url.params.get("server")
        self.asked[path] += 1
        if "all" in self.down or path in self.down:
            raise httpx.ConnectError("unreachable")
        if self.status:
            return httpx.Response(self.status, json={"detail": "No."})
        here = server == "eu"
        if path == "/api/market/planets":
            planets = list(self.planets.values()) if here else []
            return httpx.Response(200, json={"server": server, "more": False, "planets": planets})
        if path == "/api/market/glenn":
            stock = list(self.stock.values()) if here else []
            body = {"server": server, "items": len(stock), "planets": 4000 if here else 0}
            return httpx.Response(
                200, json={**body, "restocks_at": self.restocks_at, "stock": stock}
            )
        if path == "/api/market/glenn/item":
            number = int(request.url.params["item_id"])
            return httpx.Response(200, json=self.sellers.get(number, []) if here else [])
        raise AssertionError(path)


@pytest.fixture()
def lists(db, monkeypatch):
    import_data(db, NUMBERED)
    db.commit()
    fake = Lists()
    monkeypatch.setattr(get_settings(), "gg_api_key", SecretStr(KEY))
    monkeypatch.setattr(glenns_goods, "transport", httpx.MockTransport(fake))
    monkeypatch.setattr(market_feed, "_feeds", {})
    monkeypatch.setattr(market_feed, "_quiet_until", 0.0)
    monkeypatch.setattr(market_feed, "_item_quiet_until", {})
    with ThreadPoolExecutor(glenns_goods.CALLS_AT_ONCE) as calls:
        monkeypatch.setattr(glenns_goods, "_calls", calls)
        yield fake


def refresh(db, again=False):
    if again:
        db.execute(update(PartnerMarket).values(asked_at=datetime.now(UTC) - timedelta(hours=1)))
        db.commit()
    assert cli.main(["planet-scans"]) == 0


def crop(client, key="tomato"):
    return next((each for each in read_board(client)["crops"] if each["id"] == key), None)


def offers(client, item="tomato", **params):
    response = client.get(OFFERS, params={"server": "europe", "item": item, **params})
    assert response.status_code == 200, response.text
    return response.json()


def codes(shown):
    return [offer["starCode"] for offer in shown["offers"]]


def test_scanned_planets_are_on_the_board_without_anyone_listing_them(anon, db, lists):
    lists.scanned(FIRST, tomato=30, wheat=2)
    lists.scanned(SECOND, tomato=44)
    refresh(db)
    shown = read_board(anon)
    assert listed(anon) == [] and db.scalars(select(MarketListing)).all() == []
    assert shown["planets"] == 2 and shown["partner"]["cropPlanets"] == 2
    tomato = crop(anon)
    assert (tomato["best"], tomato["planets"], codes(tomato)) == (44, 2, [SECOND, FIRST])
    best = tomato["offers"][0]
    assert set(best) == OFFER_FIELDS
    assert (best["source"], best["listingId"], best["name"]) == ("partner", None, "")
    assert best["until"] == best["scan"]["cropsUntil"] == shown["partner"]["cropsUntil"]
    assert best["scan"]["stockCount"] == 50 and best["scan"]["by"] == "Glenn's Goods"
    assert best["savedAt"] == shown["partner"]["cropsCheckedAt"]
    assert [offer["price"] for offer in crop(anon, "wheat")["offers"]] == [10, 6]


def test_a_price_is_held_between_the_lowest_and_highest_of_its_crop(anon, db, lists):
    lists.scanned(FIRST, tomato=4)
    lists.scanned(SECOND, tomato=90)
    lists.scanned(THIRD, tomato=20)
    refresh(db)
    tomato = crop(anon)
    assert tomato["best"] == 48
    for shown in (tomato, offers(anon)):
        assert [(each["starCode"], each["price"]) for each in shown["offers"]] == [
            (SECOND, 48),
            (THIRD, 20),
            (FIRST, 12),
        ]


@pytest.mark.parametrize("missing", ["coin", "pct"])
def test_a_crop_without_a_price_is_left_out_and_the_rest_stays(anon, db, lists, missing):
    lists.scanned(FIRST)
    lists.planets[FIRST]["greenmarket"]["crops"][0][missing] = None
    refresh(db)
    assert crop(anon) is None
    assert codes(crop(anon, "wheat")) == [FIRST]


def test_lists_are_read_again_after_five_minutes_and_not_before(anon, db, lists):
    lists.scanned(FIRST)
    refresh(db)
    refresh(db)
    assert lists.asked == {"/api/market/planets": 4, "/api/market/glenn": 4}
    lists.planets.clear()
    lists.scanned(SECOND)
    refresh(db, again=True)
    assert codes(crop(anon)) == [FIRST, SECOND]


def test_lists_are_read_right_after_a_reset(anon, db, lists):
    lists.scanned(FIRST)
    refresh(db)
    before = datetime.now(UTC) - timedelta(seconds=2)
    db.execute(update(PartnerMarket).values(asked_at=before))
    db.execute(
        update(PartnerMarket)
        .where(PartnerMarket.server == "europe")
        .values(planets_until=before + timedelta(seconds=1))
    )
    db.commit()
    refresh(db)
    assert lists.asked["/api/market/planets"] == 5


def test_a_partner_that_is_down_leaves_the_last_copy_with_its_age(anon, db, lists):
    lists.scanned(FIRST)
    lists.sells(501, 900, (FIRST, 300))
    refresh(db)
    before = read_board(anon)
    lists.down.add("all")
    refresh(db, again=True)
    refresh(db)
    after = read_board(anon)
    assert after["partner"] == before["partner"] and after["partner"]["cropsCheckedAt"]
    assert after["crops"] == before["crops"] and after["shop"] == before["shop"]
    assert lists.asked["/api/market/planets"] == 4 + 2


@pytest.mark.parametrize("trouble", ["empty", "error", "unreadable"])
def test_a_useless_answer_never_replaces_a_list_that_still_counts(anon, db, lists, trouble):
    lists.scanned(FIRST)
    refresh(db)
    if trouble == "empty":
        lists.planets.clear()
    elif trouble == "error":
        lists.status = 500
    else:
        lists.planets = {FIRST: {"code": 5}}
    refresh(db, again=True)
    assert codes(crop(anon)) == [FIRST]


def test_one_server_that_fails_does_not_hold_back_the_others(anon, db, lists):
    lists.scanned(FIRST)
    lists.down.add("/api/market/planets")
    for _ in range(4):
        refresh(db)
    assert lists.asked["/api/market/planets"] == 4
    asked = db.scalars(select(PartnerMarket.asked_at)).all()
    assert len(asked) == 4 and None not in asked


def old_readings(monkeypatch, choice):
    monkeypatch.setattr(get_settings(), "market_old_readings", choice)


@pytest.mark.parametrize(
    ("choice", "listed_codes"), [("show", [FIRST, SECOND]), ("hide", [SECOND])]
)
def test_a_reading_from_before_the_price_change_follows_the_setting(
    anon, db, lists, monkeypatch, choice, listed_codes
):
    old_readings(monkeypatch, choice)
    lists.scanned(FIRST, tomato=90, resets=read_before_the_change())
    lists.scanned(SECOND)
    refresh(db)
    tomato = crop(anon)
    assert codes(tomato) == listed_codes == codes(offers(anon))
    shown, count = read_board(anon), len(listed_codes)
    assert (shown["planets"], shown["partner"]["cropPlanets"]) == (count, count)
    change = market.next_turn("europe", market.PRICE_CHANGE_LOCAL_HOURS, datetime.now(UTC))
    assert {offer["until"] for offer in tomato["offers"]} == {change.isoformat()}
    assert max(offer["price"] for offer in tomato["offers"]) == (48 if count == 2 else 40)


def test_shown_old_readings_end_at_our_next_price_change(anon, db, lists, monkeypatch):
    old_readings(monkeypatch, "show")
    lists.scanned(FIRST, resets=read_before_the_change())
    refresh(db)
    assert codes(crop(anon)) == [FIRST]
    db.execute(update(PartnerMarket).values(planets_until=datetime.now(UTC)))
    db.commit()
    market_feed._feeds.clear()
    market._boards.clear()
    shown = read_board(anon)
    assert (shown["crops"], shown["planets"], shown["partner"]["cropPlanets"]) == ([], 0, 0)
    assert offers(anon)["offers"] == []


def test_a_list_stored_before_this_version_never_breaks_the_board(anon, db, lists):
    lists.scanned(FIRST)
    refresh(db)
    old = {"until": in_seconds(3600), "stockUntil": None, "crops": [[101, "Tomato"]]}
    db.execute(update(PartnerMarket).values(planets=[{**old, "rows": [[SECOND, 5, 40]]}]))
    db.commit()
    market_feed._feeds.clear()
    market._boards.clear()
    assert read_board(anon)["crops"] == []
    refresh(db, again=True)
    assert codes(crop(anon)) == [FIRST]


def test_the_partners_shorter_list_adds_to_ours(anon, db, lists):
    for code in (FIRST, SECOND, THIRD):
        lists.scanned(code, tomato=20, resets=resets(hours=1, stock_hours=20))
    lists.sells(501, 900, (FIRST, 280), (SECOND, 300))
    lists.sells(502, 12, (FIRST, 900))
    refresh(db)
    assert codes(offers(anon, LAMP)) == [FIRST, SECOND]

    lists.planets = {}
    lists.scanned(SECOND, tomato=44)
    lists.scanned(THIRD, greenmarket={"open": False, "crops": []})
    lists.stock, lists.sellers = {}, {}
    lists.sells(501, 3, (THIRD, 310), (SECOND, 290))
    refresh(db, again=True)
    db.execute(update(PartnerSellers).values(checked_at=datetime.now(UTC) - timedelta(hours=1)))
    db.commit()

    prices = [(each["starCode"], each["price"]) for each in crop(anon)["offers"]]
    assert prices == [(SECOND, 44), (FIRST, 20)]
    shown = read_board(anon)
    assert (shown["partner"]["cropPlanets"], shown["shopPlanets"]) == (2, 4000)
    assert [(item["id"], item["best"], item["planets"]) for item in shown["shop"]] == [
        (LAMP, 280, 900),
        (SOFA, 900, 12),
    ]
    sellers = offers(anon, LAMP)
    assert [(each["starCode"], each["price"]) for each in sellers["offers"]] == [
        (FIRST, 280),
        (SECOND, 290),
        (THIRD, 310),
    ]
    assert sellers["planets"] == 900


def test_planets_from_before_our_change_are_not_added_to_the_new_list(anon, db, lists):
    lists.scanned(FIRST)
    lists.sells(501, 900, (FIRST, 280))
    refresh(db)
    over = datetime.now(UTC) - timedelta(seconds=1)
    db.execute(update(PartnerMarket).values(planets_until=over, stock_until=over))
    db.commit()
    lists.planets, lists.stock = {}, {}
    lists.scanned(SECOND)
    lists.sells(502, 12, (SECOND, 900))
    refresh(db, again=True)
    shown = read_board(anon)
    assert codes(crop(anon)) == [SECOND] and [item["id"] for item in shown["shop"]] == [SOFA]


def test_the_merged_list_keeps_the_newest_readings_up_to_the_limit(anon, db, lists, monkeypatch):
    monkeypatch.setattr(market_feed, "PLANETS_MAX", 2)
    lists.scanned(FIRST, resets=resets(hours=5, stock_hours=24))
    lists.scanned(SECOND, resets=resets(hours=4, stock_hours=24))
    refresh(db)
    lists.planets = {}
    lists.scanned(THIRD)
    lists.scanned(FIRST, tomato=20, resets=resets(hours=3, stock_hours=24))
    refresh(db, again=True)
    prices = [(each["starCode"], each["price"]) for each in crop(anon)["offers"]]
    assert prices == [(FIRST, 40), (THIRD, 40)]


def test_the_lists_empty_at_our_price_change_and_our_reset(anon, db, lists, monkeypatch):
    old_readings(monkeypatch, "hide")
    lists.scanned(FIRST)
    lists.sells(501, 3, (FIRST, 300))
    refresh(db)
    changed = datetime.now(UTC) + timedelta(seconds=2)
    monkeypatch.setattr(market, "last_price_change", lambda server, at=None: changed)
    market._boards.clear()
    shown = read_board(anon)
    assert shown["crops"] == [] and [item["id"] for item in shown["shop"]] == [LAMP]
    assert (shown["partner"]["cropPlanets"], shown["partner"]["cropsUntil"]) == (0, None)
    assert datetime.fromisoformat(shown["partner"]["cropsSince"]) == changed

    db.execute(update(PartnerMarket).values(stock_until=datetime.now(UTC) - timedelta(seconds=1)))
    db.commit()
    market_feed._feeds.clear()
    market._boards.clear()
    shown = read_board(anon)
    assert shown["shop"] == [] and shown["partner"] is None
    assert offers(anon, LAMP)["offers"] == []


def test_a_reading_the_partner_calls_over_stays_until_our_change(anon, db, lists, monkeypatch):
    changed = datetime.now(UTC) - timedelta(hours=8)
    monkeypatch.setattr(market, "last_price_change", lambda server, at=None: changed)
    lists.scanned(FIRST, resets=resets(hours=-1, stock_hours=1))
    refresh(db)
    assert codes(crop(anon)) == [FIRST]


def test_the_item_count_of_an_old_reading_is_left_out(anon, db, lists, monkeypatch):
    now = datetime.now(UTC)
    monkeypatch.setattr(
        market, "last_price_change", lambda server, at=None: now - timedelta(days=1)
    )
    monkeypatch.setattr(market, "last_reset", lambda server, at=None: now - timedelta(hours=3))
    lists.scanned(FIRST, resets=resets(hours=1, stock_hours=20))
    lists.scanned(SECOND, resets=resets(hours=4, stock_hours=20))
    lists.scanned(THIRD, resets=resets(hours=1, stock_hours=22))
    refresh(db)
    counts = {each["starCode"]: each["scan"]["stockCount"] for each in crop(anon)["offers"]}
    assert counts == {FIRST: None, SECOND: 50, THIRD: 50}


def test_stock_the_partner_read_before_our_reset_is_left_out(anon, db, lists):
    lists.sells(501, 3, (FIRST, 300))
    lists.restocks_at = int(market.last_reset("europe").timestamp())
    refresh(db)
    shown = read_board(anon)
    assert shown["shop"] == [] and shown["partner"]["shopPlanets"] == 0
    assert offers(anon, LAMP)["offers"] == [] and not lists.asked["/api/market/glenn/item"]


def test_a_planet_listed_here_and_there_appears_once_with_its_owners_prices(anon, db, lists):
    lists.scanned(FIRST, tomato=30)
    lists.scanned(SECOND, tomato=40)
    refresh(db)
    mine = {"starCode": FIRST, "shop": [], "crops": [{"id": "tomato", "price": 48}]}
    token = post(anon, **mine).json()["token"]
    tomato = crop(anon)
    assert (codes(tomato), tomato["planets"], tomato["best"]) == ([FIRST, SECOND], 2, 48)
    assert tomato["offers"][0]["source"] == "player" and tomato["offers"][0]["name"] == "Mochi"
    assert read_board(anon)["planets"] == 2
    assert codes(crop(anon, "wheat")) == [FIRST, SECOND]

    changed = market.last_price_change("europe") - timedelta(minutes=1)
    db.execute(update(MarketListing).values(saved_at=changed))
    db.commit()
    tomato = crop(anon)
    assert [(each["starCode"], each["price"]) for each in tomato["offers"]] == [
        (SECOND, 40),
        (FIRST, 30),
    ]
    removed = anon.post("/api/editor/market/mine/delete", json={}, headers={TOKEN: token})
    assert removed.status_code == 200


def test_the_owners_own_scan_is_kept_while_it_counts(anon, db, lists):
    lists.scanned(FIRST, tomato=30)
    refresh(db)
    crops = [{"id": "tomato", "price": 30}, {"id": "wheat", "price": 10}]
    assert post(anon, starCode=FIRST, shop=[], crops=crops).status_code == 200
    now = datetime.now(UTC)
    ahead = now + timedelta(minutes=30)
    db.execute(update(MarketListing).values(scanned_at=now, crops_until=ahead, stock_until=ahead))
    db.commit()
    [offer] = crop(anon)["offers"]
    assert (offer["source"], offer["name"]) == ("scanned", "Mochi")
    assert datetime.fromisoformat(offer["until"]) == ahead


def test_stock_shows_the_lowest_price_and_how_many_planets_sell_it(anon, db, lists):
    lists.sells(501, 900, (SECOND, 280), (FIRST, 300))
    lists.sells(502, 12, (FIRST, 900))
    lists.sells(503, 3000, (FIRST, 5000))
    lists.sells(999, 4000, (FIRST, 5))
    refresh(db)
    shown = read_board(anon)
    assert [
        (item["id"], item["best"], item["price"], item["planets"]) for item in shown["shop"]
    ] == [
        (LAMP, 280, 300, 900),
        (SOFA, 900, 900, 12),
    ]
    assert (shown["shopItems"], shown["shopPlanets"]) == (2, 4000)
    fewer = read_board(anon, shopLimit=1)
    assert [item["id"] for item in fewer["shop"]] == [LAMP] and fewer["shopItems"] == 2
    assert lists.asked["/api/market/glenn/item"] == 0
    assert "Partner name" not in anon.get("/v1/market/board", params={"server": "europe"}).text


def test_sellers_of_an_item_are_asked_once_and_listed_cheapest_first(anon, db, lists):
    lists.sells(501, 900, (THIRD, 310), (SECOND, 280), (FIRST, 300))
    refresh(db)
    shown = offers(anon, LAMP)
    assert codes(shown) == [SECOND, FIRST, THIRD]
    assert (shown["planets"], shown["listed"], shown["complete"], shown["next"]) == (
        900,
        3,
        True,
        None,
    )
    first = shown["offers"][0]
    assert set(first) == OFFER_FIELDS and first["source"] == "partner"
    assert first["until"] == first["scan"]["stockUntil"] == read_board(anon)["partner"]["shopUntil"]
    page = offers(anon, LAMP, limit=2)
    assert codes(page) == [SECOND, FIRST] and page["next"] == 2
    assert codes(offers(anon, LAMP, limit=2, offset=2)) == [THIRD]
    assert lists.asked["/api/market/glenn/item"] == 1


def test_sellers_posted_by_their_owner_are_kept_once(anon, db, lists):
    lists.sells(501, 900, (FIRST, 300), (SECOND, 280))
    refresh(db)
    posted = post(anon, starCode=FIRST, shop=[{"id": LAMP, "price": 250}], crops=[])
    assert posted.status_code == 200, posted.text
    shown = offers(anon, LAMP)
    assert [(each["starCode"], each["price"], each["source"]) for each in shown["offers"]] == [
        (FIRST, 250, "player"),
        (SECOND, 280, "partner"),
    ]
    assert read_board(anon)["shop"][0]["best"] == 250


def test_old_sellers_stay_while_the_partner_is_down(anon, db, lists):
    lists.sells(501, 900, (FIRST, 300))
    refresh(db)
    lists.down.add("/api/market/glenn/item")
    unread = offers(anon, LAMP)
    assert unread["offers"] == [] and unread["complete"] is False and unread["planets"] == 900
    offers(anon, LAMP)
    assert lists.asked["/api/market/glenn/item"] == 1

    lists.down.clear()
    market_feed._quiet_until = 0.0
    market_feed._item_quiet_until.clear()
    assert codes(offers(anon, LAMP)) == [FIRST]
    old = datetime.now(UTC) - timedelta(minutes=31)
    db.execute(update(PartnerSellers).values(checked_at=old))
    db.commit()
    lists.down.add("/api/market/glenn/item")
    stale = offers(anon, LAMP)
    assert codes(stale) == [FIRST] and stale["complete"] is True
    assert datetime.fromisoformat(stale["offers"][0]["savedAt"]) == old
    assert lists.asked["/api/market/glenn/item"] == 3


def test_one_visitor_cannot_make_us_ask_without_end(anon, db, lists, monkeypatch):
    monkeypatch.setattr(seller_budget, "VISITOR_PER_MINUTE", 1)
    lists.sells(501, 900, (FIRST, 300))
    lists.sells(502, 900, (FIRST, 900))
    refresh(db)
    write_limiter.reset()
    assert offers(anon, LAMP)["complete"] is True
    assert offers(anon, SOFA)["complete"] is False
    assert lists.asked["/api/market/glenn/item"] == 1


def test_unknown_and_unreleased_items_have_no_offers(anon, db, lists):
    lists.sells(503, 3000, (FIRST, 5000))
    refresh(db)
    for item in (THRONE, "furniture.999", "moon"):
        response = anon.get(OFFERS, params={"server": "europe", "item": item})
        assert response.status_code == 404
    assert lists.asked["/api/market/glenn/item"] == 0


def test_without_a_key_nothing_is_asked_and_the_board_answers(anon, db, lists, monkeypatch):
    monkeypatch.setattr(get_settings(), "gg_api_key", SecretStr(""))
    lists.scanned(FIRST)
    refresh(db)
    shown = read_board(anon)
    assert not lists.asked and shown["partner"] is None and shown["crops"] == []


def test_codes_of_another_server_and_repeated_codes_are_left_out(anon, db, lists):
    lists.scanned("USA-AAAA1111")
    lists.scanned("not a code")
    lists.scanned(FIRST)
    lists.planets["again"] = lists.planets[FIRST]
    refresh(db)
    assert codes(crop(anon)) == [FIRST] and read_board(anon)["planets"] == 1


def test_five_thousand_planets_fit_in_one_small_row(anon, db, lists):
    for number in range(5000):
        lists.scanned(f"EUR-{number:08d}", tomato=12 + number % 37)
    refresh(db)
    tomato = crop(anon)
    assert tomato["planets"] == 5000 and len(tomato["offers"]) == market.CROP_OFFERS
    assert len(offers(anon, limit=200)["offers"]) == 200
    assert offers(anon, offset=4990)["next"] is None
    assert len(db.scalars(select(PartnerMarket)).all()) == 4


def test_the_public_offers_route_is_documented(anon):
    paths = anon.get("/openapi.json").json()["paths"]
    assert paths[OFFERS]["get"]["description"]


class Clock:
    def __init__(self, monkeypatch):
        self.started = datetime.now(UTC)
        self.seconds = 1000.0
        clock = SimpleNamespace(monotonic=lambda: self.seconds)
        monkeypatch.setattr(deps, "time", clock)
        monkeypatch.setattr(market_feed, "time", clock)
        monkeypatch.setattr(market_feed, "datetime", self)

    def now(self, _zone=None):
        return self.started + timedelta(seconds=self.seconds - 1000)

    def fromtimestamp(self, *moment):
        return datetime.fromtimestamp(*moment)


def shelves(items):
    stocked = tuple(glenns_goods.StockItem(number, 100, 900) for number in range(items))
    until = datetime.now(UTC) + timedelta(hours=20)
    return market_feed.PartnerStock(datetime.now(UTC), until, 5000, stocked)


@pytest.mark.parametrize(("attackers", "ticks"), [(1, 2400), (6, 800)])
def test_opening_a_new_item_every_second_and_a_half_never_empties_the_lists_of_others(
    db, lists, monkeypatch, attackers, ticks
):
    asked = []

    def answer(server, number):
        asked.append(number)
        return (glenns_goods.Seller(FIRST, 300),)

    monkeypatch.setattr(glenns_goods, "sellers", answer)
    clock, limiter, stock = Clock(monkeypatch), RateLimiter(), shelves(20_000)
    refused = 0
    for tick in range(ticks):
        clock.seconds += 1.5
        for attacker in range(attackers):
            budget = SellerBudget(f"attacker-{attacker}", limiter)
            number = 100 + attacker * 2400 + tick
            refused += not market_feed.sellers(db, "europe", number, stock, budget).sellers
        if tick % 100 == 50:
            visitor = SellerBudget("somebody-else", limiter)
            shown = market_feed.sellers(db, "europe", tick // 100, stock, visitor)
            assert shown.complete and shown.sellers, f"empty after {tick * 1.5:.0f} s"
    assert refused >= attackers * (ticks - seller_budget.VISITOR_PER_HOUR - 1)
    assert len(asked) <= seller_budget.EVERYONE_PER_HOUR


def test_a_visitor_who_is_refused_still_sees_the_last_list_with_its_age(
    anon, db, lists, monkeypatch
):
    monkeypatch.setattr(seller_budget, "VISITOR_PER_HOUR", 1)
    lists.sells(501, 900, (FIRST, 300))
    refresh(db)
    write_limiter.reset()
    offers(anon, LAMP)
    old = datetime.now(UTC) - timedelta(minutes=45)
    db.execute(update(PartnerSellers).values(checked_at=old))
    db.commit()
    shown = offers(anon, LAMP)
    assert codes(shown) == [FIRST] and shown["complete"] is True
    assert datetime.fromisoformat(shown["offers"][0]["savedAt"]) == old
    assert lists.asked["/api/market/glenn/item"] == 1


def test_a_cached_list_costs_a_visitor_nothing(anon, db, lists, monkeypatch):
    monkeypatch.setattr(seller_budget, "VISITOR_PER_MINUTE", 2)
    lists.sells(501, 900, (FIRST, 300))
    lists.sells(502, 900, (FIRST, 900))
    refresh(db)
    write_limiter.reset()
    for _ in range(5):
        assert offers(anon, LAMP)["complete"] is True
    assert codes(offers(anon, SOFA)) == [FIRST]


def test_the_visitor_gets_the_lookup_back_when_everyone_used_the_shared_ones(monkeypatch):
    monkeypatch.setattr(seller_budget, "EVERYONE_PER_HOUR", 1)
    limiter = RateLimiter()
    assert SellerBudget("somebody-else", limiter).charge_everyone()
    with pytest.raises(market_feed.NotAsked):
        market_feed._ask_for_sellers(("europe", 1), SellerBudget("visitor", limiter))
    assert limiter.size() == 2


def test_a_failed_lookup_spends_no_shared_budget_and_only_that_item_rests(anon, db, lists):
    lists.sells(501, 900, (FIRST, 300))
    lists.sells(502, 900, (FIRST, 900))
    refresh(db)
    write_limiter.reset()
    lists.status = 404
    for _ in range(3):
        assert offers(anon, LAMP)["complete"] is False
    assert lists.asked["/api/market/glenn/item"] == 1
    assert seller_budget.EVERYONE not in write_limiter._hits
    assert seller_budget.EVERYONE_THIS_MINUTE not in write_limiter._hits
    lists.status = None
    assert codes(offers(anon, SOFA)) == [FIRST]


def test_a_busy_partner_pauses_every_lookup(anon, db, lists):
    lists.sells(501, 900, (FIRST, 300))
    lists.sells(502, 900, (FIRST, 900))
    refresh(db)
    lists.status = 429
    offers(anon, LAMP)
    lists.status = None
    assert offers(anon, SOFA)["complete"] is False
    assert lists.asked["/api/market/glenn/item"] == 1


def slowly(monkeypatch, lists, seconds):
    running, most, lock = [], [], threading.Lock()

    def answer(request):
        with lock:
            running.append(request)
            most.append(len(running))
        time.sleep(seconds)
        with lock:
            running.pop()
        return lists(request)

    monkeypatch.setattr(glenns_goods, "transport", httpx.MockTransport(answer))
    return most


def test_lookups_wait_for_a_free_place_instead_of_failing(lists, monkeypatch):
    lists.stock = {}
    for number in range(8):
        lists.sells(number, 900, (FIRST, 300))
    most = slowly(monkeypatch, lists, 0.1)
    limiter = RateLimiter()
    budgets = [SellerBudget(f"visitor-{number}", limiter) for number in range(8)]
    with ThreadPoolExecutor(8) as visitors:
        found = list(
            visitors.map(
                lambda number: market_feed._ask_for_sellers(("europe", number), budgets[number]),
                range(8),
            )
        )
    assert all(found) and max(most) <= glenns_goods.SELLER_LOOKUPS_AT_ONCE


def hold_the_line(monkeypatch, lists):
    free = threading.Event()

    def answer(request):
        free.wait(5)
        return lists(request)

    monkeypatch.setattr(glenns_goods, "transport", httpx.MockTransport(answer))
    return free


def wait_until(ready):
    ends = time.monotonic() + 5
    while not ready() and time.monotonic() < ends:
        time.sleep(0.01)
    assert ready()


@pytest.mark.parametrize(
    ("addresses", "allowed"),
    [
        (1, market_feed.LOOKUPS_HELD_PER_VISITOR),
        (20, market_feed.LOOKUPS_HELD_AT_ONCE),
    ],
)
def test_only_so_many_lookups_wait_and_the_rest_are_answered_at_once(
    lists, monkeypatch, addresses, allowed
):
    for number in range(20):
        lists.sells(number, 900, (FIRST, 300))
    free = hold_the_line(monkeypatch, lists)
    limiter = RateLimiter()

    def ask(number):
        budget = SellerBudget(f"visitor-{number % addresses}", limiter)
        try:
            return market_feed._ask_for_sellers(("europe", number % 18), budget)
        except market_feed.NotAsked:
            return None

    with ThreadPoolExecutor(20) as visitors:
        calls = [visitors.submit(ask, number) for number in range(20)]
        wait_until(lambda: sum(call.done() for call in calls) == 20 - allowed)
        assert market_feed._held_lookups.total() == allowed
        free.set()
        answers = [call.result() for call in calls]
    assert sum(answer is not None for answer in answers) == allowed
    assert not market_feed._held_lookups


def test_a_refused_place_in_line_costs_nothing_and_shows_the_stored_list(
    anon, db, lists, monkeypatch
):
    lists.sells(501, 900, (FIRST, 300))
    lists.sells(502, 900, (FIRST, 900))
    refresh(db)
    assert codes(offers(anon, LAMP)) == [FIRST]
    db.execute(update(PartnerSellers).values(checked_at=datetime.now(UTC) - timedelta(hours=1)))
    db.commit()
    write_limiter.reset()
    monkeypatch.setattr(market_feed, "LOOKUPS_HELD_AT_ONCE", 0)
    stored, unread = offers(anon, LAMP), offers(anon, SOFA)
    assert codes(stored) == [FIRST] and stored["complete"] is True
    assert unread["offers"] == [] and unread["complete"] is False
    assert lists.asked["/api/market/glenn/item"] == 1 and write_limiter.size() == 0


@pytest.mark.parametrize("addresses", [1, 8])
def test_a_burst_of_visitors_outlasts_a_partner_that_takes_three_seconds(
    lists, monkeypatch, addresses
):
    faster = 5
    for number in range(8):
        lists.sells(number, 900, (FIRST, 300))
    slowly(monkeypatch, lists, 3 / faster)
    wait = glenns_goods.SELLER_SLOT_WAIT_SECONDS / faster
    monkeypatch.setattr(glenns_goods, "SELLER_SLOT_WAIT_SECONDS", wait)
    limiter = RateLimiter()

    def ask(number):
        budget = SellerBudget(f"visitor-{number % addresses}", limiter)
        try:
            return market_feed._ask_for_sellers(("europe", number), budget)
        except market_feed.NotAsked:
            return None

    with ThreadPoolExecutor(8) as visitors:
        answers = list(visitors.map(ask, range(8)))
    expected = 8 if addresses == 8 else market_feed.LOOKUPS_HELD_PER_VISITOR
    assert sum(answer is not None for answer in answers) == expected


def test_visitors_who_open_the_same_item_together_share_one_lookup(lists, monkeypatch):
    lists.sells(501, 900, (FIRST, 300))
    slowly(monkeypatch, lists, 0.3)
    limiter = RateLimiter()
    budgets = [SellerBudget(f"visitor-{number}", limiter) for number in range(6)]
    with ThreadPoolExecutor(6) as visitors:
        found = list(
            visitors.map(
                lambda budget: market_feed._ask_for_sellers(("europe", 501), budget), budgets
            )
        )
    assert all(found) and lists.asked["/api/market/glenn/item"] == 1
    assert limiter.size() == 4


@pytest.mark.parametrize("path", ["board", "offers"])
def test_a_public_request_counts_once(anon, db, lists, monkeypatch, path):
    refresh(db)
    monkeypatch.setattr(get_settings(), "read_rate_limit_per_minute", 6)
    deps.read_limiter.reset()
    params = {"server": "europe", **({"item": "tomato"} if path == "offers" else {})}
    answers = [
        anon.get(f"/v1/market/{path}", params=params, headers={"x-real-ip": "203.0.113.9"})
        for _ in range(7)
    ]
    assert [answer.status_code for answer in answers] == [200] * 6 + [429]


def test_prices_outside_the_range_are_left_out(anon, db, lists):
    top = glenns_goods.PRICE_MAX
    lists.sells(501, 900, (FIRST, 0), (SECOND, top + 1), (THIRD, top))
    lists.stock[501]["price"] = 280
    lists.sells(502, 900, (FIRST, 900))
    lists.stock[502]["price"] = 0
    refresh(db)
    assert [item["id"] for item in read_board(anon)["shop"]] == [LAMP]
    assert [(each["starCode"], each["price"]) for each in offers(anon, LAMP)["offers"]] == [
        (THIRD, top)
    ]


def test_an_end_more_than_two_days_ahead_is_not_believed(anon, db, lists):
    lists.scanned(FIRST)
    lists.scanned(SECOND, resets=resets(hours=49, stock_hours=2))
    lists.scanned(THIRD, resets=resets(hours=1, stock_hours=49))
    lists.sells(501, 900, (FIRST, 300))
    lists.restocks_at = in_seconds(49 * 3600)
    for _ in glenns_goods.SERVER_NAMES:
        refresh(db)
    assert codes(crop(anon)) == [FIRST]
    assert read_board(anon)["shop"] == []


def test_only_so_many_planets_are_kept(anon, db, lists, monkeypatch):
    monkeypatch.setattr(market_feed, "PLANETS_MAX", 2)
    for code in (FIRST, SECOND, THIRD):
        lists.scanned(code)
    refresh(db)
    assert crop(anon)["planets"] == 2


class Packed(httpx.SyncByteStream):
    def __init__(self, body, piece=65_536):
        self.pieces = [body[at : at + piece] for at in range(0, len(body), piece)]
        self.read = 0

    def __iter__(self):
        for piece in self.pieces:
            self.read += 1
            yield piece


def packed(body, encoding="gzip"):
    stream = Packed(gzip.compress(body))
    headers = {"content-encoding": encoding}
    return stream, httpx.MockTransport(
        lambda _request: httpx.Response(200, headers=headers, stream=stream)
    )


def test_a_packed_answer_is_read(lists, monkeypatch):
    sellers = [{"code": FIRST, "price": 300}]
    _stream, transport = packed(json.dumps(sellers).encode())
    monkeypatch.setattr(glenns_goods, "transport", transport)
    assert glenns_goods.sellers("europe", 501) == (glenns_goods.Seller(FIRST, 300),)


def test_a_small_answer_that_unpacks_to_a_huge_one_is_dropped_on_the_way(lists, monkeypatch):
    stream, transport = packed(b" " * 200_000_000)
    monkeypatch.setattr(glenns_goods, "transport", transport)
    tracemalloc.start()
    try:
        with pytest.raises(glenns_goods.Unanswered):
            glenns_goods.sellers("europe", 501)
        _now, peak = tracemalloc.get_traced_memory()
    finally:
        tracemalloc.stop()
    assert stream.read == 1 and peak < 5_000_000


def test_an_answer_packed_in_another_way_is_refused(lists, monkeypatch):
    _stream, transport = packed(b"[]", encoding="br")
    monkeypatch.setattr(glenns_goods, "transport", transport)
    with pytest.raises(glenns_goods.Unanswered):
        glenns_goods.sellers("europe", 501)


def test_slow_lists_leave_the_other_servers_for_the_next_pass(anon, db, lists, monkeypatch):
    seconds = iter(range(0, 1000, 3))
    monkeypatch.setattr(market_feed, "time", SimpleNamespace(monotonic=lambda: next(seconds)))
    refresh(db)
    assert lists.asked["/api/market/planets"] == 1
    for _ in range(3):
        refresh(db)
    assert lists.asked["/api/market/planets"] == 4


def test_the_thin_list_line_has_the_times_of_the_server(anon, db, lists, monkeypatch):
    old_readings(monkeypatch, "hide")
    lists.scanned(FIRST, resets=read_before_the_change())
    lists.sells(501, 900, (FIRST, 300))
    refresh(db)
    partner = read_board(anon)["partner"]
    assert partner["cropPlanets"] == 0 and partner["cropsUntil"] is None
    since = market.last_price_change("europe"), market.last_reset("europe")
    assert (partner["cropsSince"], partner["shopSince"]) == tuple(
        moment.isoformat() for moment in since
    )


@pytest.mark.parametrize("hours", [6, 30])
def test_the_end_of_a_scanned_row_is_the_one_of_our_clock(anon, db, lists, hours):
    now = datetime.now(UTC)
    prices = market.next_turn("europe", market.PRICE_CHANGE_LOCAL_HOURS, now).isoformat()
    restock = market.next_turn("europe", market.RESET_LOCAL_HOURS, now).isoformat()
    lists.scanned(FIRST, resets=resets(hours, stock_hours=hours + 1))
    lists.sells(501, 900, (FIRST, 300))
    lists.restocks_at = in_seconds((hours + 1) * 3600)
    refresh(db)
    [offer] = crop(anon)["offers"]
    [seller] = offers(anon, LAMP)["offers"]
    partner = read_board(anon)["partner"]
    assert {offer["until"], offer["scan"]["cropsUntil"], partner["cropsUntil"]} == {prices}
    stock_ends = {
        offer["scan"]["stockUntil"],
        seller["until"],
        seller["scan"]["stockUntil"],
        partner["shopUntil"],
    }
    assert stock_ends == {restock}


def test_a_kept_board_answer_follows_every_change(anon, db, lists):
    lists.scanned(SECOND, tomato=40)
    refresh(db)
    before = read_board(anon)
    again = read_board(anon)
    assert again["now"] > before["now"]
    assert {**again, "now": ""} == {**before, "now": ""}

    mine = {"starCode": FIRST, "shop": [], "crops": [{"id": "tomato", "price": 48}]}
    token = post(anon, **mine).json()["token"]
    assert codes(crop(anon)) == [FIRST, SECOND]
    post(anon, token=token, **{**mine, "crops": [{"id": "tomato", "price": 30}]})
    assert codes(crop(anon)) == [SECOND, FIRST]
    anon.post("/api/editor/market/mine/delete", json={}, headers={TOKEN: token})
    assert codes(crop(anon)) == [SECOND]


def test_a_kept_board_answer_ends_with_the_first_price_on_it(anon, db, lists):
    lists.scanned(SECOND)
    refresh(db)
    crops = [{"id": "tomato", "price": 48}, {"id": "wheat", "price": 10}]
    assert post(anon, starCode=FIRST, shop=[], crops=crops).status_code == 200
    now = datetime.now(UTC)
    soon = now + timedelta(seconds=2)
    db.execute(update(MarketListing).values(scanned_at=now, crops_until=soon, stock_until=soon))
    db.commit()
    assert codes(crop(anon)) == [FIRST, SECOND]
    time.sleep(2.1)
    assert codes(crop(anon)) == [SECOND]


def test_an_answer_that_stops_before_its_end_is_refused(lists, monkeypatch):
    whole = gzip.compress(json.dumps([{"code": FIRST, "price": 300}]).encode())
    headers = {"content-encoding": "gzip"}
    monkeypatch.setattr(
        glenns_goods,
        "transport",
        httpx.MockTransport(
            lambda _request: httpx.Response(200, headers=headers, stream=Packed(whole[:-8]))
        ),
    )
    with pytest.raises(glenns_goods.Unanswered):
        glenns_goods.sellers("europe", 501)


def test_items_left_alone_are_forgotten_once_their_time_passed(monkeypatch):
    clock = Clock(monkeypatch)
    monkeypatch.setattr(market_feed, "_item_quiet_until", {})
    refused = glenns_goods.Refused("gone")
    market_feed._leave_alone(("europe", 1), refused)
    clock.seconds += 60
    market_feed._leave_alone(("europe", 2), refused)
    clock.seconds += 61
    market_feed._leave_alone(("europe", 3), refused)
    assert set(market_feed._item_quiet_until) == {("europe", 2), ("europe", 3)}


def test_many_addresses_share_the_lookups_of_one_minute(monkeypatch):
    clock, limiter = Clock(monkeypatch), RateLimiter()

    def allowed(visitors):
        return sum(SellerBudget(name, limiter).charge_everyone() for name in visitors)

    crowd = [f"address-{number}" for number in range(200)]
    assert allowed(crowd) == seller_budget.EVERYONE_PER_MINUTE
    clock.seconds += 61
    assert allowed(crowd[:5]) == 5


def test_busy_addresses_leave_lookups_of_the_minute_for_the_others(monkeypatch):
    Clock(monkeypatch)
    limiter, asked = RateLimiter(), 0
    for _ in range(seller_budget.VISITOR_PER_MINUTE):
        for number in range(6):
            budget = SellerBudget(f"busy-{number}", limiter)
            asked += budget.charge_visitor() and budget.charge_everyone()
    assert asked == seller_budget.BUSY_VISITORS_PER_MINUTE
    visitor = SellerBudget("somebody-else", limiter)
    assert visitor.charge_visitor() and visitor.charge_everyone()
