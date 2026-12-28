from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import select, update

from app import cli
from app.config import get_settings
from app.deps import write_limiter
from app.models import MarketListing, PartnerMarket, PartnerSellers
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
from tests.test_planet_scan import KEY, resets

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
        self.restocks_at = in_seconds(7200)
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
            "resets": resets(hours=1, stock_hours=2),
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
    assert [offer["price"] for offer in crop(anon, "wheat")["offers"]] == [10, 2]


def test_a_price_far_outside_the_range_is_shown_as_read_but_never_the_best(anon, db, lists):
    lists.scanned(FIRST, tomato=4)
    lists.scanned(SECOND, tomato=90)
    lists.scanned(THIRD, tomato=20)
    refresh(db)
    tomato = crop(anon)
    assert tomato["best"] == 20
    assert [offer["price"] for offer in tomato["offers"]] == [20, 90, 4]


def test_lists_are_read_again_after_five_minutes_and_not_before(anon, db, lists):
    lists.scanned(FIRST)
    refresh(db)
    refresh(db)
    assert lists.asked == {"/api/market/planets": 4, "/api/market/glenn": 4}
    lists.planets.clear()
    lists.scanned(SECOND)
    refresh(db, again=True)
    assert codes(crop(anon)) == [SECOND]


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


def test_readings_leave_the_board_at_the_reset_of_the_partner(anon, db, lists):
    soon = {"glenn": in_seconds(7200), "prices": in_seconds(-1)}
    lists.scanned(FIRST, resets=soon)
    lists.scanned(SECOND)
    lists.sells(501, 3, (FIRST, 300))
    refresh(db)
    assert codes(crop(anon)) == [SECOND] == codes(offers(anon))
    assert read_board(anon)["planets"] == 1
    db.execute(update(PartnerMarket).values(stock_until=datetime.now(UTC) - timedelta(seconds=1)))
    db.commit()
    market_feed._feeds.clear()
    assert read_board(anon)["shop"] == []
    assert offers(anon, LAMP)["offers"] == []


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
    assert codes(offers(anon, LAMP)) == [FIRST]
    old = datetime.now(UTC) - timedelta(minutes=11)
    db.execute(update(PartnerSellers).values(checked_at=old))
    db.commit()
    lists.down.add("/api/market/glenn/item")
    stale = offers(anon, LAMP)
    assert codes(stale) == [FIRST] and stale["complete"] is True
    assert datetime.fromisoformat(stale["offers"][0]["savedAt"]) == old
    assert lists.asked["/api/market/glenn/item"] == 3


def test_one_visitor_cannot_make_us_ask_without_end(anon, db, lists, monkeypatch):
    monkeypatch.setattr(market, "SELLER_LOOKUPS_PER_MINUTE", 1)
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
