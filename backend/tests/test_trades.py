import logging
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.models import Entity, TradeListing, TradeReport, User
from app.services import friends, market, notify, trades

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
        "expiresOn",
    }
    assert public[1]["expiresOn"] == (today + timedelta(days=7)).isoformat()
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
    assert "http://frontend.test/market?view=trading" in content
    assert sent[0]["allowed_mentions"] == {"parse": []}
    add(member, note="see www.example.com")
    assert len(sent) == 1


def report(who, listing_id, ip=None, **body):
    payload = {"reason": "not_in_game", **body}
    url = f"{BASE}/{listing_id}/report"
    if ip:
        return who.post(url, json=payload, headers={"X-Real-IP": ip})
    return who.post(url, json=payload)


@pytest.fixture()
def sent(monkeypatch):
    messages = []
    monkeypatch.setattr(notify, "send_market", messages.append)
    monkeypatch.setattr(notify, "send", lambda payload: None)
    return messages


def test_anyone_reports_a_listing_and_the_channel_hears(login, anon, db, seeded, sent):
    listing = add(login("member"), note="Evenings only").json()["listing"]
    done = report(anon, listing["id"], ip="10.0.0.2", reason="wrong_code", note="  Code  is off ")
    assert done.status_code == 200, done.text
    assert done.json() == {"reported": listing["id"]}
    stored = db.scalars(select(TradeReport)).one()
    assert (stored.reason, stored.note) == ("wrong_code", "Code is off")
    assert stored.reporter_hash == trades.reporter_hash("ip:10.0.0.2")
    assert "10.0.0.2" not in stored.reporter_hash
    assert len(listed(anon)) == 1
    assert len(sent) == 1
    content = sent[0]["content"]
    for part in (
        "wrong Star Code",
        "Selling",
        "Moon Lamp",
        "EUR-ABCD1234",
        "Code is off",
        "Reports: 1 (still visible)",
        "http://frontend.test/account#market",
    ):
        assert part in content, part
    assert sent[0]["allowed_mentions"] == {"parse": []}
    assert "10.0.0.2" not in content and stored.reporter_hash not in content


@pytest.mark.parametrize(
    "body", [{"reason": "spam"}, {"reason": ""}, {"note": "n" * 601}, {"extra": 1}]
)
def test_bad_trade_reports_are_refused(login, anon, db, seeded, sent, body):
    listing = add(login("member")).json()["listing"]
    assert report(anon, listing["id"], ip="10.0.0.2", **body).status_code == 422
    assert db.scalars(select(TradeReport)).all() == [] and sent == []


def test_a_reporter_reports_once_and_not_their_own_listing(login, anon, db, seeded, sent):
    owner = login("member")
    listing = add(owner).json()["listing"]
    assert report(anon, listing["id"], ip="10.0.0.2").status_code == 200
    assert report(anon, listing["id"], ip="10.0.0.2", reason="other").status_code == 409
    assert report(anon, listing["id"], ip="10.0.0.3").status_code == 200
    other = login("editor")
    assert report(other, listing["id"]).status_code == 200
    assert report(other, listing["id"]).status_code == 409
    assert report(owner, listing["id"]).status_code == 422
    assert len(db.scalars(select(TradeReport)).all()) == 3
    missing = "00000000-0000-0000-0000-000000000000"
    assert report(anon, missing, ip="10.0.0.4").status_code == 404


def test_bots_cannot_report_trades(login, make_bot, seeded, sent):
    listing = add(login("member")).json()["listing"]
    bot = make_bot(role="member")
    assert bot.post(f"{BASE}/{listing['id']}/report", json={"reason": "other"}).status_code == 403


def test_trade_reports_are_rate_limited(login, anon, seeded, sent, monkeypatch):
    member = login("member")
    ids = [add(member, item=item).json()["listing"]["id"] for item in (LAMP, MELON, LAMP)]
    monkeypatch.setattr(market, "REPORTS_PER_MINUTE", 2)
    codes = [report(anon, listing_id, ip="10.9.9.9").status_code for listing_id in ids]
    assert codes == [200, 200, 429]
    assert report(anon, ids[0], ip="10.9.9.8").status_code == 200
    monkeypatch.setattr(market, "REPORTS_PER_MINUTE", 100)
    monkeypatch.setattr(market, "REPORTS_PER_DAY", 1)
    assert report(anon, ids[1], ip="10.9.9.7").status_code == 200
    capped = report(anon, ids[2], ip="10.9.9.7")
    assert capped.status_code == 429 and int(capped.headers["retry-after"]) > 3600


def test_three_reporters_hide_a_trade_until_an_admin_acts(login, anon, db, seeded, sent):
    owner = login("member")
    listing = add(owner).json()["listing"]
    other = add(login("editor"), item=MELON, kind="wanted").json()["listing"]
    for at in (2, 3):
        assert report(anon, listing["id"], ip=f"10.0.0.{at}").status_code == 200
    assert len(listed(anon)) == 2
    assert owner.get(f"{BASE}/mine").json()["listings"][0]["hidden"] is False
    assert report(anon, listing["id"], ip="10.0.0.4").status_code == 200
    assert [entry["id"] for entry in listed(anon)] == [other["id"]]
    assert "Reports: 3 (hidden until an admin reviews it)" in sent[-1]["content"]
    own = owner.get(f"{BASE}/mine").json()["listings"]
    assert [(entry["id"], entry["hidden"]) for entry in own] == [(listing["id"], True)]

    admin = login("admin")
    queue = admin.get(f"{BASE}/reports").json()
    assert queue["hideAt"] == 3
    assert [(entry["listingId"], entry["hidden"]) for entry in queue["listings"]] == [
        (listing["id"], True)
    ]
    entry = queue["listings"][0]
    assert entry["item"]["id"] == LAMP and entry["starCode"] == "EUR-ABCD1234"
    assert [one["reason"] for one in entry["reports"]] == ["not_in_game"] * 3

    assert admin.post(f"{BASE}/{listing['id']}/dismiss-reports").status_code == 200
    assert {one["id"] for one in listed(anon)} == {listing["id"], other["id"]}
    assert admin.get(f"{BASE}/reports").json()["listings"] == []
    assert db.scalars(select(TradeReport)).all() == []


def test_only_admins_read_and_clear_trade_reports(login, anon, seeded, sent):
    listing = add(login("member")).json()["listing"]
    report(anon, listing["id"], ip="10.0.0.2")
    assert anon.get(f"{BASE}/reports").status_code == 401
    assert login("editor").get(f"{BASE}/reports").status_code == 403
    url = f"{BASE}/{listing['id']}/dismiss-reports"
    assert anon.post(url).status_code == 401
    assert login("editor").post(url).status_code == 403
    missing = "00000000-0000-0000-0000-000000000000"
    assert login("admin").post(f"{BASE}/{missing}/dismiss-reports").status_code == 404


def test_removing_or_expiring_a_trade_drops_its_reports(login, anon, db, seeded, sent):
    listing = add(login("member")).json()["listing"]
    report(anon, listing["id"], ip="10.0.0.2")
    assert login("admin").post(f"{BASE}/{listing['id']}/remove").status_code == 200
    assert db.scalars(select(TradeReport)).all() == []


def test_a_trade_report_message_neutralizes_mentions():
    message = notify.trade_report_message(
        {
            "reason": "rude_note",
            "note": "@everyone `x`",
            "kind": "wanted",
            "item": {"id": "crop.moon-melon", "name": {"eng": "Moon @Melon"}},
            "quantity": 3,
            "starCode": "EUR-`ABC",
            "server": "europe",
            "reports": 3,
            "hidden": True,
        },
        "http://frontend.test/",
    )
    content = message["content"]
    assert "@everyone" not in content and "`x`" not in content
    assert "Wanted" in content and "hidden until an admin reviews it" in content
    assert message["allowed_mentions"] == {"parse": []}
