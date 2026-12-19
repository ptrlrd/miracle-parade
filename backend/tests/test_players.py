import pytest
from sqlalchemy import select

from app.models import BlueprintCreator, Entity, User
from app.services import friends
from app.services.editing import SCOPE_COLLECTIONS, SCOPE_MARKET, SCOPE_PROFILE
from app.services.importer import import_data
from tests.test_market import grown

URL = "/api/editor/players/discord/{id}"
NO_FRIENDS = {"hasCreatorProfile": False, "friends": [], "shape": "wide", "theme": "classic"}
PLAYER = {
    "name": "Mochi",
    "uid": "600123456",
    "server": "asia",
    "starCode": "ASIA-ABCD1234",
    "neighbor": "",
}


def test_the_scope_string_is_the_one_the_bot_expects():
    assert SCOPE_PROFILE == "profile:write"


def test_only_keys_with_the_profile_scope_reach_player_details(anon, login, make_bot):
    url = URL.format(id="id-member")
    body = {"username": "member", "player": PLAYER}
    assert anon.get(url).status_code == 401
    assert anon.post(url, json=body).status_code in (401, 403)
    for session in (login("member"), login("admin")):
        assert session.get(url).status_code == 403
        assert session.post(url, json=body).status_code == 403
    other = make_bot(name="other", role="admin", scopes=(SCOPE_COLLECTIONS, SCOPE_MARKET))
    assert other.get(url).status_code == 403
    assert other.post(url, json=body).status_code == 403
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    assert bot.get(url).status_code == 200
    assert bot.get(URL.format(id="x")).status_code == 422


def test_a_bot_reads_what_a_person_saved_on_the_site(login, make_bot):
    member = login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    assert bot.get(URL.format(id="id-member")).json() == {
        "exists": True,
        "player": None,
        "planetName": "",
        **NO_FRIENDS,
    }
    assert bot.get(URL.format(id="nobody-here")).json() == {
        "exists": False,
        "player": None,
        "planetName": "",
        **NO_FRIENDS,
    }
    member.post("/api/auth/planet", json={"player": PLAYER})
    assert bot.get(URL.format(id="id-member")).json() == {
        "exists": True,
        "player": PLAYER,
        "planetName": "",
        **NO_FRIENDS,
    }


def test_saving_for_an_unknown_discord_user_makes_their_account(make_bot, db):
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    sent = {"name": " Mochi ", "uid": "600123456", "server": "asia", "starCode": "asia-abcd1234"}
    saved = bot.post(URL.format(id="555000111"), json={"username": "mochi_fan", "player": sent})
    assert saved.status_code == 200, saved.text
    assert saved.json() == {"exists": True, "player": PLAYER, "planetName": "", **NO_FRIENDS}
    user = db.scalars(select(User).where(User.discord_id == "555000111")).one()
    assert (user.username, user.role, user.is_bot) == ("mochi_fan", "member", False)
    assert user.planet == {"player": PLAYER}
    assert bot.get(URL.format(id="555000111")).json()["player"] == PLAYER
    again = bot.post(
        URL.format(id="555000111"), json={"username": "renamed", "player": {"uid": "123456"}}
    )
    assert again.json()["player"] == {
        "name": "",
        "uid": "123456",
        "server": "",
        "starCode": "",
        "neighbor": "",
    }
    db.expire_all()
    assert (
        db.scalars(select(User).where(User.discord_id == "555000111")).one().username == "mochi_fan"
    )


def test_saving_from_discord_keeps_the_rest_of_the_planet_and_the_username(login, make_bot, db):
    member = login("member")
    planet = {
        "name": "Clover Hollow",
        "galaxy": "planetoid.hexia",
        "found": {"neighbor.mochi": "neighbor"},
        "character": {"pieces": {"hair": 60205}},
    }
    member.post("/api/auth/planet", json=planet)
    before = db.scalars(select(User).where(User.discord_id == "id-member")).one().username
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    saved = bot.post(
        URL.format(id="id-member"), json={"username": "someone else", "player": PLAYER}
    )
    assert saved.json() == {
        "exists": True,
        "player": PLAYER,
        "planetName": "Clover Hollow",
        **NO_FRIENDS,
    }
    seen = member.get("/api/auth/planet").json()
    assert seen["player"] == PLAYER
    assert {key: seen[key] for key in planet} == planet
    db.expire_all()
    assert db.scalars(select(User).where(User.discord_id == "id-member")).one().username == before


def test_an_all_blank_player_from_discord_clears_the_details(login, make_bot, db):
    member = login("member")
    member.post("/api/auth/planet", json={"name": "Clover Hollow", "player": PLAYER})
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    blank = {"name": " ", "uid": "", "server": "", "starCode": ""}
    cleared = bot.post(URL.format(id="id-member"), json={"username": "member", "player": blank})
    assert cleared.json() == {
        "exists": True,
        "player": None,
        "planetName": "Clover Hollow",
        **NO_FRIENDS,
    }
    db.expire_all()
    stored = db.scalars(select(User).where(User.discord_id == "id-member")).one().planet
    assert "player" not in stored and stored["name"] == "Clover Hollow"
    assert "player" not in member.get("/api/auth/planet").json()


def test_bad_player_details_from_discord_are_refused_readably(make_bot, db):
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    url = URL.format(id="777000111")
    for bad, said in (
        ({"uid": "12345"}, "A UID is 6 to 12 digits."),
        ({"uid": "12a456"}, "A UID is 6 to 12 digits."),
        ({"server": "moon"}, "Unknown server."),
        ({"starCode": "a!"}, friends.STAR_CODE_HELP),
        ({"name": "x" * 25}, "The player name can be up to 24 characters."),
    ):
        refused = bot.post(url, json={"username": "mochi", "player": bad})
        assert refused.status_code == 422, bad
        assert refused.json()["detail"] == said, bad
    wrong_shape = bot.post(url, json={"username": "mochi", "player": "Mochi"})
    assert wrong_shape.status_code == 422 and isinstance(wrong_shape.json()["detail"], str)
    assert db.scalars(select(User).where(User.discord_id == "777000111")).first() is None


def test_player_details_are_not_on_the_public_api(anon, make_bot):
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    assert anon.get("/v1/players/discord/id-member").status_code == 404
    assert bot.get("/v1/players/discord/id-member").status_code == 404


def a_neighbor(db):
    key = db.scalars(
        select(Entity.key).where(Entity.kind == "neighbor", Entity.visibility == "public").limit(1)
    ).one()
    return key


def test_a_favorite_neighbor_round_trips_between_the_site_and_the_bot(login, make_bot, db, seeded):
    neighbor = a_neighbor(db)
    member = login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    saved = member.post(
        "/api/auth/planet", json={"player": {**PLAYER, "neighbor": f" {neighbor} "}}
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["player"] == {**PLAYER, "neighbor": neighbor}
    assert bot.get(URL.format(id="id-member")).json()["player"]["neighbor"] == neighbor

    only = bot.post(
        URL.format(id="888000111"), json={"username": "kiki", "player": {"neighbor": neighbor}}
    )
    assert only.status_code == 200, only.text
    assert only.json()["player"] == {
        "name": "",
        "uid": "",
        "server": "",
        "starCode": "",
        "neighbor": neighbor,
    }
    without = bot.post(URL.format(id="id-member"), json={"username": "member", "player": PLAYER})
    assert without.json()["player"]["neighbor"] == ""
    assert member.get("/api/auth/planet").json()["player"]["neighbor"] == ""


def test_a_stored_player_without_a_neighbor_reads_back_empty(login, make_bot, db):
    member = login("member")
    user = db.scalars(select(User).where(User.discord_id == "id-member")).one()
    older = {key: value for key, value in PLAYER.items() if key != "neighbor"}
    user.planet = {"player": older}
    db.commit()
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    assert bot.get(URL.format(id="id-member")).json()["player"] == PLAYER
    assert member.get("/api/auth/planet").json()["player"] == PLAYER
    kept = member.post("/api/auth/planet", json={"name": "Clover Hollow"})
    assert kept.json()["player"] == PLAYER


def test_a_favorite_neighbor_must_be_a_public_neighbor(login, make_bot, db, seeded):
    neighbor = a_neighbor(db)
    other = db.scalars(
        select(Entity.key).where(Entity.kind != "neighbor", Entity.visibility == "public").limit(1)
    ).one()
    member = login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    for bad in (other, "neighbor.nobody-at-all", "x" * 200):
        on_site = member.post("/api/auth/planet", json={"player": {"neighbor": bad}})
        assert on_site.status_code == 422, bad
        from_bot = bot.post(
            URL.format(id="999000111"), json={"username": "kiki", "player": {"neighbor": bad}}
        )
        assert from_bot.status_code == 422, bad
        assert isinstance(from_bot.json()["detail"], str) and from_bot.json()["detail"], bad
    told = bot.post(
        URL.format(id="999000111"), json={"username": "k", "player": {"neighbor": other}}
    )
    assert told.json()["detail"] == "Pick a neighbor from the list."
    assert "player" not in member.get("/api/auth/planet").json()
    assert db.scalars(select(User).where(User.discord_id == "999000111")).first() is None

    entity = db.scalars(select(Entity).where(Entity.key == neighbor)).one()
    entity.visibility = "held"
    db.commit()
    assert (
        member.post("/api/auth/planet", json={"player": {"neighbor": neighbor}}).status_code == 422
    )
    hidden = bot.post(
        URL.format(id="999000111"), json={"username": "kiki", "player": {"neighbor": neighbor}}
    )
    assert hidden.status_code == 422 and hidden.json()["detail"] == "Pick a neighbor from the list."


def test_the_bot_reads_and_writes_the_planet_name(login, make_bot, db):
    member = login("member")
    planet = {
        "name": "Clover Hollow",
        "galaxy": "planetoid.hexia",
        "found": {"neighbor.mochi": "neighbor"},
        "player": PLAYER,
    }
    member.post("/api/auth/planet", json=planet)
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    url = URL.format(id="id-member")
    assert bot.get(url).json()["planetName"] == "Clover Hollow"

    untouched = bot.post(url, json={"username": "member", "player": PLAYER})
    assert untouched.json()["planetName"] == "Clover Hollow"

    renamed = bot.post(
        url, json={"username": "member", "player": PLAYER, "planetName": "  Mossball "}
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json() == {
        "exists": True,
        "player": PLAYER,
        "planetName": "Mossball",
        **NO_FRIENDS,
    }
    seen = member.get("/api/auth/planet").json()
    assert seen == {**seen, **planet, "name": "Mossball"}

    no_details = bot.post(url, json={"username": "member", "player": {}})
    assert no_details.json() == {
        "exists": True,
        "player": None,
        "planetName": "Mossball",
        **NO_FRIENDS,
    }

    cleared = bot.post(url, json={"username": "member", "player": PLAYER, "planetName": ""})
    assert cleared.json() == {"exists": True, "player": PLAYER, "planetName": "", **NO_FRIENDS}
    after = member.get("/api/auth/planet").json()
    assert (after["name"], after["galaxy"], after["found"]) == (
        "",
        planet["galaxy"],
        planet["found"],
    )

    long = bot.post(url, json={"username": "member", "player": PLAYER, "planetName": "x" * 41})
    assert long.status_code == 422 and isinstance(long.json()["detail"], str)
    wrong = bot.post(url, json={"username": "member", "player": PLAYER, "planetName": 7})
    assert wrong.status_code == 422


def test_a_new_account_from_discord_can_start_with_a_planet_name(make_bot, db):
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    saved = bot.post(
        URL.format(id="444000111"),
        json={"username": "kiki", "player": {}, "planetName": "Mossball"},
    )
    assert saved.json() == {"exists": True, "player": None, "planetName": "Mossball", **NO_FRIENDS}
    user = db.scalars(select(User).where(User.discord_id == "444000111")).one()
    assert user.planet == {"name": "Mossball"}


@pytest.fixture
def four_neighbors(db):
    rows = [
        grown(f"neighbor.{name.lower()}", name) for name in ("Mochi", "Heyu", "Rebella", "Yuzu")
    ]
    import_data(db, {"format": 1, "entities": rows, "datasets": {}})
    db.commit()


def three_neighbors(db):
    return list(
        db.scalars(
            select(Entity.key)
            .where(Entity.kind == "neighbor", Entity.visibility == "public")
            .order_by(Entity.key)
            .limit(4)
        )
    )


def make_creator(member):
    made = member.post("/api/editor/blueprints/me", json={"handle": "mochi_fan", "name": "Mochi"})
    assert made.status_code == 200, made.text


def send_friends(bot, friends, **extra):
    body = {"username": "member", "player": PLAYER, **extra}
    if friends is not None:
        body["friends"] = friends
    return bot.post(URL.format(id="id-member"), json=body)


def test_best_friends_are_set_cleared_and_left_alone_when_omitted(
    login, make_bot, db, four_neighbors
):
    first, second, third, _ = three_neighbors(db)
    member = login("member")
    make_creator(member)
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    got = bot.get(URL.format(id="id-member")).json()
    assert got["hasCreatorProfile"] is True and got["friends"] == []

    saved = send_friends(bot, [second, first, second, third])
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert [each["key"] for each in body["friends"]] == [second, first, third]
    assert all(each["name"] for each in body["friends"])
    assert "friendsRefused" not in body
    assert member.get("/api/editor/blueprints/me").json()["profile"]["neighbors"] == [
        second,
        first,
        third,
    ]
    assert bot.get(URL.format(id="id-member")).json()["friends"] == body["friends"]

    kept = send_friends(bot, None)
    assert [each["key"] for each in kept.json()["friends"]] == [second, first, third]

    cleared = send_friends(bot, [])
    assert cleared.status_code == 200 and cleared.json()["friends"] == []
    assert member.get("/api/editor/blueprints/me").json()["profile"]["neighbors"] == []


def test_best_friends_must_be_up_to_three_public_neighbors(
    login, make_bot, db, four_neighbors, seeded
):
    first, second, third, fourth = three_neighbors(db)
    other = db.scalars(
        select(Entity.key).where(Entity.kind != "neighbor", Entity.visibility == "public").limit(1)
    ).one()
    member = login("member")
    make_creator(member)
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    assert send_friends(bot, [first]).status_code == 200
    for bad in ([first, second, third, fourth], [other], ["neighbor.nobody-at-all"]):
        refused = send_friends(bot, bad, planetName="Changed")
        assert refused.status_code == 422, bad
        assert isinstance(refused.json()["detail"], str)
    assert member.get("/api/editor/blueprints/me").json()["profile"]["neighbors"] == [first]
    assert bot.get(URL.format(id="id-member")).json()["planetName"] == ""


def creator_of(db, discord_id):
    user = db.scalars(select(User).where(User.discord_id == discord_id)).one()
    return db.get(BlueprintCreator, user.id)


def test_best_friends_make_the_minicorner_profile_from_the_in_game_profile(
    login, make_bot, db, four_neighbors
):
    first, second, _, _ = three_neighbors(db)
    member = login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    named = {**PLAYER, "name": "Mochi Fan", "neighbor": first}
    saved = bot.post(
        URL.format(id="id-member"),
        json={"username": "member", "player": named, "planetName": "Clover", "friends": [second]},
    )
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert "friendsRefused" not in body and body["hasCreatorProfile"] is True
    db.expire_all()
    creator = creator_of(db, "id-member")
    assert (creator.handle, creator.name) == ("mochifan", "Mochi Fan")
    assert (creator.planet_name, creator.server, creator.neighbors) == ("Clover", "asia", [second])
    assert (creator.bio, creator.greeting, creator.galaxy, creator.wearing) == ("", "", "", [])
    stored = [creator.handle, creator.name, creator.bio, creator.greeting, creator.planet_name]
    assert not any("member" in text for text in stored)
    assert member.get("/api/editor/blueprints/me").json()["profile"]["handle"] == "mochifan"


def test_a_taken_handle_gets_a_number_and_a_non_latin_name_a_neutral_handle(
    login, make_bot, db, four_neighbors
):
    first = three_neighbors(db)[0]
    login("member")
    login("editor")
    login("admin")
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    momoko = "\u3082\u3082\u3053"
    for discord_id, name in (("id-member", "Mochi"), ("id-editor", "Mochi"), ("id-admin", momoko)):
        saved = bot.post(
            URL.format(id=discord_id),
            json={"username": "x", "player": {"name": name}, "friends": [first]},
        )
        assert saved.status_code == 200 and "friendsRefused" not in saved.json(), saved.text
    db.expire_all()
    assert creator_of(db, "id-member").handle == "mochi"
    assert creator_of(db, "id-editor").handle == "mochi2"
    neutral = creator_of(db, "id-admin")
    assert neutral.handle.startswith("player") and neutral.handle[6:].isdigit()
    assert neutral.name == momoko


def test_best_friends_without_a_profile_or_an_in_game_name_are_refused(
    login, make_bot, db, four_neighbors
):
    first = three_neighbors(db)[0]
    member = login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    saved = bot.post(
        URL.format(id="id-member"),
        json={"username": "member", "player": {}, "planetName": "Clover", "friends": [first]},
    )
    body = saved.json()
    assert saved.status_code == 200 and body["friendsRefused"] == "no-in-game-name"
    assert body["hasCreatorProfile"] is False and body["friends"] == []
    assert body["planetName"] == "Clover"
    assert member.get("/api/editor/blueprints/me").json()["profile"] is None
    blank = bot.post(
        URL.format(id="777000111"), json={"username": "new", "player": {}, "friends": [first]}
    )
    assert blank.json()["friendsRefused"] == "no-in-game-name"
    assert db.scalars(select(BlueprintCreator)).first() is None
    on_site = member.post("/api/editor/blueprints/me/neighbors", json={"neighbors": [first]})
    assert on_site.status_code == 422 and "in-game name" in on_site.json()["detail"]
    assert db.scalars(select(BlueprintCreator)).first() is None
    assert "friendsRefused" not in send_friends(bot, None).json()


def test_the_site_makes_the_profile_from_the_in_game_name_too(login, make_bot, db, four_neighbors):
    first = three_neighbors(db)[0]
    member = login("member")
    member.post("/api/auth/planet", json={"player": {"name": "Yuzu Fan"}})
    made = member.post("/api/editor/blueprints/me/neighbors", json={"neighbors": [first]})
    assert made.status_code == 200, made.text
    assert made.json()["profile"]["handle"] == "yuzufan"
    assert made.json()["profile"]["neighbors"] == [first]


def test_an_existing_profile_is_untouched_apart_from_the_friends(
    login, make_bot, db, four_neighbors
):
    first, second, _, _ = three_neighbors(db)
    member = login("member")
    member.post("/api/auth/planet", json={"player": {"name": "Other Name"}})
    member.post(
        "/api/editor/blueprints/me",
        json={"handle": "kept_handle", "name": "Kept", "bio": "hello", "neighbors": [first]},
    )
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    saved = bot.post(
        URL.format(id="id-member"),
        json={"username": "member", "player": {"name": "Other Name"}, "friends": [second]},
    )
    assert saved.status_code == 200 and "friendsRefused" not in saved.json()
    db.expire_all()
    creator = creator_of(db, "id-member")
    assert (creator.handle, creator.name, creator.bio, creator.neighbors) == (
        "kept_handle",
        "Kept",
        "hello",
        [second],
    )


def test_best_friends_need_the_profile_scope(login, make_bot, db, four_neighbors):
    first = three_neighbors(db)[0]
    member = login("member")
    make_creator(member)
    wrong = make_bot(name="other", role="admin", scopes=(SCOPE_COLLECTIONS, SCOPE_MARKET))
    assert send_friends(wrong, [first]).status_code == 403
    assert (
        member.post(
            URL.format(id="id-member"), json={"username": "member", "friends": [first]}
        ).status_code
        == 403
    )
    assert member.get("/api/editor/blueprints/me").json()["profile"]["neighbors"] == []


def in_game(member, name, planet=""):
    body = {"player": {"name": name}}
    if planet:
        body["name"] = planet
    saved = member.post("/api/auth/planet", json=body)
    assert saved.status_code == 200, saved.text


def test_the_site_refuses_more_than_three_best_friends(login, db, four_neighbors):
    keys = three_neighbors(db)
    assert len(keys) == 4
    member = login("member")
    in_game(member, "Mochi")
    refused = member.post("/api/editor/blueprints/me/neighbors", json={"neighbors": keys})
    assert refused.status_code == 422 and "up to 3" in refused.json()["detail"]
    assert db.scalars(select(BlueprintCreator)).first() is None
    assert (
        member.post("/api/editor/blueprints/me/neighbors", json={"neighbors": keys[:3]}).status_code
        == 200
    )


def clash_once(monkeypatch, handle):
    from app.services import blueprint_social

    real = blueprint_social._free_handle

    def first_clashes(session, name, avoid):
        return handle if not avoid else real(session, name, avoid)

    monkeypatch.setattr(blueprint_social, "_free_handle", first_clashes)


def test_a_handle_taken_between_the_check_and_the_save_gets_the_next_one_on_the_site(
    login, db, four_neighbors, monkeypatch
):
    first = three_neighbors(db)[0]
    owner = login("editor")
    assert (
        owner.post(
            "/api/editor/blueprints/me", json={"handle": "mochi", "name": "Other"}
        ).status_code
        == 200
    )
    member = login("member")
    in_game(member, "Mochi")
    clash_once(monkeypatch, "mochi")
    made = member.post("/api/editor/blueprints/me/neighbors", json={"neighbors": [first]})
    assert made.status_code == 200, made.text
    assert made.json()["profile"]["handle"] == "mochi2"


def test_a_handle_clash_on_the_bot_route_keeps_the_saved_profile(
    login, make_bot, db, four_neighbors, monkeypatch
):
    first = three_neighbors(db)[0]
    owner = login("editor")
    owner.post("/api/editor/blueprints/me", json={"handle": "mochi", "name": "Other"})
    login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    clash_once(monkeypatch, "mochi")
    saved = bot.post(
        URL.format(id="id-member"),
        json={
            "username": "member",
            "player": {"name": "Mochi"},
            "planetName": "Clover",
            "friends": [first],
        },
    )
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert "friendsRefused" not in body and body["planetName"] == "Clover"
    assert body["player"]["name"] == "Mochi"
    db.expire_all()
    creator = creator_of(db, "id-member")
    assert (creator.handle, creator.neighbors) == ("mochi2", [first])


def test_derived_handles_always_pass_the_handle_rules(login, db, four_neighbors):
    from app.services.blueprint_social import HANDLE

    first = three_neighbors(db)[0]
    long_name = "abcdefghijklmnopqrstuvwx"
    separator_name = "abcdefghijklmnop_-xyz"
    seen = []
    for who, name in (
        ("member", long_name),
        ("editor", long_name),
        ("admin", separator_name),
    ):
        member = login(who)
        in_game(member, name)
        made = member.post("/api/editor/blueprints/me/neighbors", json={"neighbors": [first]})
        assert made.status_code == 200, made.text
        seen.append(made.json()["profile"]["handle"])
    assert seen == ["abcdefghijklmnopq", "abcdefghijklmnopq2", "abcdefghijklmnop"]
    for handle in seen:
        assert HANDLE.fullmatch(handle) and handle[-1].isalnum()
    assert (
        login("member")
        .post("/api/editor/blueprints/me", json={"handle": seen[0], "name": "Same"})
        .status_code
        == 200
    )


def test_a_long_planet_name_is_cut_to_the_creator_limit(login, make_bot, db, four_neighbors):
    first = three_neighbors(db)[0]
    member = login("member")
    in_game(member, "Abcdefghij" * 2 + "Klmn", "Planet" * 6)
    made = member.post("/api/editor/blueprints/me/neighbors", json={"neighbors": [first]})
    assert made.status_code == 200, made.text
    profile = made.json()["profile"]
    assert profile["name"] == "Abcdefghij" * 2 + "Klmn"
    assert profile["planetName"] == "Planet" * 3 + "Pl"
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    login("editor")
    saved = bot.post(
        URL.format(id="id-editor"),
        json={
            "username": "x",
            "player": {"name": "Zyxwvutsrq"},
            "planetName": "Moon" * 10,
            "friends": [first],
        },
    )
    assert saved.status_code == 200 and "friendsRefused" not in saved.json(), saved.text
    db.expire_all()
    creator = creator_of(db, "id-editor")
    assert creator.name == "Zyxwvutsrq" and creator.planet_name == "Moon" * 5
