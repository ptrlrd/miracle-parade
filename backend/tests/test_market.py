import logging
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.models import MarketListing, User
from app.services import market, push
from app.services.editing import SCOPE_COLLECTIONS, SCOPE_MARKET
from app.services.importer import import_data

BASE = "/api/editor/market"
TOKEN = "X-Market-Token"
LISTING = {
    "starCode": "abcd-1234",
    "server": "europe",
    "name": "Mochi",
    "crops": [{"id": "crop.tomato", "price": 40}],
    "shop": ["furniture.star-lamp"],
}
PUBLIC_FIELDS = {"id", "starCode", "name", "server", "crops", "shop", "savedAt", "expiresAt"}


def priced(key, name, low_high, kind="crop", visibility="public"):
    extra = (
        [
            {"label": {"eng": "Greenmarket price range"}, "value": {"eng": f"{low_high} Dough"}},
        ]
        if low_high
        else []
    )
    return {
        "key": key,
        "kind": kind,
        "visibility": visibility,
        "slug": key.split(".")[1],
        "name": {"eng": name, "jpn": f"{name}のなまえ"},
        "description": {"eng": f"{name}."},
        "game": {"extra": extra},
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


MARKET_DATA = {
    "format": 1,
    "entities": [
        priced("crop.tomato", "Tomato", "12–48"),
        priced("crop.pumpkin", "Pumpkin", "25–100"),
        priced("forage.wheat", "Wheat", "6–24", kind="forage"),
        priced("crop.moon-melon", "Moon Melon", None),
        priced("crop.secret-berry", "Secret Berry", "10–40", visibility="held"),
        sold("furniture.star-lamp", "Star Lamp"),
        sold("furniture.cloud-sofa", "Cloud Sofa"),
        sold("clothing.straw-hat", "Straw Hat"),
        sold("furniture.hidden-throne", "Hidden Throne", visibility="held"),
        sold("furniture.seed-shelf", "Seed Shelf"),
        sold("furniture.prize-rug", "Prize Rug"),
    ],
    "datasets": {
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
        }
    },
}


@pytest.fixture()
def stocked(db):
    import_data(db, MARKET_DATA)
    db.commit()


def post(who, token=None, ip=None, **changes):
    headers = {}
    if token:
        headers[TOKEN] = token
    if ip:
        headers["X-Real-IP"] = ip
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
    saved = post(anon, starCode="  abcd-1234 ", name="  Mochi  ")
    assert saved.status_code == 200, saved.text
    body = saved.json()
    token, listing = body["token"], body["listing"]
    assert len(token) >= 32
    assert listing["starCode"] == "ABCD-1234" and listing["name"] == "Mochi"
    assert listing["crops"] == [{"id": "crop.tomato", "price": 40}]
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
    again = post(anon, token=token, starCode="ZZZZ-9999", name="", shop=[]).json()
    assert again["token"] is None
    assert again["listing"]["id"] == first["listing"]["id"]
    assert again["listing"]["starCode"] == "ZZZZ-9999" and again["listing"]["shop"] == []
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
    again = post(member, starCode="ZZZZ-9999").json()["listing"]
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
    assert mine(member.client, token)["starCode"] == "ABCD-1234"
    saved = post(member, token=token, starCode="ZZZZ-9999")
    assert saved.status_code == 200, saved.text
    stored = db.scalars(select(MarketListing)).one()
    assert stored.user_id is not None and stored.star_code == "ZZZZ-9999"
    assert mine(anon, token) is None


def test_a_bot_posts_for_a_person_by_owner_reference(make_bot, anon, db, stocked):
    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS, SCOPE_MARKET))
    saved = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "1234567890"})
    assert saved.status_code == 200, saved.text
    assert saved.json()["token"] is None
    stored = db.scalars(select(MarketListing)).one()
    assert stored.owner_ref_hash and "1234567890" not in stored.owner_ref_hash
    assert stored.user_id is None and stored.token_hash is None

    other = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "555", "starCode": "OTHER-1"})
    assert other.status_code == 200
    again = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "1234567890", "name": "Kiki"})
    assert again.json()["listing"]["id"] == saved.json()["listing"]["id"]
    assert len(db.scalars(select(MarketListing)).all()) == 2

    found = bot.get(f"{BASE}/mine", params={"ownerRef": "1234567890"}).json()["listing"]
    assert found["name"] == "Kiki"
    assert bot.get(f"{BASE}/mine", params={"ownerRef": "999"}).json() == {"listing": None}
    assert "1234567890" not in anon.get(f"{BASE}/listings").text
    assert bot.post(f"{BASE}/mine/delete", json={"ownerRef": "1234567890"}).status_code == 200
    assert [entry["starCode"] for entry in listed(anon)] == ["OTHER-1"]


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
        ({"crops": [{"id": "crop.tomato", "price": 11}]}, "12 to 48 for Tomato"),
        ({"crops": [{"id": "crop.tomato", "price": 49}]}, "12 to 48 for Tomato"),
        ({"crops": [{"id": "crop.tomato", "price": -1}]}, None),
        ({"crops": [{"id": "crop.tomato", "price": 20.5}]}, None),
        ({"crops": [{"id": "crop.tomato"}]}, None),
        ({"crops": [{"id": "crop.tomato", "price": 20, "note": "x"}]}, None),
        ({"crops": [{"id": "crop.moon-melon", "price": 20}]}, "not a crop the Greenmarket buys"),
        ({"crops": [{"id": "crop.secret-berry", "price": 20}]}, "not a crop the Greenmarket"),
        ({"crops": [{"id": "crop.nothing", "price": 20}]}, "not a crop the Greenmarket buys"),
        ({"crops": [{"id": "furniture.star-lamp", "price": 20}]}, "not a crop the Greenmarket"),
        ({"crops": [{"id": "crop.tomato", "price": 20}] * 2}, "once"),
        ({"shop": ["furniture.nothing"]}, "not in the daily stock"),
        ({"shop": ["furniture.hidden-throne"]}, "not in the daily stock"),
        ({"shop": ["furniture.seed-shelf"]}, "not in the daily stock"),
        ({"shop": ["furniture.prize-rug"]}, "not in the daily stock"),
        ({"shop": ["crop.tomato"]}, "not in the daily stock"),
        ({"shop": ["furniture.star-lamp", "furniture.star-lamp"]}, "once"),
        ({"shop": ["<b>hello</b>"]}, "not in the daily stock"),
        ({"shop": [{"id": "furniture.star-lamp"}]}, None),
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
    crops = [{"id": "crop.tomato", "price": 20}, {"id": "crop.pumpkin", "price": 30}]
    too_many_crops = post(anon, crops=crops)
    assert too_many_crops.status_code == 422 and "up to 1 crop" in too_many_crops.json()["detail"]
    too_many_items = post(anon, shop=["furniture.star-lamp", "clothing.straw-hat"])
    assert too_many_items.status_code == 422
    assert "up to 1 shop" in too_many_items.json()["detail"]
    assert post(anon, shop=["x"] * 201).status_code == 422


def test_range_edges_forage_crops_and_offer_items_are_accepted(anon, stocked):
    crops = [
        {"id": "crop.tomato", "price": 12},
        {"id": "crop.pumpkin", "price": 100},
        {"id": "forage.wheat", "price": 24},
    ]
    shop = ["furniture.cloud-sofa", "clothing.straw-hat"]
    saved = post(anon, crops=crops, shop=shop)
    assert saved.status_code == 200, saved.text
    assert saved.json()["listing"]["crops"] == crops
    assert saved.json()["listing"]["shop"] == shop
    assert post(anon, ip="10.0.0.9", crops=[], shop=shop).status_code == 200
    assert post(anon, ip="10.0.0.8", shop=[]).status_code == 200


def test_the_catalog_lists_what_can_be_posted(anon, stocked):
    catalog = anon.get(f"{BASE}/catalog").json()
    assert {crop["id"]: (crop["min"], crop["max"]) for crop in catalog["crops"]} == {
        "crop.tomato": (12, 48),
        "crop.pumpkin": (25, 100),
        "forage.wheat": (6, 24),
    }
    assert {item["id"]: item["price"] for item in catalog["shop"]} == {
        "furniture.star-lamp": 300,
        "furniture.cloud-sofa": 900,
        "clothing.straw-hat": 230,
    }
    assert catalog["limits"] == {"crops": 60, "shop": 40, "hours": 24}
    assert catalog["servers"]["europe"] == {
        "utcOffset": 1,
        "resetHours": [6],
        "priceChangeHours": [12, 20],
    }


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
    old = post(anon, ip="10.0.0.1", starCode="OLD-PLANET").json()
    new = post(anon, ip="10.0.0.2", starCode="NEW-PLANET", shop=["clothing.straw-hat"]).json()
    age(db, old["listing"]["id"], hours=3)

    by_code = {entry["starCode"]: entry for entry in listed(anon)}
    assert by_code["OLD-PLANET"]["shop"] == []
    assert by_code["OLD-PLANET"]["crops"] == LISTING["crops"]
    assert by_code["NEW-PLANET"]["shop"] == ["clothing.straw-hat"]
    assert listed(anon, entity="furniture.star-lamp") == []
    assert [entry["starCode"] for entry in listed(anon, entity="clothing.straw-hat")] == [
        "NEW-PLANET"
    ]
    assert len(listed(anon, entity="crop.tomato")) == 2

    today = board(anon)
    assert today["planets"] == 2
    assert [item["id"] for item in today["shop"]] == ["clothing.straw-hat"]
    assert today["crops"][0]["planets"] == 2
    own = mine(anon, old["token"])
    assert own["shopExpired"] is True and own["cropsExpired"] is False and own["shop"] == []
    assert mine(anon, new["token"])["shopExpired"] is False


def test_crop_prices_go_stale_at_the_next_price_change(anon, db, stocked, monkeypatch):
    pin_turns(monkeypatch, reset_ago=timedelta(hours=10), prices_ago=timedelta(hours=2))
    old = post(anon, ip="10.0.0.1", starCode="OLD-PLANET").json()
    post(anon, ip="10.0.0.2", starCode="NEW-PLANET", crops=[{"id": "crop.pumpkin", "price": 90}])
    age(db, old["listing"]["id"], hours=3)

    by_code = {entry["starCode"]: entry for entry in listed(anon)}
    assert by_code["OLD-PLANET"]["crops"] == []
    assert by_code["OLD-PLANET"]["shop"] == ["furniture.star-lamp"]
    assert listed(anon, entity="crop.tomato") == []
    today = board(anon)
    assert [crop["id"] for crop in today["crops"]] == ["crop.pumpkin"]
    assert today["shop"][0]["planets"] == 2
    own = mine(anon, old["token"])
    assert own["cropsExpired"] is True and own["shopExpired"] is False


def test_the_board_ranks_prices_and_counts_planets(anon, db, stocked):
    posts = [
        ("AAAA-1", "Ann", 30, ["furniture.star-lamp"]),
        ("BBBB-2", "Ben", 48, ["furniture.star-lamp", "furniture.cloud-sofa"]),
        ("CCCC-3", "", 12, []),
    ]
    for index, (code, name, price, shop) in enumerate(posts):
        crops = [{"id": "crop.tomato", "price": price}]
        if index == 0:
            crops.append({"id": "crop.pumpkin", "price": 50})
        assert post(anon, ip=f"10.0.0.{index}", starCode=code, name=name, crops=crops, shop=shop)
    post(anon, ip="10.0.0.7", server="asia", starCode="ASIA-1")

    today = board(anon, langs="jpn")
    assert today["server"] == "europe" and today["planets"] == 3
    for field in ("now", "cropsSince", "cropsUntil", "shopSince", "shopUntil"):
        assert datetime.fromisoformat(today[field]).tzinfo is not None
    assert today["cropsSince"] < today["now"] < today["cropsUntil"]
    assert today["shopSince"] < today["now"] < today["shopUntil"]

    tomato, pumpkin = today["crops"]
    assert (tomato["id"], tomato["best"], tomato["planets"]) == ("crop.tomato", 48, 3)
    assert (tomato["min"], tomato["max"], tomato["kind"], tomato["slug"]) == (
        12,
        48,
        "crop",
        "tomato",
    )
    assert tomato["name"] == {"jpn": "Tomatoのなまえ", "eng": "Tomato"}
    assert [(offer["starCode"], offer["price"]) for offer in tomato["offers"]] == [
        ("BBBB-2", 48),
        ("AAAA-1", 30),
        ("CCCC-3", 12),
    ]
    assert set(tomato["offers"][0]) == {"listingId", "starCode", "name", "savedAt", "price"}
    assert (pumpkin["id"], pumpkin["best"], pumpkin["planets"]) == ("crop.pumpkin", 50, 1)

    lamp, sofa = today["shop"]
    assert (lamp["id"], lamp["price"], lamp["planets"]) == ("furniture.star-lamp", 300, 2)
    assert (sofa["id"], sofa["price"], sofa["planets"]) == ("furniture.cloud-sofa", 900, 1)
    assert {offer["starCode"] for offer in lamp["offers"]} == {"AAAA-1", "BBBB-2"}
    assert set(lamp["offers"][0]) == {"listingId", "starCode", "name", "savedAt"}

    assert board(anon, server="asia")["planets"] == 1
    empty = board(anon, server="tw")
    assert (empty["planets"], empty["crops"], empty["shop"]) == (0, [], [])
    assert anon.get(f"{BASE}/board").status_code == 422
    assert anon.get(f"{BASE}/board", params={"server": "moon"}).status_code == 422


def test_the_board_counts_a_planet_once(anon, login, stocked):
    post(anon, ip="10.0.0.1", crops=[{"id": "crop.tomato", "price": 20}])
    post(login("member"), crops=[{"id": "crop.tomato", "price": 44}])
    assert len(listed(anon)) == 2
    today = board(anon)
    assert today["planets"] == 1
    assert [offer["price"] for offer in today["crops"][0]["offers"]] == [44]
    assert today["shop"][0]["planets"] == 1


def test_listings_filter_by_server_entity_and_since(anon, db, stocked):
    first = post(anon, ip="10.0.0.1", starCode="AAAA-1").json()["listing"]
    second = post(
        anon, ip="10.0.0.2", starCode="BBBB-2", server="asia", shop=["clothing.straw-hat"]
    ).json()["listing"]
    age(db, first["id"], minutes=30)

    assert [entry["starCode"] for entry in listed(anon)] == ["BBBB-2", "AAAA-1"]
    assert [entry["starCode"] for entry in listed(anon, server="europe")] == ["AAAA-1"]
    assert [entry["starCode"] for entry in listed(anon, entity="clothing.straw-hat")] == ["BBBB-2"]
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
    first = post(anon, ip="10.3.3.3", starCode="AAAA-1")
    assert post(anon, ip="10.3.3.3", starCode="BBBB-2").status_code == 200
    assert post(anon, ip="10.3.3.3", starCode="CCCC-3").status_code == 429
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
    assert "ABCD-1234" in caplog.text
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
