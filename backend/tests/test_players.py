from sqlalchemy import select

from app.models import User
from app.services.editing import SCOPE_COLLECTIONS, SCOPE_MARKET, SCOPE_PROFILE

URL = "/api/editor/players/discord/{id}"
PLAYER = {"name": "Mochi", "uid": "600123456", "server": "asia", "starCode": "ABCD-1234"}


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
    assert bot.get(URL.format(id="id-member")).json() == {"exists": True, "player": None}
    assert bot.get(URL.format(id="nobody-here")).json() == {"exists": False, "player": None}
    member.post("/api/auth/planet", json={"player": PLAYER})
    assert bot.get(URL.format(id="id-member")).json() == {"exists": True, "player": PLAYER}


def test_saving_for_an_unknown_discord_user_makes_their_account(make_bot, db):
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    sent = {"name": " Mochi ", "uid": "600123456", "server": "asia", "starCode": "abcd-1234"}
    saved = bot.post(URL.format(id="555000111"), json={"username": "mochi_fan", "player": sent})
    assert saved.status_code == 200, saved.text
    assert saved.json() == {"exists": True, "player": PLAYER}
    user = db.scalars(select(User).where(User.discord_id == "555000111")).one()
    assert (user.username, user.role, user.is_bot) == ("mochi_fan", "member", False)
    assert user.planet == {"player": PLAYER}
    assert bot.get(URL.format(id="555000111")).json() == {"exists": True, "player": PLAYER}
    again = bot.post(
        URL.format(id="555000111"), json={"username": "renamed", "player": {"uid": "123456"}}
    )
    assert again.json()["player"] == {"name": "", "uid": "123456", "server": "", "starCode": ""}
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
    assert saved.json() == {"exists": True, "player": PLAYER}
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
    assert cleared.json() == {"exists": True, "player": None}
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
        ({"starCode": "a!"}, "A Star Code is 4 to 24 letters, digits or dashes."),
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
