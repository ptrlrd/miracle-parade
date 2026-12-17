import pytest
from sqlalchemy import select

from app.models import User
from app.services.importer import import_data
from tests.test_blueprint_social import profile
from tests.test_market import BASE, LISTING, grown, mine, open_market, post, stocked  # noqa: F401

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


def show_uid(who, show):
    reply = who.post(f"{BASE}/passport", json={"showUid": show})
    assert reply.status_code == 200, reply.text
    return reply.json()


def share(who, show=None):
    saved = post(who, crops=CROPS)
    assert saved.status_code == 200, saved.text
    if show is not None:
        show_uid(who, show)
    return saved.json()["listing"]


def test_the_uid_stays_off_the_card_until_the_member_opts_in(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    listing = share(member)
    assert member.get(f"{BASE}/passport").json()["showUid"] is False
    assert card(anon, listing)["uid"] is None
    assert "800712398" not in anon.get(f"{BASE}/listings/{listing['id']}/card").text
    assert show_uid(member, True)["showUid"] is True
    assert card(anon, listing)["uid"] == "800712398"
    show_uid(member, False)
    assert card(anon, listing)["uid"] is None


def test_the_choice_belongs_to_the_account(
    login,
    anon,
    db,
    stocked,  # noqa: F811
    neighbors,  # noqa: F811
):
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    show_uid(member, True)
    listing = share(member)
    assert card(anon, listing)["uid"] == "800712398"
    assert post(member, crops=CROPS).status_code == 200
    set_player(member, uid="", neighbor="neighbor.yuzu")
    assert card(anon, listing)["uid"] is None
    assert db.scalars(select(User)).all()[0].passport_show_uid is True


def test_opting_in_needs_an_account_and_a_uid(login, anon, db, stocked):  # noqa: F811
    open_market(db)
    assert anon.post(f"{BASE}/passport", json={"showUid": True}).status_code == 401
    member = login("member")
    refused = member.post(f"{BASE}/passport", json={"showUid": True})
    assert refused.status_code == 422
    assert member.post(f"{BASE}/passport", json={"showUid": False}).status_code == 200
    assert member.post(f"{BASE}/passport", json={"showUid": "yes"}).status_code == 422
    set_player(member)
    assert member.post(f"{BASE}/passport", json={"showUid": True}).status_code == 200


def test_an_anonymous_listing_has_no_uid_or_friends(anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    saved = post(anon, crops=CROPS).json()["listing"]
    body = card(anon, saved)
    assert body["uid"] is None and body["friends"] == [] and body["favorite"] is None


def test_first_best_friend_is_the_portrait_not_the_favorite(login, anon, db, stocked, neighbors):  # noqa: F811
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
    assert body["favorite"]["id"] == "neighbor.heyu"


def test_without_neighbors_the_block_is_empty(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    listing = share(member)
    body = card(anon, listing)
    assert body["friends"] == [] and body["favorite"] is None and body["kind"] == "minimal"


def test_the_passport_name_and_star_code_follow_the_profile(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    listing = share(member)
    assert card(anon, listing)["name"] == LISTING["name"]
    assert card(anon, listing)["starCode"] == "EUR-ABCD1234"
    set_player(member, name="Mochi Moon", starCode="ASIA-MOON2468", neighbor="neighbor.yuzu")
    body = card(anon, listing)
    assert body["name"] == "Mochi Moon" and body["starCode"] == "ASIA-MOON2468"
    set_player(member, name="Mochi Sun", starCode="", neighbor="neighbor.yuzu")
    body = card(anon, listing)
    assert body["name"] == "Mochi Sun" and body["starCode"] == "EUR-ABCD1234"


def passport_card(client, token):
    return client.get(f"{BASE}/passports/{token}/card")


def test_an_account_without_a_listing_has_a_profile_passport(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    state = member.get(f"{BASE}/passport").json()
    token = state["token"]
    assert len(token) >= 16 and token == member.get(f"{BASE}/passport").json()["token"]
    bare = passport_card(anon, token)
    assert bare.status_code == 200
    assert bare.json()["kind"] == "minimal" and bare.json()["crops"] == []
    set_player(member, name="Mochi Moon", starCode="ASIA-MOON2468", neighbor="neighbor.yuzu")
    show_uid(member, True)
    body = passport_card(anon, token).json()
    assert body["kind"] == "passport" and body["name"] == "Mochi Moon"
    assert body["starCode"] == "ASIA-MOON2468" and body["uid"] == "800712398"
    assert body["favorite"]["id"] == "neighbor.yuzu"
    assert body["crops"] == [] and body["shop"] == []
    assert token not in str(db.scalars(select(User)).all()[0].id)


def test_a_live_listing_adds_its_prices_to_the_same_passport(login, anon, db, stocked, neighbors):  # noqa: F811
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    token = member.get(f"{BASE}/passport").json()["token"]
    share(member)
    body = passport_card(anon, token).json()
    assert [crop["id"] for crop in body["crops"]] == ["wheat", "tomato"]
    assert body["id"] == token


def test_unknown_or_malformed_passport_tokens_are_not_found(anon, login):
    assert passport_card(anon, "A" * 22).status_code == 404
    assert passport_card(anon, "short").status_code == 422
    member = login("member")
    token = member.get(f"{BASE}/passport").json()["token"]
    assert passport_card(anon, token[:-1] + ("A" if token[-1] != "A" else "B")).status_code == 404
