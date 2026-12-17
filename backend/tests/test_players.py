from sqlalchemy import select

from app.models import Entity, User
from app.services import friends
from app.services.editing import SCOPE_COLLECTIONS, SCOPE_MARKET, SCOPE_PROFILE

URL = "/api/editor/players/discord/{id}"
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
    }
    assert bot.get(URL.format(id="nobody-here")).json() == {
        "exists": False,
        "player": None,
        "planetName": "",
    }
    member.post("/api/auth/planet", json={"player": PLAYER})
    assert bot.get(URL.format(id="id-member")).json() == {
        "exists": True,
        "player": PLAYER,
        "planetName": "",
    }


def test_saving_for_an_unknown_discord_user_makes_their_account(make_bot, db):
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    sent = {"name": " Mochi ", "uid": "600123456", "server": "asia", "starCode": "asia-abcd1234"}
    saved = bot.post(URL.format(id="555000111"), json={"username": "mochi_fan", "player": sent})
    assert saved.status_code == 200, saved.text
    assert saved.json() == {"exists": True, "player": PLAYER, "planetName": ""}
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
    assert saved.json() == {"exists": True, "player": PLAYER, "planetName": "Clover Hollow"}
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
    assert cleared.json() == {"exists": True, "player": None, "planetName": "Clover Hollow"}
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
    assert renamed.json() == {"exists": True, "player": PLAYER, "planetName": "Mossball"}
    seen = member.get("/api/auth/planet").json()
    assert seen == {**seen, **planet, "name": "Mossball"}

    no_details = bot.post(url, json={"username": "member", "player": {}})
    assert no_details.json() == {"exists": True, "player": None, "planetName": "Mossball"}

    cleared = bot.post(url, json={"username": "member", "player": PLAYER, "planetName": ""})
    assert cleared.json() == {"exists": True, "player": PLAYER, "planetName": ""}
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
    assert saved.json() == {"exists": True, "player": None, "planetName": "Mossball"}
    user = db.scalars(select(User).where(User.discord_id == "444000111")).one()
    assert user.planet == {"name": "Mossball"}
