import json
import logging
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.config import get_settings
from app.deps import write_limiter
from app.models import Entity, MarketListing, MarketObservation, MarketReport, User
from app.request_text import SURROGATE_REFUSAL
from app.services import friends, market, notify, push
from app.services.editing import SCOPE_COLLECTIONS, SCOPE_MARKET, Invalid
from app.services.importer import import_data

BASE = "/api/editor/market"
TOKEN = "X-Market-Token"
LISTING = {
    "starCode": "eur-abcd1234",
    "server": "europe",
    "name": "Mochi",
    "crops": [{"id": "tomato", "price": 40}],
    "shop": ["furniture.star-lamp"],
}
PUBLIC_FIELDS = {
    "id",
    "starCode",
    "name",
    "server",
    "crops",
    "shop",
    "shopPrices",
    "savedAt",
    "expiresAt",
    "source",
    "scan",
}
OFFER_FIELDS = {"listingId", "starCode", "name", "savedAt", "price", "source", "scan", "until"}


def grown(key, name, visibility="public"):
    return {
        "key": key,
        "kind": key.split(".")[0],
        "visibility": visibility,
        "slug": key.split(".")[1],
        "name": {"eng": name},
        "description": {"eng": f"{name}."},
        "icon": f"https://cdn.example.com/icons/{key}.webp",
        "game": {},
    }


def species(key, name, low, high, ref=None, icon=None):
    cell = {"name": {"eng": name, "jpn": f"{name}のなまえ", "chs": f"{name}-chs"}}
    if ref:
        cell["ref"] = ref
    crop = {"key": key, "crop": [cell], "base": low * 2, "min": low, "max": high}
    return {**crop, "icon": icon} if icon else crop


def wanted_period(start, end, *groups):
    return {
        "start": start,
        "end": end,
        "groups": [{"crops": [{"eng": name} for name in group], "value": 50} for group in groups],
    }


def sold(key, name, visibility="public"):
    kind = key.split(".")[0]
    return {
        "key": key,
        "kind": kind,
        "visibility": visibility,
        "slug": key.split(".")[1],
        "name": {"eng": name},
        "description": {"eng": f"{name}."},
        "game": {"category": "functional" if kind == "furniture" else "hat"},
    }


def row(key, price, restocks="Daily rotation, 1 a day"):
    return {
        "item": [{"ref": key, "name": {"eng": key}}],
        "price": price,
        "restocks": {"eng": restocks},
    }


def section(section_id, rows):
    return {"id": section_id, "title": {"eng": section_id}, "columns": [], "rows": rows}


PUMPKIN_ICON = "https://cdn.miracleparade.com/icons/market/pumpkin.webp"
WANTED_NOW = {
    "seasons": [],
    "market": [
        wanted_period(
            "2020-01-08T06:00:00",
            "2999-01-01T05:59:59",
            ["Wheat", "Pumpkin", "Unknown Crop"],
            ["Wheat", "Tomato"],
            ["Wheat", "Tomato"],
        ),
    ],
}

MARKET_DATA = {
    "format": 1,
    "entities": [
        grown("crop.tomato", "Tomato"),
        grown("forage.wheat", "Wheat"),
        grown("crop.moon-melon", "Moon Melon"),
        grown("crop.secret-berry", "Secret Berry", visibility="held"),
        sold("furniture.star-lamp", "Star Lamp"),
        sold("furniture.cloud-sofa", "Cloud Sofa"),
        sold("clothing.straw-hat", "Straw Hat"),
        sold("furniture.hidden-throne", "Hidden Throne", visibility="held"),
        sold("furniture.seed-shelf", "Seed Shelf"),
        sold("furniture.prize-rug", "Prize Rug"),
    ],
    "datasets": {
        "greenmarket-crops": {
            "title": {"eng": "Greenmarket crops"},
            "sections": [
                section(
                    "crops",
                    [
                        species("tomato", "Tomato", 12, 48, "crop.tomato"),
                        species("pumpkin", "Pumpkin", 25, 100, icon=PUMPKIN_ICON),
                        species("wheat", "Wheat", 6, 24, "forage.wheat", icon=PUMPKIN_ICON),
                        species(
                            "berry",
                            "Secret Berry",
                            10,
                            40,
                            "crop.secret-berry",
                            icon="https://elsewhere.example.com/icons/berry.webp",
                        ),
                        {"key": "Bad Key", "crop": [{"name": {"eng": "Bad"}}], "min": 1, "max": 2},
                        {
                            "key": "upside-down",
                            "crop": [{"name": {"eng": "Odd"}}],
                            "min": 9,
                            "max": 2,
                        },
                        {"key": "nameless", "crop": [], "min": 1, "max": 2},
                    ],
                )
            ],
        },
        "calendar": {
            "seasons": [],
            "market": [
                wanted_period("2020-01-01T06:00:00", "2020-01-08T05:59:59", ["Pumpkin"]),
                {"start": "soon", "end": "later", "groups": []},
            ],
        },
        "shops": {
            "title": {"eng": "Shops"},
            "sections": [
                section(
                    "glenn-furniture",
                    [
                        row("furniture.star-lamp", 300),
                        row("furniture.cloud-sofa", 900),
                        row("furniture.hidden-throne", 5000),
                    ],
                ),
                section("glenn-hats", [row("clothing.straw-hat", 230)]),
                section("glenn-offers", [row("furniture.cloud-sofa", 450, "Temporary offer")]),
                section("glenn-supplies", [row("furniture.seed-shelf", 10, "Always in stock")]),
                section("prize-kiosk-84", [row("furniture.prize-rug", 60)]),
            ],
        },
    },
}


@pytest.fixture()
def stocked(db):
    import_data(db, MARKET_DATA)
    db.commit()


def open_market(db, calendar=WANTED_NOW):
    import_data(db, {"format": 1, "entities": [], "datasets": {"calendar": calendar}})
    db.commit()


def post(who, token=None, ip=None, **changes):
    headers = {}
    if token:
        headers[TOKEN] = token
    if ip:
        headers["X-Real-IP"] = ip
    server = changes.get("server")
    if server in friends.STAR_CODE_PREFIXES and "starCode" not in changes:
        changes["starCode"] = f"{friends.STAR_CODE_PREFIXES[server]}-ABCD1234"
    body = {**LISTING, **changes}
    if headers:
        return who.post(f"{BASE}/mine", json=body, headers=headers)
    return who.post(f"{BASE}/mine", json=body)


def listed(client, **params):
    response = client.get(f"{BASE}/listings", params=params)
    assert response.status_code == 200, response.text
    return response.json()["listings"]


def board(client, server="europe", **params):
    response = client.get(f"{BASE}/board", params={"server": server, **params})
    assert response.status_code == 200, response.text
    return response.json()


def mine(client, token=None):
    response = client.get(f"{BASE}/mine", headers={TOKEN: token} if token else {})
    assert response.status_code == 200, response.text
    return response.json()["listing"]


def age(db, listing_id, **ago):
    db.execute(
        update(MarketListing)
        .where(MarketListing.id == listing_id)
        .values(saved_at=datetime.now(UTC) - timedelta(**ago))
    )
    db.commit()


def test_a_visitor_posts_without_an_account_and_gets_a_token_once(anon, db, stocked):
    assert listed(anon) == []
    saved = post(anon, starCode="  eur-abcd1234 ", name="  Mochi  ")
    assert saved.status_code == 200, saved.text
    body = saved.json()
    token, listing = body["token"], body["listing"]
    assert len(token) >= 32
    assert listing["starCode"] == "EUR-ABCD1234" and listing["name"] == "Mochi"
    assert listing["crops"] == [{"id": "tomato", "price": 40}]
    assert listing["shop"] == ["furniture.star-lamp"]
    saved_at = datetime.fromisoformat(listing["savedAt"])
    assert datetime.fromisoformat(listing["expiresAt"]) - saved_at == timedelta(hours=24)
    stored = db.scalars(select(MarketListing)).one()
    assert stored.token_hash and stored.token_hash != token
    assert stored.user_id is None and stored.owner_ref_hash is None
    assert mine(anon, token) == listing
    assert mine(anon) is None and mine(anon, "wrong-token") is None
    public = listed(anon)
    assert [entry["id"] for entry in public] == [listing["id"]]
    assert set(public[0]) == PUBLIC_FIELDS
    assert token not in anon.get(f"{BASE}/listings").text
    assert stored.token_hash not in anon.get(f"{BASE}/listings").text
    assert stored.token_hash not in anon.get(f"{BASE}/board", params={"server": "europe"}).text


def test_the_token_updates_and_deletes_the_listing(anon, db, stocked):
    first = post(anon).json()
    token = first["token"]
    again = post(anon, token=token, starCode="EUR-ZZZZ9999", name="", shop=[]).json()
    assert again["token"] is None
    assert again["listing"]["id"] == first["listing"]["id"]
    assert again["listing"]["starCode"] == "EUR-ZZZZ9999" and again["listing"]["shop"] == []
    assert len(db.scalars(select(MarketListing)).all()) == 1

    stranger = post(anon, token="not-the-token").json()
    assert stranger["token"] and stranger["listing"]["id"] != first["listing"]["id"]
    assert len(listed(anon)) == 2

    assert anon.post(f"{BASE}/mine/delete").status_code == 401
    wrong = anon.post(f"{BASE}/mine/delete", headers={TOKEN: "not-the-token"})
    assert wrong.status_code == 200 and len(listed(anon)) == 2
    deleted = anon.post(f"{BASE}/mine/delete", headers={TOKEN: token})
    assert deleted.status_code == 200 and deleted.json() == {"listing": None}
    assert [entry["id"] for entry in listed(anon)] == [stranger["listing"]["id"]]
    assert mine(anon, token) is None


def test_an_expired_token_listing_is_replaced_with_a_new_token(anon, db, stocked):
    token = post(anon).json()["token"]
    db.execute(update(MarketListing).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
    db.commit()
    assert listed(anon) == [] and mine(anon, token) is None
    assert board(anon)["planets"] == 0
    renewed = post(anon, token=token).json()
    assert renewed["token"] is None
    assert len(db.scalars(select(MarketListing)).all()) == 1
    assert len(listed(anon)) == 1


def test_expired_listings_of_others_are_cleared_on_a_save(anon, db, stocked):
    post(anon, ip="10.0.0.1")
    db.execute(update(MarketListing).values(expires_at=datetime.now(UTC) - timedelta(hours=1)))
    db.commit()
    post(anon, ip="10.0.0.2")
    assert len(db.scalars(select(MarketListing)).all()) == 1


def test_a_signed_in_member_owns_by_account(login, anon, db, stocked):
    member = login("member", "secret-discord-name")
    assert member.client.post(f"{BASE}/mine", json=LISTING).status_code == 403
    assert member.client.post(f"{BASE}/mine/delete").status_code == 403
    saved = post(member)
    assert saved.status_code == 200, saved.text
    assert saved.json()["token"] is None
    user = db.scalars(select(User)).one()
    stored = db.scalars(select(MarketListing)).one()
    assert stored.user_id == user.id and stored.token_hash is None
    assert mine(member.client) == saved.json()["listing"]
    again = post(member, starCode="EUR-ZZZZ9999").json()["listing"]
    assert again["id"] == saved.json()["listing"]["id"]
    assert len(listed(anon)) == 1
    text = anon.get(f"{BASE}/listings").text + anon.get(f"{BASE}/board?server=europe").text
    for secret in (str(user.id), user.discord_id, user.username):
        assert secret and secret not in text
    assert member.post(f"{BASE}/mine/delete").json() == {"listing": None}
    assert listed(anon) == [] and mine(member.client) is None


def test_signing_in_adopts_the_listing_posted_with_a_token(login, anon, db, stocked):
    token = post(anon).json()["token"]
    member = login("member")
    assert mine(member.client, token)["starCode"] == "EUR-ABCD1234"
    saved = post(member, token=token, starCode="EUR-ZZZZ9999")
    assert saved.status_code == 200, saved.text
    stored = db.scalars(select(MarketListing)).one()
    assert stored.user_id is not None and stored.star_code == "EUR-ZZZZ9999"
    assert mine(anon, token) is None


def test_a_bot_posts_for_a_person_by_owner_reference(make_bot, anon, db, stocked):
    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS, SCOPE_MARKET))
    saved = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "1234567890"})
    assert saved.status_code == 200, saved.text
    assert saved.json()["token"] is None
    stored = db.scalars(select(MarketListing)).one()
    assert stored.owner_ref_hash and "1234567890" not in stored.owner_ref_hash
    assert stored.user_id is None and stored.token_hash is None

    other = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "555", "starCode": "EUR-OTHER1"})
    assert other.status_code == 200
    again = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "1234567890", "name": "Kiki"})
    assert again.json()["listing"]["id"] == saved.json()["listing"]["id"]
    assert len(db.scalars(select(MarketListing)).all()) == 2

    found = bot.get(f"{BASE}/mine", params={"ownerRef": "1234567890"}).json()["listing"]
    assert found["name"] == "Kiki"
    assert bot.get(f"{BASE}/mine", params={"ownerRef": "999"}).json()["listing"] is None
    assert "1234567890" not in anon.get(f"{BASE}/listings").text
    assert bot.post(f"{BASE}/mine/delete", json={"ownerRef": "1234567890"}).status_code == 200
    assert [entry["starCode"] for entry in listed(anon)] == ["EUR-OTHER1"]


def test_bots_need_the_scope_and_an_owner_reference(make_bot, login, anon, stocked):
    unscoped = make_bot(name="reader", scopes=(SCOPE_COLLECTIONS,))
    body = {**LISTING, "ownerRef": "1234567890"}
    assert unscoped.post(f"{BASE}/mine", json=body).status_code == 403
    assert unscoped.get(f"{BASE}/mine", params={"ownerRef": "1234567890"}).status_code == 403
    assert unscoped.post(f"{BASE}/mine/delete", json={"ownerRef": "12"}).status_code == 403
    scoped = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    assert scoped.post(f"{BASE}/mine", json=LISTING).status_code == 403
    assert scoped.post(f"{BASE}/mine/delete").status_code == 403
    assert scoped.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "no spaces"}).status_code == 422
    assert anon.post(f"{BASE}/mine", json=body).status_code == 403
    assert post(login("member"), ownerRef="1234567890").status_code == 403
    bad_key = anon.post(f"{BASE}/mine", json=body, headers={"Authorization": "Bearer mpk_nope"})
    assert bad_key.status_code == 401
    assert listed(anon) == []


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"starCode": "abc"}, "Star Code"),
        ({"starCode": "ABCD 1234"}, "Star Code"),
        ({"server": "moon"}, None),
        ({"name": "M" * 21}, "20 characters"),
        ({"name": "@mochi"}, "mention"),
        ({"name": "mochi.gg"}, "link"),
        ({"name": "zero​width"}, "characters"),
        ({"note": "free text"}, None),
        ({"crops": [], "shop": []}, "at least one"),
        ({"crops": [{"id": "tomato", "price": 11}]}, "12 to 48 for Tomato"),
        ({"crops": [{"id": "tomato", "price": 49}]}, "12 to 48 for Tomato"),
        ({"crops": [{"id": "tomato", "price": -1}]}, None),
        ({"crops": [{"id": "tomato", "price": 20.5}]}, None),
        ({"crops": [{"id": "tomato"}]}, None),
        ({"crops": [{"id": "tomato", "price": 20, "note": "x"}]}, None),
        ({"crops": [{"id": "crop.moon-melon", "price": 20}]}, "not a crop the Greenmarket buys"),
        ({"crops": [{"id": "crop.tomato", "price": 20}]}, "not a crop the Greenmarket buys"),
        ({"crops": [{"id": "Bad Key", "price": 1}]}, "not a crop the Greenmarket buys"),
        ({"crops": [{"id": "upside-down", "price": 5}]}, "not a crop the Greenmarket buys"),
        ({"crops": [{"id": "crop.nothing", "price": 20}]}, "not a crop the Greenmarket buys"),
        ({"crops": [{"id": "furniture.star-lamp", "price": 20}]}, "not a crop the Greenmarket"),
        ({"crops": [{"id": "tomato", "price": 20}] * 2}, "once"),
        ({"shop": ["furniture.nothing"]}, "not in the daily stock"),
        ({"shop": ["furniture.hidden-throne"]}, "not in the daily stock"),
        ({"shop": ["furniture.seed-shelf"]}, "not in the daily stock"),
        ({"shop": ["furniture.prize-rug"]}, "not in the daily stock"),
        ({"shop": ["tomato"]}, "not in the daily stock"),
        ({"shop": ["furniture.star-lamp", "furniture.star-lamp"]}, "once"),
        ({"shop": ["<b>hello</b>"]}, "not in the daily stock"),
    ],
)
def test_bad_listings_are_refused(anon, stocked, changes, message):
    response = post(anon, **changes)
    assert response.status_code == 422, response.text
    if message:
        assert message in response.json()["detail"]
    assert listed(anon) == []


def test_list_sizes_are_capped(anon, stocked, monkeypatch):
    monkeypatch.setattr(market, "MAX_CROPS", 1)
    monkeypatch.setattr(market, "MAX_SHOP_ITEMS", 1)
    crops = [{"id": "tomato", "price": 20}, {"id": "pumpkin", "price": 30}]
    too_many_crops = post(anon, crops=crops)
    assert too_many_crops.status_code == 422 and "up to 1 crop" in too_many_crops.json()["detail"]
    too_many_items = post(anon, shop=["furniture.star-lamp", "clothing.straw-hat"])
    assert too_many_items.status_code == 422
    assert "up to 1 shop" in too_many_items.json()["detail"]
    assert post(anon, shop=["x"] * 201).status_code == 422


def test_range_edges_forage_crops_and_offer_items_are_accepted(anon, stocked):
    crops = [
        {"id": "tomato", "price": 12},
        {"id": "pumpkin", "price": 100},
        {"id": "wheat", "price": 24},
    ]
    shop = ["furniture.cloud-sofa", "clothing.straw-hat"]
    saved = post(anon, crops=crops, shop=shop)
    assert saved.status_code == 200, saved.text
    assert saved.json()["listing"]["crops"] == crops
    assert saved.json()["listing"]["shop"] == shop
    assert post(anon, ip="10.0.0.9", crops=[], shop=shop).status_code == 200
    assert post(anon, ip="10.0.0.8", shop=[]).status_code == 200


def test_the_catalog_lists_what_can_be_posted(anon, db, stocked):
    assert anon.get(f"{BASE}/catalog").json()["servers"]["europe"]["wanted"] == []
    open_market(db)
    catalog = anon.get(f"{BASE}/catalog").json()
    assert [crop["id"] for crop in catalog["crops"]] == ["tomato", "pumpkin", "wheat"]
    tomato, pumpkin, _wheat = catalog["crops"]
    assert tomato == {
        "id": "tomato",
        "name": {"eng": "Tomato", "jpn": "Tomatoのなまえ", "chs": "Tomato-chs"},
        "entity": {
            "id": "crop.tomato",
            "kind": "crop",
            "slug": "tomato",
            "icon": "https://cdn.example.com/icons/crop.tomato.webp",
        },
        "icon": "https://cdn.example.com/icons/crop.tomato.webp",
        "base": 24,
        "min": 12,
        "max": 48,
    }
    assert pumpkin["entity"] is None and (pumpkin["min"], pumpkin["max"]) == (25, 100)
    assert pumpkin["icon"] == PUMPKIN_ICON
    assert _wheat["icon"] == "https://cdn.example.com/icons/forage.wheat.webp"
    assert {item["id"]: item["price"] for item in catalog["shop"]} == {
        "furniture.star-lamp": 300,
        "furniture.cloud-sofa": 900,
        "clothing.straw-hat": 230,
    }
    by_id = {item["id"]: item for item in catalog["shop"]}
    assert by_id["furniture.star-lamp"]["shelf"] == {
        "id": "glenn-furniture",
        "name": "glenn-furniture",
    }
    assert by_id["furniture.star-lamp"]["perDay"] == 1
    assert by_id["clothing.straw-hat"]["shelf"]["id"] == "glenn-hats"
    assert catalog["limits"] == {"crops": 60, "shop": 40, "hours": 24}
    assert catalog["servers"]["europe"] == {
        "utcOffset": 1,
        "resetHours": [6],
        "priceChangeHours": [12, 20],
        "wanted": [["wheat", "pumpkin"], ["wheat", "tomato"]],
    }


def test_the_catalog_names_each_shelf_in_sentence_case_with_its_daily_count(anon, db):
    shelf = section(
        "glenn-living",
        [row("furniture.star-lamp", 300, "Daily rotation, 3 a day")],
    )
    shelf["title"] = {"eng": "Glenn's Goods: Living Room & Decor Items"}
    odd = section("glenn-plain", [row("clothing.straw-hat", 230, "Daily rotation")])
    odd["title"] = {"eng": "Hats"}
    import_data(
        db,
        {
            **MARKET_DATA,
            "datasets": {
                **MARKET_DATA["datasets"],
                "shops": {**MARKET_DATA["datasets"]["shops"], "sections": [shelf, odd]},
            },
        },
    )
    db.commit()
    by_id = {item["id"]: item for item in anon.get(f"{BASE}/catalog").json()["shop"]}
    assert by_id["furniture.star-lamp"]["shelf"] == {
        "id": "glenn-living",
        "name": "Living room and decor items",
    }
    assert by_id["furniture.star-lamp"]["perDay"] == 3
    assert by_id["clothing.straw-hat"]["shelf"] == {"id": "glenn-plain", "name": "Hats"}
    assert "perDay" not in by_id["clothing.straw-hat"]


def test_the_shop_pool_follows_the_dataset(anon, db, stocked):
    assert post(anon, shop=["furniture.prize-rug"]).status_code == 422
    changed = {
        **MARKET_DATA["datasets"]["shops"],
        "sections": [section("glenn-furniture", [row("furniture.prize-rug", 60)])],
    }
    import_data(db, {"format": 1, "entities": [], "datasets": {"shops": changed}})
    db.commit()
    assert post(anon, shop=["furniture.prize-rug"]).status_code == 200
    assert post(anon, ip="10.0.0.2", shop=["furniture.star-lamp"]).status_code == 422


def test_server_clocks():
    noon_utc = datetime(2026, 12, 8, 12, 0, tzinfo=UTC)
    assert market.last_reset("europe", noon_utc) == datetime(2026, 12, 8, 5, 0, tzinfo=UTC)
    assert market.last_reset("america", noon_utc) == datetime(2026, 12, 8, 11, 0, tzinfo=UTC)
    assert market.last_reset("asia", noon_utc) == datetime(2026, 12, 7, 22, 0, tzinfo=UTC)
    assert market.last_reset("tw", noon_utc) == market.last_reset("asia", noon_utc)
    exactly = datetime(2026, 12, 8, 5, 0, tzinfo=UTC)
    assert market.last_reset("europe", exactly) == exactly
    just_before = exactly - timedelta(seconds=1)
    assert market.last_reset("europe", just_before) == exactly - timedelta(days=1)

    assert market.last_price_change("europe", noon_utc) == datetime(2026, 12, 8, 11, 0, tzinfo=UTC)
    assert market.last_price_change("america", noon_utc) == datetime(2026, 12, 8, 1, 0, tzinfo=UTC)
    assert market.last_price_change("asia", noon_utc) == datetime(2026, 12, 8, 12, 0, tzinfo=UTC)
    hours = market.PRICE_CHANGE_LOCAL_HOURS
    assert market.next_turn("europe", hours, noon_utc) == datetime(2026, 12, 8, 19, 0, tzinfo=UTC)
    assert market.next_turn("asia", hours, noon_utc) == datetime(2026, 12, 9, 4, 0, tzinfo=UTC)
    reset = market.RESET_LOCAL_HOURS
    assert market.next_turn("america", reset, noon_utc) == datetime(2026, 12, 9, 11, 0, tzinfo=UTC)
    for server, offset in market.SERVER_UTC_OFFSET.items():
        assert (market.RESET_LOCAL_HOURS[0] - offset) % 24 in push.RESET_HOURS_UTC, server


def pin_turns(monkeypatch, *, reset_ago, prices_ago):
    now = datetime.now(UTC)
    monkeypatch.setattr(market, "last_reset", lambda server, at=None: now - reset_ago)
    monkeypatch.setattr(market, "last_price_change", lambda server, at=None: now - prices_ago)


def test_shop_stock_goes_stale_at_the_daily_reset(anon, db, stocked, monkeypatch):
    pin_turns(monkeypatch, reset_ago=timedelta(hours=2), prices_ago=timedelta(hours=20))
    old = post(anon, ip="10.0.0.1", starCode="EUR-OLDPLANET").json()
    new = post(anon, ip="10.0.0.2", starCode="EUR-NEWPLANET", shop=["clothing.straw-hat"]).json()
    age(db, old["listing"]["id"], hours=3)

    by_code = {entry["starCode"]: entry for entry in listed(anon)}
    assert by_code["EUR-OLDPLANET"]["shop"] == []
    assert by_code["EUR-OLDPLANET"]["crops"] == LISTING["crops"]
    assert by_code["EUR-NEWPLANET"]["shop"] == ["clothing.straw-hat"]
    assert listed(anon, entity="furniture.star-lamp") == []
    assert [entry["starCode"] for entry in listed(anon, entity="clothing.straw-hat")] == [
        "EUR-NEWPLANET"
    ]
    assert len(listed(anon, entity="tomato")) == 2

    today = board(anon)
    assert today["planets"] == 2
    assert [item["id"] for item in today["shop"]] == ["clothing.straw-hat"]
    assert today["crops"][0]["planets"] == 2
    own = mine(anon, old["token"])
    assert own["shopExpired"] is True and own["cropsExpired"] is False and own["shop"] == []
    assert mine(anon, new["token"])["shopExpired"] is False


def test_crop_prices_go_stale_at_the_next_price_change(anon, db, stocked, monkeypatch):
    pin_turns(monkeypatch, reset_ago=timedelta(hours=10), prices_ago=timedelta(hours=2))
    old = post(anon, ip="10.0.0.1", starCode="EUR-OLDPLANET").json()
    post(anon, ip="10.0.0.2", starCode="EUR-NEWPLANET", crops=[{"id": "pumpkin", "price": 90}])
    age(db, old["listing"]["id"], hours=3)

    by_code = {entry["starCode"]: entry for entry in listed(anon)}
    assert by_code["EUR-OLDPLANET"]["crops"] == []
    assert by_code["EUR-OLDPLANET"]["shop"] == ["furniture.star-lamp"]
    assert listed(anon, entity="tomato") == []
    today = board(anon)
    assert [crop["id"] for crop in today["crops"]] == ["pumpkin"]
    assert today["shop"][0]["planets"] == 2
    own = mine(anon, old["token"])
    assert own["cropsExpired"] is True and own["shopExpired"] is False


def test_the_board_ranks_prices_and_counts_planets(anon, db, stocked):
    posts = [
        ("EUR-AAAA01", "Ann", 30, ["furniture.star-lamp"]),
        ("EUR-BBBB02", "Ben", 48, ["furniture.star-lamp", "furniture.cloud-sofa"]),
        ("EUR-CCCC03", "", 12, []),
    ]
    open_market(db)
    for index, (code, name, price, shop) in enumerate(posts):
        crops = [{"id": "tomato", "price": price}, {"id": "wheat", "price": 6}]
        if index == 0:
            crops.append({"id": "pumpkin", "price": 50})
        assert post(anon, ip=f"10.0.0.{index}", starCode=code, name=name, crops=crops, shop=shop)
    asia = [{"id": "tomato", "price": 20}, {"id": "wheat", "price": 6}]
    assert post(anon, ip="10.0.0.7", server="asia", starCode="ASIA-000001", crops=asia)

    today = board(anon, langs="jpn")
    assert today["server"] == "europe" and today["planets"] == 3
    for field in ("now", "cropsSince", "cropsUntil", "shopSince", "shopUntil"):
        assert datetime.fromisoformat(today[field]).tzinfo is not None
    assert today["cropsSince"] < today["now"] < today["cropsUntil"]
    assert today["shopSince"] < today["now"] < today["shopUntil"]

    assert today["wanted"] == [["wheat", "pumpkin"], ["wheat", "tomato"]]
    tomato, pumpkin, wheat = today["crops"]
    assert (wheat["id"], wheat["best"], wheat["planets"]) == ("wheat", 6, 3)
    assert (tomato["icon"], pumpkin["icon"]) == (tomato["entity"]["icon"], PUMPKIN_ICON)
    assert (tomato["id"], tomato["best"], tomato["planets"]) == ("tomato", 48, 3)
    assert (tomato["min"], tomato["max"], tomato["base"], tomato["wanted"]) == (12, 48, 24, True)
    assert tomato["entity"] == {
        "id": "crop.tomato",
        "kind": "crop",
        "slug": "tomato",
        "icon": "https://cdn.example.com/icons/crop.tomato.webp",
    }
    assert pumpkin["entity"] is None and pumpkin["wanted"] is True
    assert tomato["name"] == {"jpn": "Tomatoのなまえ", "eng": "Tomato"}
    assert [(offer["starCode"], offer["price"]) for offer in tomato["offers"]] == [
        ("EUR-BBBB02", 48),
        ("EUR-AAAA01", 30),
        ("EUR-CCCC03", 12),
    ]
    assert set(tomato["offers"][0]) == OFFER_FIELDS
    assert (pumpkin["id"], pumpkin["best"], pumpkin["planets"]) == ("pumpkin", 50, 1)

    lamp, sofa = today["shop"]
    assert (lamp["id"], lamp["price"], lamp["planets"]) == ("furniture.star-lamp", 300, 2)
    assert (sofa["id"], sofa["price"], sofa["planets"]) == ("furniture.cloud-sofa", 900, 1)
    assert {offer["starCode"] for offer in lamp["offers"]} == {"EUR-AAAA01", "EUR-BBBB02"}
    assert set(lamp["offers"][0]) == OFFER_FIELDS
    assert lamp["best"] is None and lamp["offers"][0]["price"] is None

    assert board(anon, server="asia")["planets"] == 1
    empty = board(anon, server="tw")
    assert (empty["planets"], empty["crops"], empty["shop"]) == (0, [], [])
    assert anon.get(f"{BASE}/board").status_code == 422
    assert anon.get(f"{BASE}/board", params={"server": "moon"}).status_code == 422


def test_the_board_counts_a_planet_once(anon, login, stocked):
    post(anon, ip="10.0.0.1", crops=[{"id": "tomato", "price": 20}])
    post(login("member"), crops=[{"id": "tomato", "price": 44}])
    assert len(listed(anon)) == 2
    today = board(anon)
    assert today["planets"] == 1
    assert [offer["price"] for offer in today["crops"][0]["offers"]] == [44]
    assert today["shop"][0]["planets"] == 1


def test_listings_filter_by_server_entity_and_since(anon, db, stocked):
    first = post(anon, ip="10.0.0.1", starCode="EUR-AAAA01").json()["listing"]
    second = post(anon, ip="10.0.0.2", server="asia", shop=["clothing.straw-hat"]).json()["listing"]
    age(db, first["id"], minutes=30)

    assert [entry["starCode"] for entry in listed(anon)] == ["ASIA-ABCD1234", "EUR-AAAA01"]
    assert [entry["starCode"] for entry in listed(anon, server="europe")] == ["EUR-AAAA01"]
    assert [entry["starCode"] for entry in listed(anon, entity="clothing.straw-hat")] == [
        "ASIA-ABCD1234"
    ]
    assert listed(anon, server="europe", entity="clothing.straw-hat") == []
    assert len(listed(anon, limit=1)) == 1

    ten_minutes_ago = (datetime.now(UTC) - timedelta(minutes=10)).isoformat()
    assert [entry["id"] for entry in listed(anon, since=ten_minutes_ago)] == [second["id"]]
    naive = (datetime.now(UTC) - timedelta(minutes=10)).replace(tzinfo=None).isoformat()
    assert [entry["id"] for entry in listed(anon, since=naive)] == [second["id"]]
    response = anon.get(f"{BASE}/listings").json()
    assert listed(anon, since=response["now"]) == []
    assert response["limit"] == market.LIST_LIMIT
    assert anon.get(f"{BASE}/listings", params={"since": "yesterday"}).status_code == 422
    assert anon.get(f"{BASE}/listings", params={"server": "moon"}).status_code == 422
    assert anon.get(f"{BASE}/listings", params={"limit": 1000}).status_code == 422


def test_anonymous_saves_are_limited_per_address(anon, stocked):
    first = post(anon, ip="10.1.1.1")
    token = first.json()["token"]
    codes = [
        post(anon, ip="10.1.1.1", token=token).status_code
        for _ in range(market.SAVES_PER_MINUTE + 1)
    ]
    assert codes == [200] * (market.SAVES_PER_MINUTE - 1) + [429, 429]
    assert post(anon, ip="10.1.1.2").status_code == 200


def test_anonymous_saves_have_a_daily_cap(anon, stocked, monkeypatch):
    monkeypatch.setattr(market, "SAVES_PER_MINUTE", 100)
    monkeypatch.setattr(market, "ANONYMOUS_SAVES_PER_DAY", 3)
    token = post(anon, ip="10.2.2.2").json()["token"]
    codes = [post(anon, ip="10.2.2.2", token=token).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    limited = post(anon, ip="10.2.2.2", token=token)
    assert int(limited.headers["retry-after"]) > 3600


def test_new_anonymous_listings_have_a_daily_cap(anon, stocked, monkeypatch):
    monkeypatch.setattr(market, "SAVES_PER_MINUTE", 100)
    monkeypatch.setattr(market, "ANONYMOUS_NEW_PER_DAY", 2)
    first = post(anon, ip="10.3.3.3", starCode="EUR-AAAA01")
    assert post(anon, ip="10.3.3.3", starCode="EUR-BBBB02").status_code == 200
    assert post(anon, ip="10.3.3.3", starCode="EUR-CCCC03").status_code == 429
    assert post(anon, ip="10.3.3.3", token=first.json()["token"]).status_code == 200
    assert post(anon, ip="10.3.3.3", starCode="bad").status_code == 422
    assert len(listed(anon)) == 2


def test_account_saves_are_limited_per_account(login, stocked):
    member = login("member")
    codes = [post(member).status_code for _ in range(market.SAVES_PER_MINUTE + 2)]
    assert codes == [200] * market.SAVES_PER_MINUTE + [429, 429]
    assert post(login("member", "someone-else")).status_code == 200


def test_admin_removes_a_listing(login, anon, db, stocked, caplog):
    listing = post(anon).json()["listing"]
    url = f"{BASE}/listings/{listing['id']}/remove"
    admin = login("admin")
    assert admin.client.post(url).status_code == 403
    with caplog.at_level(logging.WARNING, logger="miracleparade.market"):
        removed = admin.post(url)
    assert removed.status_code == 200, removed.text
    assert removed.json() == {"removed": listing["id"]}
    assert listed(anon) == []
    admin_id = db.scalar(select(User.id).where(User.username == "admin"))
    assert listing["id"] in caplog.text and str(admin_id) in caplog.text
    assert "EUR-ABCD1234" in caplog.text
    assert admin.post(url).status_code == 404


def test_only_admins_remove_listings(login, anon, make_bot, stocked):
    listing = post(anon).json()["listing"]
    url = f"{BASE}/listings/{listing['id']}/remove"
    assert anon.post(url).status_code == 401
    assert login("member").post(url).status_code == 403
    assert login("editor").post(url).status_code == 403
    assert make_bot(role="admin").post(url).status_code == 403
    assert [entry["id"] for entry in listed(anon)] == [listing["id"]]


def test_reads_are_not_cached_publicly(anon, stocked):
    post(anon)
    for path in ("listings", "board?server=europe", "catalog"):
        response = anon.get(f"{BASE}/{path}")
        assert response.status_code == 200
        assert "public" not in response.headers.get("cache-control", "")


def test_wanted_crops_follow_the_calendar_and_sort_first(anon, db, stocked):
    calendar = {
        "seasons": [],
        "market": [wanted_period("2020-01-01T06:00:00", "2999-01-01T05:59:59", ["Wheat"])],
    }
    open_market(db, calendar)
    crops = [{"id": "tomato", "price": 48}, {"id": "wheat", "price": 6}]
    assert post(anon, crops=crops).status_code == 200
    today = board(anon)
    assert today["wanted"] == [["wheat"]]
    assert [(crop["id"], crop["wanted"]) for crop in today["crops"]] == [
        ("wheat", True),
        ("tomato", False),
    ]


def test_the_wanted_period_is_read_in_server_time():
    crops = {"wheat": market.Crop("wheat", {"eng": "Wheat"}, 12, 6, 24, None)}
    calendar = {
        "market": [wanted_period("2026-12-07T06:00:00", "2026-12-14T05:59:59", ["Wheat"])],
    }
    data = market.MarketData((), crops, {}, market._read_periods(calendar, crops))
    opens_in_asia = datetime(2026, 12, 6, 22, 0, tzinfo=UTC)
    assert market.wanted_groups(data, "asia", opens_in_asia) == [["wheat"]]
    assert market.wanted_groups(data, "europe", opens_in_asia) == []
    assert market.wanted_groups(data, "europe", datetime(2026, 12, 7, 5, 0, tzinfo=UTC)) == [
        ["wheat"]
    ]
    assert market.wanted_groups(data, "america", datetime(2026, 12, 14, 11, 0, tzinfo=UTC)) == []
    assert market._read_periods(None, crops) == ()
    assert market._read_periods({"market": "soon"}, crops) == ()


def test_listings_saved_with_old_crop_ids_are_ignored(anon, db, stocked):
    saved = post(anon).json()
    old = [{"id": "crop.tomato", "price": 40}, {"id": "tomato", "price": 30}, "junk", {"id": 3}]
    db.execute(update(MarketListing).values(crops=old))
    db.commit()
    assert listed(anon)[0]["crops"] == [{"id": "tomato", "price": 30}]
    assert listed(anon, entity="crop.tomato") == []
    today = board(anon)
    assert [(crop["id"], crop["best"]) for crop in today["crops"]] == [("tomato", 30)]
    assert mine(anon, saved["token"])["crops"] == [{"id": "tomato", "price": 30}]
    db.execute(update(MarketListing).values(crops=[{"id": "crop.tomato", "price": 40}]))
    db.commit()
    assert board(anon)["crops"] == []
    own = mine(anon, saved["token"])
    assert own["crops"] == [] and own["cropsExpired"] is True


def test_without_the_crop_dataset_the_catalog_is_empty(anon, db):
    data = {
        "format": 1,
        "entities": MARKET_DATA["entities"],
        "datasets": {"shops": MARKET_DATA["datasets"]["shops"]},
    }
    import_data(db, data)
    db.commit()
    catalog = anon.get(f"{BASE}/catalog")
    assert catalog.status_code == 200, catalog.text
    assert catalog.json()["crops"] == []
    assert catalog.json()["servers"]["asia"]["wanted"] == []
    refused = post(anon)
    assert refused.status_code == 422 and "not a crop" in refused.json()["detail"]
    assert post(anon, crops=[]).status_code == 200
    today = board(anon)
    assert (today["crops"], today["wanted"], len(today["shop"])) == ([], [], 1)


def test_an_empty_database_still_answers(anon):
    assert anon.get(f"{BASE}/catalog").json()["crops"] == []
    assert board(anon)["planets"] == 0


def test_sharing_prices_needs_every_wanted_crop_of_one_group(anon, db, stocked):
    open_market(db)
    tomato = {"id": "tomato", "price": 40}
    wheat = {"id": "wheat", "price": 12}
    pumpkin = {"id": "pumpkin", "price": 60}

    alone = post(anon, crops=[tomato])
    assert alone.status_code == 422
    assert alone.json()["detail"] == (
        "Add the price for Wheat too: "
        "this week's market wants Wheat and Pumpkin or Wheat and Tomato."
    )
    shared = post(anon, crops=[wheat])
    assert shared.status_code == 422
    assert shared.json()["detail"].startswith("Add the price for Pumpkin too: ")
    assert listed(anon) == []

    assert post(anon, ip="10.0.0.1", crops=[tomato, wheat]).status_code == 200
    assert post(anon, ip="10.0.0.2", crops=[wheat, pumpkin]).status_code == 200
    assert post(anon, ip="10.0.0.3", crops=[pumpkin, tomato, wheat]).status_code == 200

    shop_only = post(anon, ip="10.0.0.4", crops=[])
    assert shop_only.status_code == 422
    assert shop_only.json()["detail"] == (
        "Add the prices for Wheat and Pumpkin or Wheat and Tomato: "
        "every listing needs this week's market prices."
    )
    nothing = post(anon, ip="10.0.0.4", crops=[], shop=[])
    assert nothing.json()["detail"] == shop_only.json()["detail"]


def test_the_missing_crop_message_names_them_all(anon, db, stocked):
    calendar = {
        "seasons": [],
        "market": [
            wanted_period(
                "2020-01-01T06:00:00", "2999-01-01T05:59:59", ["Tomato", "Pumpkin", "Wheat"]
            )
        ],
    }
    open_market(db, calendar)
    one = post(anon, crops=[{"id": "pumpkin", "price": 60}])
    assert one.json()["detail"] == (
        "Add the price for Tomato and Wheat too: "
        "this week's market wants Tomato, Pumpkin and Wheat."
    )
    two = post(anon, crops=[{"id": "pumpkin", "price": 60}, {"id": "tomato", "price": 20}])
    assert two.json()["detail"] == (
        "Add the price for Wheat too: this week's market wants Tomato, Pumpkin and Wheat."
    )
    extra_only = post(anon, crops=[], shop=["furniture.star-lamp"])
    assert extra_only.status_code == 422
    assert extra_only.json()["detail"] == (
        "Add the prices for Tomato, Pumpkin and Wheat: "
        "every listing needs this week's market prices."
    )
    assert post(anon, crops=[]).json()["detail"] == extra_only.json()["detail"]


def test_stored_listings_are_left_alone_when_the_wanted_crops_change(anon, db, stocked):
    saved = post(anon).json()
    open_market(db)
    assert listed(anon)[0]["crops"] == LISTING["crops"]
    assert mine(anon, saved["token"])["crops"] == LISTING["crops"]
    assert post(anon, token=saved["token"]).status_code == 422


def history_rows(db):
    rows = db.scalars(select(MarketObservation).order_by(MarketObservation.item)).all()
    return [(row.server, row.kind, row.item, row.price) for row in rows]


def test_a_save_is_recorded_in_the_history_without_the_star_code(anon, db, stocked):
    saved = post(anon, name="Mochi").json()
    assert history_rows(db) == [
        ("europe", "shop", "furniture.star-lamp", None),
        ("europe", "crop", "tomato", 40),
    ]
    crop, shop = db.scalars(select(MarketObservation).order_by(MarketObservation.kind)).all()
    now = datetime.now(UTC)
    assert crop.window_start == market.last_price_change("europe", now)
    assert shop.window_start == market.last_reset("europe", now)
    assert crop.planet_hash == shop.planet_hash == market.planet_hash("europe", "EUR-ABCD1234")
    assert crop.planet_hash != market.planet_hash("asia", "EUR-ABCD1234")
    stored = " ".join(
        str(value)
        for row in (crop, shop)
        for value in (row.server, row.kind, row.item, row.planet_hash)
    )
    for secret in ("EUR-ABCD1234", "Mochi", saved["token"]):
        assert secret not in stored


def test_history_keeps_one_row_per_planet_item_and_window(anon, db, stocked, monkeypatch):
    token = post(anon).json()["token"]
    post(anon, token=token, crops=[{"id": "tomato", "price": 44}])
    post(anon, ip="10.0.0.2", crops=[{"id": "tomato", "price": 41}], shop=[])
    assert history_rows(db) == [
        ("europe", "shop", "furniture.star-lamp", None),
        ("europe", "crop", "tomato", 41),
    ]
    post(anon, ip="10.0.0.3", starCode="EUR-OTHER1", crops=[{"id": "tomato", "price": 20}], shop=[])
    assert len(history_rows(db)) == 3

    later = datetime.now(UTC) + timedelta(hours=9)
    monkeypatch.setattr(market, "last_price_change", lambda server, at=None: later)
    monkeypatch.setattr(market, "last_reset", lambda server, at=None: later)
    post(anon, token=token, crops=[{"id": "tomato", "price": 30}])
    rows = history_rows(db)
    assert len(rows) == 5
    assert sorted(price for _, kind, _, price in rows if kind == "crop") == [20, 30, 41]
    assert sum(1 for _, kind, _, _ in rows if kind == "shop") == 2


def test_history_survives_delete_and_expiry_but_not_an_admin_removal(anon, login, db, stocked):
    kept = post(anon, ip="10.0.0.1").json()
    junk = post(anon, ip="10.0.0.2", starCode="EUR-JUNK0001").json()
    assert len(history_rows(db)) == 4
    removed = login("admin").post(f"{BASE}/listings/{junk['listing']['id']}/remove")
    assert removed.status_code == 200, removed.text
    rows = db.scalars(select(MarketObservation)).all()
    assert len(rows) == 2
    assert {row.planet_hash for row in rows} == {market.planet_hash("europe", "EUR-ABCD1234")}

    anon.post(f"{BASE}/mine/delete", headers={TOKEN: kept["token"]})
    assert listed(anon) == [] and len(history_rows(db)) == 2
    post(anon, ip="10.0.0.3", starCode="EUR-THIRD0001", crops=[], shop=["clothing.straw-hat"])
    db.execute(update(MarketListing).values(expires_at=datetime.now(UTC) - timedelta(hours=1)))
    db.commit()
    post(anon, ip="10.0.0.4", starCode="EUR-FOURTH001", crops=[], shop=["clothing.straw-hat"])
    assert len(db.scalars(select(MarketListing)).all()) == 1
    assert len(history_rows(db)) == 4


def test_admins_read_the_history_with_filters_and_crop_windows(anon, login, db, stocked):
    post(anon, ip="10.0.0.1", starCode="EUR-AAAA01", crops=[{"id": "tomato", "price": 20}])
    post(anon, ip="10.0.0.2", starCode="EUR-BBBB02", crops=[{"id": "tomato", "price": 40}])
    post(anon, ip="10.0.0.3", starCode="EUR-CCCC03", crops=[{"id": "tomato", "price": 45}], shop=[])
    post(
        anon,
        ip="10.0.0.4",
        starCode="ASIA-DDDD04",
        server="asia",
        crops=[],
        shop=["clothing.straw-hat"],
    )
    admin = login("admin")

    everything = admin.get(f"{BASE}/history")
    assert everything.status_code == 200, everything.text
    body = everything.json()
    assert len(body["rows"]) == 6 and body["more"] is False
    assert body["limit"] == market.HISTORY_LIMIT
    assert set(body["rows"][0]) == {
        "server",
        "kind",
        "item",
        "price",
        "window",
        "observedAt",
        "planet",
    }
    assert all(len(row["planet"]) == 16 for row in body["rows"])
    for secret in ("EUR-AAAA01", "EUR-BBBB02", "Mochi"):
        assert secret not in everything.text
    assert body["cropWindows"] == [
        {
            "server": "europe",
            "item": "tomato",
            "window": market.last_price_change("europe").isoformat(),
            "min": 20,
            "median": 40.0,
            "max": 45,
            "planets": 3,
        }
    ]

    def rows(**params):
        return admin.get(f"{BASE}/history", params=params).json()

    assert len(rows(server="asia")["rows"]) == 1 and rows(server="asia")["cropWindows"] == []
    assert {row["kind"] for row in rows(kind="shop")["rows"]} == {"shop"}
    assert len(rows(kind="crop", item="tomato")["rows"]) == 3
    assert rows(item="pumpkin")["rows"] == []
    capped = rows(limit=2)
    assert len(capped["rows"]) == 2 and capped["more"] is True
    assert capped["cropWindows"][0]["planets"] == 3
    tomorrow = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    yesterday = (datetime.now(UTC) - timedelta(days=1)).isoformat()
    assert rows(**{"from": tomorrow})["rows"] == []
    assert rows(to=yesterday)["rows"] == []
    assert len(rows(**{"from": yesterday, "to": tomorrow})["rows"]) == 6
    assert admin.get(f"{BASE}/history", params={"kind": "gem"}).status_code == 422
    assert admin.get(f"{BASE}/history", params={"limit": 100000}).status_code == 422


def test_only_admins_read_the_history(anon, login, make_bot, stocked):
    post(anon)
    assert anon.get(f"{BASE}/history").status_code == 401
    assert login("member").get(f"{BASE}/history").status_code == 403
    assert login("editor").get(f"{BASE}/history").status_code == 403
    assert make_bot(role="admin").get(f"{BASE}/history").status_code == 403
    assert make_bot(name="mobai", scopes=(SCOPE_MARKET,)).get(f"{BASE}/history").status_code == 403


def test_history_does_not_leak_into_public_answers(anon, db, stocked):
    post(anon)
    planet = market.planet_hash("europe", "EUR-ABCD1234")
    public = [
        anon.get(f"{BASE}/catalog"),
        anon.get(f"{BASE}/listings"),
        anon.get(f"{BASE}/board", params={"server": "europe"}),
        anon.get("/v1"),
    ]
    for response in public:
        assert response.status_code == 200
        assert planet not in response.text and planet[:16] not in response.text
        assert "planet_hash" not in response.text and "cropWindows" not in response.text
    assert anon.get("/v1/market-history").status_code == 404
    assert anon.get("/v1/datasets/market-history").status_code == 404


def test_without_a_running_period_a_shop_only_listing_is_fine(anon, stocked):
    assert post(anon, crops=[]).status_code == 200
    nothing = post(anon, ip="10.0.0.2", crops=[], shop=[])
    assert nothing.status_code == 422 and "at least one" in nothing.json()["detail"]


def test_shop_items_take_an_optional_price_in_either_shape(anon, db, stocked):
    shop = [
        "furniture.star-lamp",
        {"id": "furniture.cloud-sofa", "price": 450},
        {"id": "clothing.straw-hat"},
    ]
    saved = post(anon, shop=shop)
    assert saved.status_code == 200, saved.text
    listing = saved.json()["listing"]
    assert listing["shop"] == ["furniture.star-lamp", "furniture.cloud-sofa", "clothing.straw-hat"]
    assert listing["shopPrices"] == {"furniture.cloud-sofa": 450}
    public = listed(anon)[0]
    assert public["shop"] == listing["shop"] and public["shopPrices"] == listing["shopPrices"]
    assert mine(anon, saved.json()["token"])["shopPrices"] == {"furniture.cloud-sofa": 450}
    assert [entry["id"] for entry in listed(anon, entity="furniture.cloud-sofa")] == [listing["id"]]

    plain = post(anon, ip="10.0.0.2", starCode="EUR-PLAIN1")
    assert plain.json()["listing"]["shop"] == ["furniture.star-lamp"]
    assert plain.json()["listing"]["shopPrices"] == {}


@pytest.mark.parametrize(
    ("shop", "message"),
    [
        ([{"id": "furniture.star-lamp", "price": 0}], "between 1 and 600, not 0"),
        ([{"id": "furniture.star-lamp", "price": -5}], "between 1 and 600"),
        (
            [{"id": "furniture.star-lamp", "price": 601}],
            "The price for Star Lamp must be between 1",
        ),
        ([{"id": "furniture.cloud-sofa", "price": 1801}], "between 1 and 1800"),
        ([{"id": "furniture.star-lamp", "price": 20.5}], None),
        ([{"id": "furniture.star-lamp", "price": "cheap"}], None),
        ([{"id": "furniture.star-lamp", "price": 10, "note": "x"}], None),
        ([{"price": 10}], None),
        ([{"id": "furniture.nothing", "price": 10}], "not in the daily stock"),
        (["furniture.star-lamp", {"id": "furniture.star-lamp", "price": 10}], "once"),
    ],
)
def test_bad_shop_prices_are_refused(anon, stocked, shop, message):
    response = post(anon, shop=shop)
    assert response.status_code == 422, response.text
    if message:
        assert message in response.json()["detail"]
    assert listed(anon) == []


def test_shop_price_edges_are_accepted(anon, stocked):
    shop = [
        {"id": "furniture.star-lamp", "price": 1},
        {"id": "furniture.cloud-sofa", "price": 1800},
    ]
    assert post(anon, shop=shop).status_code == 200
    assert market.shop_price_ceiling(None) == market.SHOP_PRICE_MAX
    assert market.shop_price_ceiling(300) == 600


def test_the_board_sorts_shop_offers_cheapest_first(anon, db, stocked, monkeypatch):
    pin_turns(monkeypatch, reset_ago=timedelta(hours=1), prices_ago=timedelta(hours=1))
    prices = [("EUR-AAAA01", 300), ("EUR-BBBB02", None), ("EUR-CCCC03", 150), ("EUR-DDDD04", 150)]
    for index, (code, price) in enumerate(prices):
        item = {"id": "furniture.star-lamp", "price": price} if price else "furniture.star-lamp"
        saved = post(anon, ip=f"10.0.0.{index}", starCode=code, shop=[item, "clothing.straw-hat"])
        age(db, saved.json()["listing"]["id"], minutes=10 - index)
    hat, lamp = sorted(board(anon)["shop"], key=lambda item: item["id"])
    assert (lamp["price"], lamp["best"], lamp["planets"]) == (300, 150, 4)
    assert [(offer["starCode"], offer["price"]) for offer in lamp["offers"]] == [
        ("EUR-DDDD04", 150),
        ("EUR-CCCC03", 150),
        ("EUR-AAAA01", 300),
        ("EUR-BBBB02", None),
    ]
    assert (hat["price"], hat["best"]) == (230, None)
    assert [offer["starCode"] for offer in hat["offers"]] == [
        "EUR-DDDD04",
        "EUR-CCCC03",
        "EUR-BBBB02",
        "EUR-AAAA01",
    ]


def test_old_shop_rows_and_stale_stock_still_read(anon, db, stocked, monkeypatch):
    saved = post(anon, shop=[{"id": "furniture.star-lamp", "price": 250}]).json()
    db.execute(
        update(MarketListing).values(
            shop=["clothing.straw-hat", {"id": "furniture.star-lamp", "price": 250}, 7, {"id": 3}]
        )
    )
    db.commit()
    entry = listed(anon)[0]
    assert entry["shop"] == ["clothing.straw-hat", "furniture.star-lamp"]
    assert entry["shopPrices"] == {"furniture.star-lamp": 250}
    pin_turns(monkeypatch, reset_ago=timedelta(0), prices_ago=timedelta(hours=20))
    age(db, saved["listing"]["id"], hours=1)
    stale = mine(anon, saved["token"])
    assert stale["shop"] == [] and stale["shopPrices"] == {} and stale["shopExpired"] is True


def test_history_records_the_posted_shop_price(anon, db, stocked):
    post(anon, shop=["clothing.straw-hat", {"id": "furniture.star-lamp", "price": 250}])
    assert history_rows(db) == [
        ("europe", "shop", "clothing.straw-hat", None),
        ("europe", "shop", "furniture.star-lamp", 250),
        ("europe", "crop", "tomato", 40),
    ]


def report(who, listing_id, ip=None, **body):
    payload = {"reason": "wrong_price", **body}
    url = f"{BASE}/listings/{listing_id}/report"
    if ip:
        return who.post(url, json=payload, headers={"X-Real-IP": ip})
    return who.post(url, json=payload)


@pytest.fixture()
def sent(monkeypatch):
    messages = []
    monkeypatch.setattr(notify, "send_market", messages.append)
    return messages


def test_anyone_reports_a_listing_and_the_channel_hears(anon, db, stocked, sent):
    listing = post(anon, ip="10.0.0.1", name="Mochi").json()["listing"]
    done = report(
        anon, listing["id"], ip="10.0.0.2", reason="bad_code", note="  Code  does not work "
    )
    assert done.status_code == 200, done.text
    assert done.json() == {"reported": listing["id"]}
    stored = db.scalars(select(MarketReport)).one()
    assert (stored.reason, stored.note) == ("bad_code", "Code does not work")
    assert stored.reporter_hash == market.reporter_hash("ip:10.0.0.2")
    assert "10.0.0.2" not in stored.reporter_hash
    assert len(listed(anon)) == 1

    assert len(sent) == 1
    content = sent[0]["content"]
    for part in (
        "Star Code does not work",
        "EUR-ABCD1234",
        "Mochi",
        "europe",
        "Code does not work",
        "Tomato 40",
        "Star Lamp",
        "Reports: 1 (still visible)",
        "http://frontend.test/account#market",
    ):
        assert part in content, part
    assert sent[0]["allowed_mentions"] == {"parse": []}
    assert "10.0.0.2" not in content and stored.reporter_hash not in content


def test_report_message_neutralizes_mentions_and_clips():
    message = notify.market_report_message(
        {
            "reason": "offensive_name",
            "note": "@everyone look `here`",
            "starCode": "EUR-ABCD1234",
            "server": "asia",
            "name": "@here",
            "crops": [],
            "shop": ["Lamp 300"] * 200,
            "reports": 3,
            "hidden": True,
        },
        "https://site.test/",
    )
    content = message["content"]
    assert "@everyone" not in content and "@here" not in content
    assert "offensive name" in content and "hidden until an admin reviews it" in content
    assert "Crops:" not in content and len(content) < 1500
    assert content.endswith("https://site.test/account#market")
    assert message["allowed_mentions"] == {"parse": []}


@pytest.mark.parametrize(
    "body",
    [
        {"reason": "boring"},
        {"reason": ""},
        {"note": "n" * 201},
        {"note": "see www.example.com"},
        {"note": "ping @mochi"},
        {"extra": "field"},
        {"ownerRef": "1234567890"},
    ],
)
def test_bad_reports_are_refused(anon, db, stocked, sent, body):
    listing = post(anon, ip="10.0.0.1").json()["listing"]
    response = report(anon, listing["id"], ip="10.0.0.2", **body)
    assert response.status_code in (403, 422), response.text
    assert db.scalars(select(MarketReport)).all() == [] and sent == []


def test_a_reporter_reports_a_listing_once_and_not_their_own(anon, login, db, stocked, sent):
    saved = post(anon, ip="10.0.0.1").json()
    listing = saved["listing"]
    own = anon.post(
        f"{BASE}/listings/{listing['id']}/report",
        json={"reason": "other"},
        headers={TOKEN: saved["token"], "X-Real-IP": "10.0.0.9"},
    )
    assert own.status_code == 422 and "your own" in own.json()["detail"]

    assert report(anon, listing["id"], ip="10.0.0.2").status_code == 200
    again = report(anon, listing["id"], ip="10.0.0.2", reason="other")
    assert again.status_code == 409 and "already" in again.json()["detail"]

    member = login("member")
    assert (
        member.client.post(
            f"{BASE}/listings/{listing['id']}/report", json={"reason": "other"}
        ).status_code
        == 403
    )
    assert report(member, listing["id"]).status_code == 200
    assert report(member, listing["id"]).status_code == 409
    mine = post(member, starCode="EUR-MINE0001").json()["listing"]
    assert report(member, mine["id"]).status_code == 422
    assert len(db.scalars(select(MarketReport)).all()) == 2 and len(sent) == 2

    missing = "00000000-0000-0000-0000-000000000000"
    assert report(anon, missing, ip="10.0.0.3").status_code == 404
    db.execute(update(MarketListing).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
    db.commit()
    assert report(anon, listing["id"], ip="10.0.0.4").status_code == 404


def test_reports_are_rate_limited(anon, stocked, sent, monkeypatch):
    ids = [
        post(anon, ip=f"10.0.1.{at}", starCode=f"EUR-CODE{at:04d}").json()["listing"]["id"]
        for at in range(4)
    ]
    monkeypatch.setattr(market, "REPORTS_PER_MINUTE", 2)
    codes = [report(anon, listing_id, ip="10.9.9.9").status_code for listing_id in ids[:3]]
    assert codes == [200, 200, 429]
    assert report(anon, ids[0], ip="10.9.9.8").status_code == 200

    monkeypatch.setattr(market, "REPORTS_PER_MINUTE", 100)
    monkeypatch.setattr(market, "REPORTS_PER_DAY", 1)
    assert report(anon, ids[1], ip="10.9.9.7").status_code == 200
    capped = report(anon, ids[2], ip="10.9.9.7")
    assert capped.status_code == 429 and int(capped.headers["retry-after"]) > 3600


def test_three_reporters_hide_a_listing_until_an_admin_acts(anon, login, db, stocked, sent):
    saved = post(anon, ip="10.0.0.1").json()
    listing = saved["listing"]
    other = post(anon, ip="10.0.0.5", starCode="EUR-OTHER1").json()["listing"]
    for at in (2, 3):
        assert report(anon, listing["id"], ip=f"10.0.0.{at}").status_code == 200
    assert len(listed(anon)) == 2 and board(anon)["planets"] == 2
    assert mine(anon, saved["token"])["hidden"] is False
    assert report(anon, listing["id"], ip="10.0.0.4").status_code == 200

    assert [entry["id"] for entry in listed(anon)] == [other["id"]]
    assert board(anon)["planets"] == 1
    assert listed(anon, entity="tomato") == [listed(anon)[0]]
    own = mine(anon, saved["token"])
    assert own["hidden"] is True and own["starCode"] == "EUR-ABCD1234"
    assert "Reports: 3 (hidden until an admin reviews it)" in sent[-1]["content"]
    assert "hidden" not in listed(anon)[0]

    admin = login("admin")
    open_now = admin.get(f"{BASE}/reports")
    assert open_now.status_code == 200, open_now.text
    body = open_now.json()
    assert body["hideAt"] == 3 and len(body["listings"]) == 1
    entry = body["listings"][0]
    assert (entry["listingId"], entry["starCode"], entry["hidden"]) == (
        listing["id"],
        "EUR-ABCD1234",
        True,
    )
    assert entry["crops"] == ["Tomato 40"] and entry["shop"] == ["Star Lamp"]
    assert len(entry["reports"]) == 3
    assert set(entry["reports"][0]) == {"reason", "note", "createdAt"}
    for secret in ("10.0.0.2", market.reporter_hash("ip:10.0.0.2")):
        assert secret not in open_now.text

    url = f"{BASE}/listings/{listing['id']}/dismiss-reports"
    assert admin.client.post(url).status_code == 403
    assert admin.post(url).json() == {"dismissed": listing["id"]}
    assert len(listed(anon)) == 2 and mine(anon, saved["token"])["hidden"] is False
    assert admin.get(f"{BASE}/reports").json()["listings"] == []
    assert report(anon, listing["id"], ip="10.0.0.2").status_code == 200


def test_removing_or_expiring_a_listing_clears_its_reports(anon, login, db, stocked, sent):
    first = post(anon, ip="10.0.0.1").json()["listing"]
    second = post(anon, ip="10.0.0.2", starCode="EUR-SECOND1").json()["listing"]
    report(anon, first["id"], ip="10.0.0.8")
    report(anon, second["id"], ip="10.0.0.8")
    assert login("admin").post(f"{BASE}/listings/{first['id']}/remove").status_code == 200
    assert [row.listing_id for row in db.scalars(select(MarketReport))] == [
        db.scalars(select(MarketListing.id)).one()
    ]
    db.execute(update(MarketListing).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
    db.commit()
    post(anon, ip="10.0.0.3", starCode="EUR-THIRD1")
    assert db.scalars(select(MarketReport)).all() == []


def test_only_admins_see_and_dismiss_reports(anon, login, make_bot, stocked, sent):
    listing = post(anon, ip="10.0.0.1").json()["listing"]
    report(anon, listing["id"], ip="10.0.0.2")
    url = f"{BASE}/listings/{listing['id']}/dismiss-reports"
    assert anon.get(f"{BASE}/reports").status_code == 401
    assert anon.post(url).status_code == 401
    for who in (login("member"), login("editor"), make_bot(role="admin")):
        assert who.get(f"{BASE}/reports").status_code == 403
        assert who.post(url).status_code == 403
    missing = "00000000-0000-0000-0000-000000000000"
    assert (
        login("admin", "boss").post(f"{BASE}/listings/{missing}/dismiss-reports").status_code == 404
    )


def test_a_bot_reports_for_a_person(make_bot, anon, db, stocked, sent):
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    listing = post(anon, ip="10.0.0.1").json()["listing"]
    url = f"{BASE}/listings/{listing['id']}/report"
    assert bot.post(url, json={"reason": "other"}).status_code == 403
    assert bot.post(url, json={"reason": "other", "ownerRef": "111"}).status_code == 200
    assert bot.post(url, json={"reason": "other", "ownerRef": "111"}).status_code == 409
    assert bot.post(url, json={"reason": "other", "ownerRef": "222"}).status_code == 200
    hashes = {row.reporter_hash for row in db.scalars(select(MarketReport))}
    assert hashes == {market.reporter_hash("ref:111"), market.reporter_hash("ref:222")}
    assert all("111" not in each for each in hashes)

    theirs = bot.post(
        f"{BASE}/mine", json={**LISTING, "starCode": "EUR-BOT0001", "ownerRef": "333"}
    )
    own_url = f"{BASE}/listings/{theirs.json()['listing']['id']}/report"
    assert bot.post(own_url, json={"reason": "other", "ownerRef": "333"}).status_code == 422
    unscoped = make_bot(name="reader", scopes=(SCOPE_COLLECTIONS,))
    assert unscoped.post(url, json={"reason": "other", "ownerRef": "444"}).status_code == 403


def observe(db, server, kind, item, price, window, planet, seen=None):
    db.add(
        MarketObservation(
            server=server,
            kind=kind,
            item=item,
            price=price,
            window_start=window,
            planet_hash=planet,
            observed_at=seen or window + timedelta(minutes=5),
        )
    )


def test_the_dashboard_aggregates_price_windows(anon, login, db, stocked):
    open_market(db)
    now = datetime.now(UTC).replace(microsecond=0)
    first, second, old = now - timedelta(days=2), now - timedelta(days=1), now - timedelta(days=20)
    for planet, price in (("p1", 20), ("p2", 30), ("p3", 46)):
        observe(db, "europe", "crop", "tomato", price, first, planet)
    for planet, price in (("p1", 12), ("p2", 14)):
        observe(db, "europe", "crop", "tomato", price, second, planet)
    observe(db, "europe", "crop", "tomato", 48, old, "p9")
    observe(db, "europe", "crop", "wheat", 10, first, "p1")
    observe(db, "asia", "crop", "tomato", 40, first, "p5")
    db.commit()
    admin = login("admin")

    def board_of(**params):
        response = admin.get(f"{BASE}/dashboard", params={"server": "europe", **params})
        assert response.status_code == 200, response.text
        return response.json()

    week = board_of(crop="tomato", days=7)
    assert (week["server"], week["crop"], week["days"]) == ("europe", "tomato", 7)
    assert week["points"] == [
        {"window": first.isoformat(), "min": 20, "median": 30.0, "max": 46, "planets": 3},
        {"window": second.isoformat(), "min": 12, "median": 13.0, "max": 14, "planets": 2},
    ]
    assert [point["max"] for point in board_of(crop="tomato", days=30)["points"]] == [48, 46, 14]
    assert len(board_of(crop="tomato", days=0)["points"]) == 3

    assert [entry["item"] for entry in week["wanted"]] == ["wheat", "pumpkin", "tomato"]
    wheat, pumpkin, tomato = week["wanted"]
    assert wheat["points"] == [
        {"window": first.isoformat(), "min": 10, "median": 10.0, "max": 10, "planets": 1}
    ]
    assert pumpkin["points"] == [] and tomato["points"] == week["points"]
    assert board_of(days=7)["crop"] == "wheat"
    assert board_of(crop="crop.nothing", days=7)["crop"] == "wheat"
    assert {crop["id"] for crop in week["crops"]} == {"tomato", "pumpkin", "wheat", "berry"}
    assert week["crops"][0]["name"]["eng"] == "Tomato"
    assert admin.get(f"{BASE}/dashboard", params={"days": 5}).status_code == 422
    assert admin.get(f"{BASE}/dashboard", params={"server": "moon"}).status_code == 422


def test_the_dashboard_counts_days_goods_and_headlines(anon, login, db, stocked, sent):
    now = datetime.now(UTC).replace(microsecond=0)
    day_one, day_two = now - timedelta(days=3), now - timedelta(days=2)
    for planet in ("p1", "p2"):
        observe(db, "europe", "shop", "furniture.star-lamp", 250, day_one, planet, seen=day_one)
    observe(db, "europe", "shop", "furniture.star-lamp", None, day_two, "p1", seen=day_two)
    observe(db, "europe", "shop", "clothing.straw-hat", 200, day_two, "p3", seen=day_two)
    observe(db, "asia", "shop", "clothing.straw-hat", 100, day_two, "p4", seen=day_two)
    observe(db, "europe", "crop", "tomato", 20, day_one, "p1", seen=day_one)
    db.commit()
    first = post(anon, ip="10.0.0.1").json()["listing"]
    post(anon, ip="10.0.0.2", starCode="EUR-SECOND1")
    post(anon, ip="10.0.0.3", starCode="ASIA-000001", server="asia")
    for at in range(3):
        assert report(anon, first["id"], ip=f"10.5.0.{at}").status_code == 200

    body = login("admin").get(f"{BASE}/dashboard", params={"server": "europe", "days": 30}).json()
    assert body["headline"] == {
        "live": {"america": 0, "europe": 2, "asia": 1, "tw": 0},
        "planetsLastDay": 3,
        "openReports": 1,
        "hidden": 1,
    }
    days = {entry["day"]: entry["planets"] for entry in body["daily"]}
    assert days[day_one.date().isoformat()] == {"america": 0, "europe": 2, "asia": 0, "tw": 0}
    assert days[day_two.date().isoformat()] == {"america": 0, "europe": 2, "asia": 1, "tw": 0}
    assert days[now.date().isoformat()]["europe"] == 2

    lamp, hat = body["goods"]
    assert (lamp["item"], lamp["sightings"], lamp["priced"]) == ("furniture.star-lamp", 5, 2)
    assert (lamp["average"], lamp["catalog"], lamp["name"]["eng"]) == (250.0, 300, "Star Lamp")
    assert (hat["item"], hat["sightings"], hat["average"], hat["catalog"]) == (
        "clothing.straw-hat",
        1,
        200.0,
        230,
    )
    text = login("admin", "second").get(f"{BASE}/dashboard").text
    assert "planet_hash" not in text and market.planet_hash("europe", "EUR-ABCD1234") not in text


def test_only_admins_open_the_dashboard(anon, login, make_bot, stocked):
    assert anon.get(f"{BASE}/dashboard").status_code == 401
    assert login("member").get(f"{BASE}/dashboard").status_code == 403
    assert login("editor").get(f"{BASE}/dashboard").status_code == 403
    assert make_bot(role="admin").get(f"{BASE}/dashboard").status_code == 403
    empty = login("admin").get(f"{BASE}/dashboard")
    assert empty.status_code == 200
    assert (empty.json()["points"], empty.json()["daily"], empty.json()["goods"]) == ([], [], [])


def feed(bot, **params):
    response = bot.get(f"{BASE}/reports/feed", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def test_only_market_bots_read_the_report_feed(anon, login, make_bot, stocked):
    url = f"{BASE}/reports/feed"
    assert anon.get(url).status_code == 401
    assert login("member").get(url).status_code == 403
    assert login("admin").get(url).status_code == 403
    assert make_bot(name="reader", scopes=("queue:read",)).get(url).status_code == 403
    assert make_bot(name="writer", scopes=("edits:write",)).get(url).status_code == 403
    bot = make_bot(name="mobai", scopes=("market:write",))
    assert bot.get(url).status_code == 200
    assert bot.get(url, params={"limit": 0}).status_code == 422
    assert bot.get(url, params={"limit": 101}).status_code == 422
    assert bot.get(url, params={"since": "yesterday"}).status_code == 422


def test_the_report_feed_starts_at_the_cursor(anon, make_bot, db, stocked, sent):
    bot = make_bot(name="mobai", scopes=("market:write",))
    listing = post(anon, ip="10.0.0.1", name="Mochi").json()["listing"]
    assert report(anon, listing["id"], ip="10.0.0.2").status_code == 200
    first = feed(bot)
    assert first["reports"] == [] and first["more"] is False
    assert datetime.fromisoformat(first["now"]) <= datetime.now(UTC)

    assert (
        report(anon, listing["id"], ip="10.0.0.3", reason="bad_code", note="no planet").status_code
        == 200
    )
    told = bot.post(
        f"{BASE}/listings/{listing['id']}/report",
        json={"reason": "offensive_name", "ownerRef": "4242424242"},
    )
    assert told.status_code == 200, told.text
    body = feed(bot, since=first["now"])
    assert [(entry["reason"], entry["source"]) for entry in body["reports"]] == [
        ("bad_code", "site"),
        ("offensive_name", "bot"),
    ]
    site = body["reports"][0]
    stored = db.scalars(select(MarketReport).where(MarketReport.reason == "bad_code")).one()
    assert site == {
        "id": str(stored.id),
        "createdAt": stored.created_at.isoformat(),
        "reason": "bad_code",
        "note": "no planet",
        "source": "site",
        "listing": {
            "id": listing["id"],
            "starCode": "EUR-ABCD1234",
            "server": "europe",
            "name": "Mochi",
            "photo": "",
            "crops": site["listing"]["crops"],
            "shop": site["listing"]["shop"],
            "savedAt": site["listing"]["savedAt"],
        },
        "reports": 3,
        "hidden": True,
    }
    assert site["listing"]["crops"] and all(
        isinstance(line, str) for line in site["listing"]["crops"]
    )
    assert site["listing"]["shop"] and all(
        isinstance(line, str) for line in site["listing"]["shop"]
    )
    assert feed(bot, since=body["now"])["reports"] == []

    text = bot.get(f"{BASE}/reports/feed", params={"since": first["now"]}).text
    for secret in ("10.0.0.3", "4242424242", "reporter", stored.reporter_hash, "ownerRef"):
        assert secret not in text


def test_the_report_feed_pages_oldest_first(anon, make_bot, db, stocked, sent):
    bot = make_bot(name="mobai", scopes=("market:write",))
    start = feed(bot)["now"]
    listing = post(anon, ip="10.0.0.1").json()["listing"]
    other = post(anon, ip="10.0.0.9", starCode="EUR-OTHER001").json()["listing"]
    for at, target in enumerate((listing, other, listing)):
        assert report(anon, target["id"], ip=f"10.6.0.{at}", note=f"n{at}").status_code == 200
    page = feed(bot, since=start, limit=2)
    assert [entry["note"] for entry in page["reports"]] == ["n0", "n1"]
    assert page["more"] is True and page["now"] == page["reports"][-1]["createdAt"]
    assert [entry["reports"] for entry in page["reports"]] == [2, 1]
    assert not any(entry["hidden"] for entry in page["reports"])
    rest = feed(bot, since=page["now"], limit=2)
    assert [entry["note"] for entry in rest["reports"]] == ["n2"] and rest["more"] is False
    assert feed(bot, since=rest["now"])["reports"] == []


def test_reports_reach_a_webhook_only_when_the_market_one_is_set(anon, stocked, monkeypatch):
    calls = []

    class Reply:
        def raise_for_status(self):
            return None

    def fake(url, json, timeout):
        calls.append((url, json))
        return Reply()

    monkeypatch.setattr(notify.httpx, "post", fake)
    monkeypatch.setattr(get_settings(), "discord_review_webhook_url", "https://discord.test/review")
    monkeypatch.setattr(get_settings(), "discord_market_webhook_url", "")
    listing = post(anon, ip="10.0.0.1").json()["listing"]
    assert report(anon, listing["id"], ip="10.0.0.2").status_code == 200
    assert calls == []

    monkeypatch.setattr(get_settings(), "discord_market_webhook_url", "https://discord.test/market")
    assert report(anon, listing["id"], ip="10.0.0.3").status_code == 200
    assert [url for url, _payload in calls] == ["https://discord.test/market"]
    assert "Market listing reported" in calls[0][1]["content"]


V1_BOARD = "/v1/market/board"


def test_the_public_board_matches_the_site_and_is_open_to_any_origin(anon, db, stocked):
    open_market(db)
    crops = [{"id": "tomato", "price": 30}, {"id": "wheat", "price": 6}]
    assert post(anon, crops=crops).status_code == 200
    served = anon.get(V1_BOARD, params={"server": "europe", "langs": "jpn"})
    assert served.status_code == 200
    assert served.headers["access-control-allow-origin"] == "*"
    assert served.headers["cache-control"].startswith("public")
    site, public = board(anon, langs="jpn"), served.json()
    assert public.pop("now") and site.pop("now")
    assert public == site and public["crops"] and public["shop"]
    assert all(set(each) == OFFER_FIELDS for row in public["crops"] for each in row["offers"])
    assert all(set(each) == OFFER_FIELDS for row in public["shop"] for each in row["offers"])
    assert anon.get(V1_BOARD).status_code == 422
    assert anon.get(V1_BOARD, params={"server": "moon"}).status_code == 422


def test_the_public_board_names_a_crop_without_a_page_only_when_it_has_our_picture(
    anon, db, stocked, monkeypatch
):
    open_market(db)
    crops = [{"id": "pumpkin", "price": 50}, {"id": "tomato", "price": 30}]
    crops.append({"id": "wheat", "price": 6})
    assert post(anon, crops=crops).status_code == 200

    def named():
        served = anon.get(V1_BOARD, params={"server": "europe"}).json()
        return {crop["id"] for crop in served["crops"]}, served["wanted"]

    assert named() == ({"pumpkin", "tomato", "wheat"}, board(anon)["wanted"])
    data = market.market_data(db)
    unpictured = {**data.crops, "pumpkin": replace(data.crops["pumpkin"], icon=None)}
    monkeypatch.setattr(market, "_market_data", replace(data, crops=unpictured))
    market._boards.clear()
    assert named() == ({"tomato", "wheat"}, [["wheat"], ["wheat", "tomato"]])


def test_the_public_board_names_no_unreleased_item(anon, db, stocked):
    open_market(db)
    crops = [{"id": "tomato", "price": 30}, {"id": "wheat", "price": 6}]
    assert post(anon, crops=crops).status_code == 200
    assert anon.get(V1_BOARD, params={"server": "europe"}).json()["shop"]
    held = update(Entity).where(Entity.key == "furniture.star-lamp").values(visibility="held")
    db.execute(held)
    db.commit()
    served = anon.get(V1_BOARD, params={"server": "europe"})
    assert served.json()["shop"] == [] and "Star Lamp" not in served.text


def test_the_public_board_names_no_unreleased_crop_and_no_account(login, anon, db, stocked):
    berry = wanted_period("2020-01-08T06:00:00", "2999-01-01T05:59:59", ["Secret Berry", "Tomato"])
    open_market(db, {"seasons": [], "market": [berry]})
    member = login("member", "secret-discord-name")
    assert post(member, crops=[{"id": "tomato", "price": 30}]).status_code == 200
    crops = [{"id": "berry", "price": 20}, {"id": "tomato", "price": 30}]
    db.execute(update(MarketListing).values(crops=crops))
    db.commit()
    user = db.scalars(select(User)).one()
    for client in (anon, member.client):
        served = client.get(V1_BOARD, params={"server": "europe"})
        assert [crop["id"] for crop in served.json()["crops"]] == ["tomato"]
        assert served.json()["wanted"] == [["tomato"]]
        for secret in ("berry", "Berry", str(user.id), user.discord_id, user.username):
            assert secret not in served.text


def test_the_public_board_is_documented_and_the_private_routes_are_not(anon):
    paths = anon.get("/openapi.json").json()["paths"]
    assert paths[V1_BOARD]["get"]["description"]
    assert not [path for path in paths if "/editor/" in path or "/overlay/" in path]


HELD_WANTED = {
    "seasons": [],
    "market": [
        wanted_period(
            "2020-01-08T06:00:00",
            "2999-01-01T05:59:59",
            ["Secret Berry", "Tomato", "Wheat"],
            ["Secret Berry"],
        )
    ],
}
SECRETS = ("berry", "Berry", "hidden-throne", "Hidden Throne")


def names_nothing_held(response):
    assert not [secret for secret in SECRETS if secret in response.text], response.text
    return response


def test_the_site_catalog_names_nothing_held(anon, db, stocked):
    open_market(db, HELD_WANTED)
    catalog = names_nothing_held(anon.get(f"{BASE}/catalog")).json()
    assert [crop["id"] for crop in catalog["crops"]] == ["tomato", "pumpkin", "wheat"]
    assert all(each["wanted"] == [["tomato", "wheat"]] for each in catalog["servers"].values())


def test_a_held_crop_that_is_wanted_is_neither_required_nor_named(anon, db, stocked):
    open_market(db, HELD_WANTED)
    tomato, wheat = {"id": "tomato", "price": 20}, {"id": "wheat", "price": 6}
    none = names_nothing_held(post(anon, crops=[]))
    assert none.json()["detail"] == (
        "Add the prices for Tomato and Wheat: every listing needs this week's market prices."
    )
    one = names_nothing_held(post(anon, crops=[tomato]))
    assert one.json()["detail"] == (
        "Add the price for Wheat too: this week's market wants Tomato and Wheat."
    )
    assert names_nothing_held(post(anon, crops=[tomato, wheat])).status_code == 200


def test_a_week_that_wants_only_held_crops_requires_none(anon, db, stocked):
    berry = wanted_period("2020-01-08T06:00:00", "2999-01-01T05:59:59", ["Secret Berry"])
    open_market(db, {"seasons": [], "market": [berry]})
    assert post(anon, crops=[]).status_code == 200
    assert board(anon)["wanted"] == []


@pytest.mark.parametrize("price", [20, 9999])
def test_a_held_crop_or_item_is_refused_like_an_unknown_one(anon, db, stocked, price):
    for key in ("berry", "nothing"):
        refused = post(anon, crops=[*LISTING["crops"], {"id": key, "price": price}])
        assert refused.status_code == 422
        assert refused.json() == {"detail": f"'{key}' is not a crop the Greenmarket buys."}
    for key in ("furniture.hidden-throne", "furniture.nothing"):
        for item in (key, {"id": key, "price": price}):
            write_limiter.reset()
            refused = post(anon, shop=[item])
            assert refused.status_code == 422
            detail = f"'{key}' is not in the daily stock of Glenn's Goods."
            assert refused.json() == {"detail": detail}
    assert db.scalars(select(MarketListing)).all() == []


def test_what_is_held_after_it_was_listed_disappears_everywhere(anon, db, stocked):
    open_market(db, HELD_WANTED)
    crops = [{"id": "tomato", "price": 30}, {"id": "wheat", "price": 6}]
    saved = post(anon, crops=crops, shop=["furniture.star-lamp", "furniture.cloud-sofa"]).json()
    token, listing_id = saved["token"], saved["listing"]["id"]
    db.execute(
        update(MarketListing).values(
            crops=[*crops, {"id": "berry", "price": 20}],
            shop=["furniture.star-lamp", {"id": "furniture.hidden-throne", "price": 9}],
        )
    )
    db.commit()
    params = {"server": "europe"}
    answers = {
        "mine": anon.get(f"{BASE}/mine", headers={TOKEN: token}),
        "listings": anon.get(f"{BASE}/listings"),
        "card": anon.get(f"{BASE}/listings/{listing_id}/card"),
        "board": anon.get(f"{BASE}/board", params=params),
        "v1 board": anon.get(V1_BOARD, params=params),
    }
    for response in answers.values():
        assert response.status_code == 200, response.text
        names_nothing_held(response)
    own = answers["mine"].json()["listing"]
    assert own["crops"] == crops
    assert own["shop"] == ["furniture.star-lamp"] and own["shopPrices"] == {}
    for item in ("berry", "furniture.hidden-throne"):
        asked = {**params, "item": item}
        for path in (f"{BASE}/offers", "/v1/market/offers"):
            assert anon.get(path, params=asked).status_code == 404
        assert anon.get(f"{BASE}/listings", params={"entity": item}).json()["listings"] == []


def test_passport_prices_leave_out_a_held_crop(db, stocked):
    tomato, berry = {"id": "tomato", "price": 20}, {"id": "berry", "price": 20}
    with pytest.raises(Invalid, match="is not a crop the Greenmarket buys"):
        market.checked_passport_prices(db, "europe", [("tomato", 20), ("berry", 20)])
    stored = {**market.checked_passport_prices(db, "europe", [("tomato", 20)])}
    stored["crops"] = [tomato, berry]
    assert market.passport_prices_state(db, stored) == {"server": "europe", "crops": [tomato]}


def test_thirteen_released_crops_are_all_listed_wanted_and_accepted(anon, db):
    names = [f"Crop {chr(65 + at)}" for at in range(13)]
    keys = [f"plant-{at}" for at in range(13)]
    crops = [
        species(key, name, 10 + at, 40 + at, f"crop.{key}")
        for at, (key, name) in enumerate(zip(keys, names, strict=True))
    ]
    import_data(
        db,
        {
            "format": 1,
            "entities": [grown(f"crop.{key}", name) for key, name in zip(keys, names, strict=True)],
            "datasets": {
                "greenmarket-crops": {
                    "title": {"eng": "Crops"},
                    "sections": [section("crops", crops)],
                }
            },
        },
    )
    db.commit()
    wanted = [names[at : at + 3] for at in (0, 3)]
    period = wanted_period("2020-01-08T06:00:00", "2999-01-01T05:59:59", *wanted)
    open_market(db, {"seasons": [], "market": [period]})
    catalog = anon.get(f"{BASE}/catalog").json()
    ranges = [(crop["id"], crop["min"], crop["max"]) for crop in catalog["crops"]]
    assert ranges == [(key, 10 + at, 40 + at) for at, key in enumerate(keys)]
    assert catalog["servers"]["europe"]["wanted"] == [keys[:3], keys[3:6]]
    prices = [{"id": key, "price": 20 + at} for at, key in enumerate(keys)]
    saved = post(anon, crops=prices, shop=[])
    assert saved.status_code == 200 and saved.json()["listing"]["crops"] == prices
    assert {crop["id"] for crop in board(anon)["crops"]} == set(keys)


BROKEN_BODIES = [
    {"shop": ["x\udfff"]},
    {"shop": [{"id": "x\ud800", "price": 5}]},
    {"crops": [{"id": "\ud83dtomato", "price": 40}]},
    {"name": "Mochi\udfff"},
    {"\udfff": 1},
]


def sent_raw(body):
    return {"content": json.dumps(body), "headers": {"content-type": "application/json"}}


@pytest.mark.parametrize("changes", BROKEN_BODIES)
@pytest.mark.parametrize("who", ["visitor", "member"])
def test_a_body_with_half_a_character_is_refused(anon, login, db, stocked, who, changes):
    client = anon if who == "visitor" else login("member")
    refused = client.post(f"{BASE}/mine", **sent_raw({**LISTING, **changes}))
    assert refused.status_code == 400, refused.text
    assert refused.json() == {"detail": SURROGATE_REFUSAL}
    assert db.scalars(select(MarketListing)).all() == []


@pytest.mark.parametrize("changes", [{"crops": [("x\udfff", 5)]}, {"shop": [("x\udfff", 5)]}])
def test_a_refusal_of_an_unprintable_id_can_be_sent(db, stocked, changes):
    body = {"star_code": "EUR-ABCD1234", "server": "europe", "name": ""}
    with pytest.raises(Invalid) as refused:
        market.check_listing(db, **body, **{"crops": [], "shop": [], **changes})
    assert "'x?' is not" in refused.value.message
    assert refused.value.message.encode()
