import pytest
from sqlalchemy import select

from app.models import MarketListing
from app.services.importer import import_data
from tests.test_blueprint_social import profile
from tests.test_market import BASE, grown, mine, open_market, post, stocked  # noqa: F401

CROPS = [{"id": "wheat", "price": 17}, {"id": "tomato", "price": 12}]
PLAYER = {"name": "Mochi", "uid": "800712398", "server": "asia", "starCode": "", "neighbor": ""}


@pytest.fixture
def neighbors(db):
    names = ["Mochi", "Heyu", "Rebella", "Medowlyn", "Yuzu"]
    rows = [grown(f"neighbor.{name.lower()}", name) for name in names]
    import_data(db, {"format": 1, "entities": rows, "datasets": {}})
    db.commit()


def card(client, listing):
    response = client.get(f"{BASE}/listings/{listing['id']}/card")
    assert response.status_code == 200, response.text
    return response.json()


def set_player(who, **changes):
    saved = who.post("/api/auth/planet", json={"player": {**PLAYER, **changes}})
    assert saved.status_code == 200, saved.text


def share(who, show=None):
    saved = post(who, crops=CROPS)
    assert saved.status_code == 200, saved.text
    if show is not None:
        reply = who.post(f"{BASE}/mine/passport", json={"showUid": show})
        assert reply.status_code == 200, reply.text
    return saved.json()["listing"]


def test_the_uid_stays_off_the_card_until_the_member_opts_in(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    listing = share(member)
    assert listing["showUid"] is False
    assert card(anon, listing)["uid"] is None
    assert "800712398" not in anon.get(f"{BASE}/listings/{listing['id']}/card").text
    on = member.post(f"{BASE}/mine/passport", json={"showUid": True})
    assert on.json()["listing"]["showUid"] is True
    assert card(anon, listing)["uid"] == "800712398"
    assert member.post(f"{BASE}/mine/passport", json={"showUid": False}).status_code == 200
    assert card(anon, listing)["uid"] is None


def test_a_new_save_keeps_the_choice_and_a_removed_uid_is_not_shown(login, anon, db, stocked):  # noqa: F811
    open_market(db)
    member = login("member")
    set_player(member)
    listing = share(member, show=True)
    assert post(member, crops=CROPS).json()["listing"]["showUid"] is True
    set_player(member, uid="")
    assert card(anon, listing)["uid"] is None
    assert db.scalars(select(MarketListing)).one().show_uid is True


def test_opting_in_needs_an_account_a_listing_and_a_uid(login, anon, db, stocked):  # noqa: F811
    open_market(db)
    assert anon.post(f"{BASE}/mine/passport", json={"showUid": True}).status_code == 401
    member = login("member")
    assert member.post(f"{BASE}/mine/passport", json={"showUid": True}).status_code == 404
    share(member)
    refused = member.post(f"{BASE}/mine/passport", json={"showUid": True})
    assert refused.status_code == 422
    assert member.post(f"{BASE}/mine/passport", json={"showUid": False}).status_code == 200
    assert member.post(f"{BASE}/mine/passport", json={"showUid": "yes"}).status_code == 422


def test_an_anonymous_listing_has_no_uid_or_friends(anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    saved = post(anon, crops=CROPS).json()["listing"]
    body = card(anon, saved)
    assert body["uid"] is None and body["friends"] == [] and body["favorite"] is None
    assert "showUid" in saved


def test_friends_come_from_the_profile_then_the_favorite(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    listing = share(member)
    body = card(anon, listing)
    assert [friend["id"] for friend in body["friends"]] == ["neighbor.yuzu"]
    assert body["favorite"]["id"] == "neighbor.yuzu"
    assert body["friends"][0]["name"]["eng"] == "Yuzu" and body["friends"][0]["icon"]

    profile(member, "mochi_fan")
    saved = member.post(
        "/api/editor/blueprints/me",
        json={
            "handle": "mochi_fan",
            "name": "Mochi Fan",
            "neighbors": [
                "neighbor.heyu",
                "neighbor.rebella",
                "neighbor.medowlyn",
            ],
        },
    )
    assert saved.status_code == 200, saved.text
    body = card(anon, listing)
    assert [friend["id"] for friend in body["friends"]] == [
        "neighbor.heyu",
        "neighbor.rebella",
        "neighbor.medowlyn",
    ]
    assert body["favorite"]["id"] == "neighbor.yuzu"


def test_without_neighbors_the_block_is_empty(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    listing = share(member)
    body = card(anon, listing)
    assert body["friends"] == [] and body["favorite"] is None and body["kind"] == "minimal"
    assert mine(member.client)["showUid"] is False
