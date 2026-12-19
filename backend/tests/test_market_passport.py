import pytest
from sqlalchemy import select

from app.models import User
from app.services.editing import SCOPE_MARKET, SCOPE_PROFILE
from app.services.importer import import_data
from tests.test_blueprint_social import profile
from tests.test_market import BASE, LISTING, grown, mine, open_market, post, stocked  # noqa: F401

PROFILE = "/api/editor/players/discord/{id}"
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


def give_photo(db, discord_id="id-member"):
    user = db.scalars(select(User).where(User.discord_id == discord_id)).one()
    user.passport_photo = "passport/0123456789abcdef"
    db.commit()
    return user


def stored_shape(db, discord_id="id-member"):
    db.expire_all()
    return db.scalars(select(User).where(User.discord_id == discord_id)).one().passport_shape


def test_the_passport_shape_is_wide_until_chosen_and_read_back_everywhere(login, make_bot, db):
    member = login("member")
    give_photo(db)
    token = member.get(f"{BASE}/passport").json()["token"]
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET, SCOPE_PROFILE))
    linked = {"ownerRef": "id-member"}
    assert member.get(f"{BASE}/passport").json()["kind"] == "passport"
    assert member.get(f"{BASE}/passport").json()["shape"] == "wide"
    assert bot.get(f"{BASE}/passport/linked", params=linked).json() == {
        "token": token,
        "shape": "wide",
        "theme": "classic",
    }
    assert bot.get(PROFILE.format(id="id-member")).json()["shape"] == "wide"
    assert stored_shape(db) == "wide"
    chosen = member.post(f"{BASE}/passport", json={"shape": "tall"})
    assert chosen.status_code == 200, chosen.text
    assert chosen.json()["shape"] == "tall"
    assert stored_shape(db) == "tall"
    assert member.get(f"{BASE}/passport").json()["shape"] == "tall"
    assert bot.get(f"{BASE}/passport/linked", params=linked).json()["shape"] == "tall"
    assert bot.get(PROFILE.format(id="id-member")).json()["shape"] == "tall"


def stored_theme(db, discord_id="id-member"):
    db.expire_all()
    return db.scalars(select(User).where(User.discord_id == discord_id)).one().passport_theme


def test_the_passport_theme_is_classic_until_chosen_and_read_back_everywhere(
    login,
    anon,
    make_bot,
    db,
    stocked,  # noqa: F811
    neighbors,
):
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    state = member.get(f"{BASE}/passport").json()
    token = state["token"]
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET, SCOPE_PROFILE))
    linked = {"ownerRef": "id-member"}
    assert state["theme"] == "classic" and stored_theme(db) == "classic"
    assert passport_card(anon, token).json()["theme"] == "classic"
    chosen = member.post(f"{BASE}/passport", json={"theme": "sunset"})
    assert chosen.status_code == 200, chosen.text
    assert chosen.json()["theme"] == "sunset" and chosen.json()["shape"] == "wide"
    assert stored_theme(db) == "sunset"
    assert member.get(f"{BASE}/passport").json()["theme"] == "sunset"
    assert bot.get(f"{BASE}/passport/linked", params=linked).json()["theme"] == "sunset"
    assert bot.get(PROFILE.format(id="id-member")).json()["theme"] == "sunset"
    assert passport_card(anon, token).json()["theme"] == "sunset"
    both = member.post(f"{BASE}/passport", json={"theme": "paper", "shape": "tall"}).json()
    assert both["theme"] == "paper" and both["shape"] == "tall"
    kept = member.post(f"{BASE}/passport", json={"shape": "wide"}).json()
    assert kept["theme"] == "paper"
    listing = post(member, crops=CROPS).json()["listing"]
    assert card(anon, listing)["theme"] == "paper"


def test_an_unknown_theme_is_refused_and_the_bot_can_set_one(login, make_bot, db):
    member = login("member")
    set_player(member)
    refused = ({"theme": "neon"}, {"theme": ""}, {"theme": None}, {"showUid": None, "theme": None})
    for body in refused:
        assert member.post(f"{BASE}/passport", json=body).status_code == 422, body
    assert stored_theme(db) == "classic"
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET, SCOPE_PROFILE))
    url = PROFILE.format(id="id-member")
    saved = bot.post(url, json={"username": "m", "player": PLAYER, "theme": "night"})
    assert saved.status_code == 200, saved.text
    assert saved.json()["theme"] == "night" and stored_theme(db) == "night"
    kept = bot.post(url, json={"username": "m", "player": PLAYER})
    assert kept.json()["theme"] == "night"
    wrong = bot.post(url, json={"username": "m", "player": PLAYER, "theme": "neon"})
    assert wrong.status_code == 422
    assert stored_theme(db) == "night"


def test_a_minimal_passport_reports_wide_and_keeps_the_choice(login, make_bot, db):
    member = login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET, SCOPE_PROFILE))
    linked = {"ownerRef": "id-member"}
    state = member.post(f"{BASE}/passport", json={"shape": "tall"}).json()
    assert state["kind"] == "minimal" and state["shape"] == "wide"
    assert stored_shape(db) == "tall"
    assert member.get(f"{BASE}/passport").json()["shape"] == "wide"
    assert bot.get(f"{BASE}/passport/linked", params=linked).json()["shape"] == "wide"
    assert bot.get(PROFILE.format(id="id-member")).json()["shape"] == "wide"
    saved = bot.post(PROFILE.format(id="id-member"), json={"username": "m", "player": PLAYER})
    assert saved.json()["shape"] == "wide"
    give_photo(db)
    assert member.get(f"{BASE}/passport").json()["shape"] == "tall"
    assert bot.get(f"{BASE}/passport/linked", params=linked).json()["shape"] == "tall"
    assert bot.get(PROFILE.format(id="id-member")).json()["shape"] == "tall"


def test_leaving_the_shape_out_keeps_it_and_the_uid_toggle_works_alone(login, db):
    member = login("member")
    set_player(member)
    give_photo(db)
    assert member.post(f"{BASE}/passport", json={"shape": "tall"}).status_code == 200
    assert stored_shape(db) == "tall"
    shown = show_uid(member, True)
    assert shown["showUid"] is True and shown["shape"] == "tall"
    kept = member.post(f"{BASE}/passport", json={"shape": "wide"}).json()
    assert kept["showUid"] is True and kept["shape"] == "wide"
    both = member.post(f"{BASE}/passport", json={"showUid": False, "shape": "tall"}).json()
    assert both["showUid"] is False and both["shape"] == "tall"
    assert stored_shape(db) == "tall"


def test_an_unknown_shape_or_an_empty_request_is_refused(login, anon, db):
    member = login("member")
    set_player(member)
    give_photo(db)
    assert member.post(f"{BASE}/passport", json={"shape": "tall"}).status_code == 200
    show_uid(member, True)
    refused = (
        {"shape": "square"},
        {"shape": ""},
        {"shape": None},
        {},
        {"showUid": None},
        {"showUid": None, "shape": None},
        {"showUid": False, "shape": "square"},
        {"showUid": False, "extra": 1},
    )
    for body in refused:
        assert member.post(f"{BASE}/passport", json=body).status_code == 422, body
    assert member.post(f"{BASE}/passport").status_code == 422
    assert member.post(f"{BASE}/passport", json=[]).status_code == 422
    after = member.get(f"{BASE}/passport").json()
    assert after["showUid"] is True and after["shape"] == "tall"
    assert stored_shape(db) == "tall"
    assert anon.post(f"{BASE}/passport", json={"shape": "wide"}).status_code == 401


def test_the_bot_profile_saves_the_shape_only_when_sent(login, make_bot, db):
    member = login("member")
    give_photo(db)
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    url = PROFILE.format(id="id-member")
    body = {"username": "member", "player": PLAYER}
    assert bot.post(url, json={**body, "shape": "tall"}).json()["shape"] == "tall"
    assert bot.post(url, json=body).json()["shape"] == "tall"
    assert member.get(f"{BASE}/passport").json()["shape"] == "tall"
    assert bot.post(url, json={**body, "shape": "wide"}).json()["shape"] == "wide"
    changed = {**PLAYER, "name": "Someone Else"}
    refused = bot.post(url, json={"username": "member", "player": changed, "shape": "round"})
    assert refused.status_code == 422
    assert bot.get(url).json()["player"]["name"] == "Mochi"
    assert stored_shape(db) == "wide"
    assert bot.get(url).json()["shape"] == "wide"


def test_the_shape_needs_the_right_key_scopes(make_bot, login):
    login("member")
    market_only = make_bot(name="shop", scopes=(SCOPE_MARKET,))
    profile_only = make_bot(name="prof", scopes=(SCOPE_PROFILE,))
    url = PROFILE.format(id="id-member")
    assert market_only.post(url, json={"shape": "tall"}).status_code == 403
    assert (
        profile_only.get(f"{BASE}/passport/linked", params={"ownerRef": "id-member"}).status_code
        == 403
    )
