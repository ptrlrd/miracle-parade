import logging
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.models import Entity, TradeListing, User
from app.services import friends, notify, trades

BASE = "/api/editor/trades"
LAMP = "furniture.moon-lamp"
MELON = "crop.moon-melon"
LISTING = {
    "kind": "sell",
    "item": LAMP,
    "quantity": 2,
    "price": 300,
    "server": "europe",
    "starCode": "eur-abcd1234",
    "note": "Evenings only",
}


def add(who, **changes):
    if changes.get("server") in friends.STAR_CODE_PREFIXES and "starCode" not in changes:
        changes["starCode"] = f"{friends.STAR_CODE_PREFIXES[changes['server']]}-ABCD1234"
    return who.post(f"{BASE}/mine", json={**LISTING, **changes})


def listed(client, **params):
    response = client.get(f"{BASE}/list", params=params)
    assert response.status_code == 200, response.text
    return response.json()["listings"]


def test_anonymous_can_read_but_not_post(anon, seeded):
    assert listed(anon) == []
    assert anon.get(f"{BASE}/mine").status_code == 401
    assert anon.post(f"{BASE}/mine", json=LISTING).status_code == 401


def test_a_member_lists_an_item_and_everyone_sees_it(login, anon, db, seeded):
    member = login("member")
    saved = add(member, starCode=" eur-abcd1234 ", note="  Evenings   only ")
    assert saved.status_code == 200, saved.text
    listing = saved.json()["listing"]
    today = datetime.now(UTC).date()
    assert listing["item"]["id"] == LAMP and listing["item"]["slug"] == "moon-lamp"
    assert listing["item"]["name"]["eng"] == "Moon Lamp"
    assert (listing["quantity"], listing["price"], listing["starCode"]) == (2, 300, "EUR-ABCD1234")
    assert listing["note"] == "Evenings only"
    assert listing["expiresOn"] == (today + timedelta(days=7)).isoformat()
    wanted = add(member, kind="wanted", item=MELON, price=None, quantity=10).json()["listing"]
    assert wanted["price"] is None
    mine = member.get(f"{BASE}/mine").json()
    assert {entry["id"] for entry in mine["listings"]} == {listing["id"], wanted["id"]}
    assert mine["perKind"] == trades.PER_KIND
    public = listed(anon)
    assert [entry["id"] for entry in public] == [wanted["id"], listing["id"]]
    assert set(public[0]) == {
        "id",
        "kind",
        "item",
        "quantity",
        "price",
        "server",
        "starCode",
        "note",
        "postedOn",
    }
    user = db.scalars(select(User).where(User.username == "member")).one()
    text = anon.get(f"{BASE}/list").text
    assert str(user.id) not in text and "member" not in text


def test_filters_by_kind_server_and_item_name(login, anon, seeded):
    add(login("member"))
    add(login("editor"), kind="wanted", item=MELON, server="asia")
    assert [entry["item"]["id"] for entry in listed(anon, kind="sell")] == [LAMP]
    assert [entry["item"]["id"] for entry in listed(anon, kind="wanted")] == [MELON]
    assert [entry["item"]["id"] for entry in listed(anon, server="asia")] == [MELON]
    assert [entry["item"]["id"] for entry in listed(anon, q="  moon   lamp ")] == [LAMP]
    assert [entry["item"]["id"] for entry in listed(anon, q="MELON")] == [MELON]
    assert listed(anon, q="100%") == [] and listed(anon, q="_") == []
    assert listed(anon, kind="sell", server="asia") == []
    assert anon.get(f"{BASE}/list", params={"kind": "gift"}).status_code == 422


@pytest.mark.parametrize(
    "changes",
    [
        {"kind": "gift"},
        {"item": "furniture.nebula-throne"},
        {"item": "furniture.nobody"},
        {"item": "neighbor.mochi"},
        {"item": "Bad Key"},
        {"quantity": 0},
        {"quantity": 10000},
        {"quantity": 1.5},
        {"quantity": "2"},
        {"price": 0},
        {"price": 10_000_000},
        {"price": -5},
        {"server": "moon"},
        {"server": ""},
        {"starCode": "abc"},
        {"starCode": ""},
        {"note": "n" * 121},
        {"note": "see www.example.com"},
        {"note": "add @mochi"},
        {"extra": 1},
    ],
)
def test_bad_listings_are_refused(login, anon, seeded, changes):
    response = add(login("member"), **changes)
    assert response.status_code == 422, response.text
    assert listed(anon) == []


def test_each_member_has_a_cap_per_kind(login, anon, seeded, monkeypatch):
    monkeypatch.setattr(trades, "PER_KIND", 2)
    monkeypatch.setattr(trades, "SAVES_PER_MINUTE", 50)
    member = login("member")
    first = add(member).json()["listing"]
    assert add(member, item=MELON).status_code == 200
    full = add(member)
    assert full.status_code == 422 and "Delete one first" in full.json()["detail"]
    assert add(member, kind="wanted").status_code == 200
    assert add(login("editor")).status_code == 200
    assert member.post(f"{BASE}/mine/{first['id']}/delete").status_code == 200
    assert add(member).status_code == 200


def test_expired_listings_drop_off_and_free_the_cap(login, anon, db, seeded, monkeypatch):
    monkeypatch.setattr(trades, "PER_KIND", 1)
    member = login("member")
    add(member)
    db.execute(update(TradeListing).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
    db.commit()
    assert listed(anon) == [] and member.get(f"{BASE}/mine").json()["listings"] == []
    assert add(member).status_code == 200
    assert len(db.scalars(select(TradeListing)).all()) == 1


def test_a_listing_hides_when_its_item_stops_being_public(login, anon, db, seeded):
    add(login("member"))
    lamp = db.scalars(select(Entity).where(Entity.key == LAMP)).one()
    lamp.visibility = "held"
    db.commit()
    assert listed(anon) == []


def test_owner_deletes_only_their_own(login, anon, seeded):
    member = login("member")
    mine = add(member).json()["listing"]
    other = login("editor")
    assert other.post(f"{BASE}/mine/{mine['id']}/delete").status_code == 404
    assert member.client.post(f"{BASE}/mine/{mine['id']}/delete").status_code == 403
    gone = member.post(f"{BASE}/mine/{mine['id']}/delete")
    assert gone.status_code == 200 and gone.json() == {"deleted": mine["id"]}
    assert listed(anon) == []


def test_admins_remove_listings_and_others_cannot(login, anon, make_bot, seeded, caplog):
    listing = add(login("member")).json()["listing"]
    url = f"{BASE}/{listing['id']}/remove"
    assert anon.post(url).status_code == 401
    assert login("editor").post(url).status_code == 403
    assert make_bot(role="admin").post(url).status_code == 403
    with caplog.at_level(logging.WARNING, logger="miracleparade.trades"):
        assert login("admin").post(url).status_code == 200
    assert "removed by admin" in caplog.text and listed(anon) == []
    assert login("admin", "again").post(url).status_code == 404


def test_bots_cannot_post_and_saves_are_limited(login, make_bot, seeded):
    assert make_bot(role="editor").post(f"{BASE}/mine", json=LISTING).status_code == 403
    member = login("member")
    codes = [add(member).status_code for _ in range(trades.SAVES_PER_MINUTE + 1)]
    assert codes == [200] * trades.SAVES_PER_MINUTE + [429]


def test_a_new_listing_is_announced_for_moderation(login, monkeypatch, seeded):
    sent = []
    monkeypatch.setattr(notify, "send", sent.append)
    member = login("member")
    add(member)
    assert len(sent) == 1
    content = sent[0]["content"]
    assert "Trade listing saved (Selling)" in content and "Moon Lamp" in content
    assert "x2, 300 each" in content and "EUR-ABCD1234" in content
    assert "http://frontend.test/tools/trade-board" in content
    assert sent[0]["allowed_mentions"] == {"parse": []}
    add(member, note="see www.example.com")
    assert len(sent) == 1
