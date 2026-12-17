import pytest
from sqlalchemy import select, update

from app.models import CommunityPost, FriendCard, MarketListing, User
from app.services import friends
from app.services.editing import SCOPE_PROFILE, Invalid
from tests.test_friends import post_card
from tests.test_market import post as post_listing
from tests.test_market import stocked  # noqa: F401
from tests.test_posts import TEAM
from tests.test_posts import save as save_post
from tests.test_trades import add as add_trade

PAIRS = [
    ("america", "USA-AB12CD34"),
    ("europe", "EUR-AB12CD34"),
    ("asia", "ASIA-AB12CD34"),
    ("tw", "THM-AB12CD34"),
]
WRONG = [
    "",
    "abc",
    "600123456",
    "ASIAAB12CD34",
    "ASIA AB12CD34",
    "ABCD-AB12CD34",
    "USA-AB12C",
    "USA-AB12CD34EFG",
    "USA--AB12CD34",
    "USA-AB_12CD34",
    "XUSA-AB12CD34",
]


@pytest.mark.parametrize(("server", "code"), PAIRS)
def test_each_region_prefix_is_accepted_for_its_server(server, code):
    assert friends.clean_star_code(code, server) == code
    assert friends.clean_star_code(code) == code
    assert friends.star_code_server(code) == server
    assert friends.STAR_CODE_PREFIXES[server] == code.split("-")[0]


def test_the_owners_real_example_is_accepted():
    assert friends.clean_star_code("USA-1234567908", "america") == "USA-1234567908"
    assert friends.clean_star_code("usa-1234567908") == "USA-1234567908"
    assert friends.star_code_server("USA-1234567908") == "america"
    with pytest.raises(Invalid):
        friends.clean_star_code("123456790")


def test_lowercase_and_spaces_are_tidied():
    assert friends.clean_star_code("  asia-ab12cd34 ", "asia") == "ASIA-AB12CD34"


def test_the_tail_runs_from_six_to_twelve_characters():
    assert friends.clean_star_code("EUR-ABCDEF") == "EUR-ABCDEF"
    assert friends.clean_star_code("EUR-ABCDEF1234") == "EUR-ABCDEF1234"
    for tail in ("ABCDE", "ABCDEF12345"):
        with pytest.raises(Invalid):
            friends.clean_star_code(f"EUR-{tail}")


@pytest.mark.parametrize("code", WRONG)
def test_wrong_shapes_are_refused(code):
    with pytest.raises(Invalid):
        friends.clean_star_code(code)


def test_a_prefix_of_another_server_is_refused():
    with pytest.raises(Invalid, match="starts with ASIA-"):
        friends.clean_star_code("USA-AB12CD34", "asia")
    assert friends.star_code_server("ZZZ-AB12CD34") is None


def test_an_unchanged_stored_code_skips_the_check():
    assert friends.clean_star_code(" old-planet ", "asia", "OLD-PLANET") == "OLD-PLANET"
    with pytest.raises(Invalid):
        friends.clean_star_code("OLD-PLANET2", "asia", "OLD-PLANET")


@pytest.mark.parametrize(("server", "code"), PAIRS)
def test_a_friend_card_takes_each_prefix(login, server, code):
    saved = post_card(login("member"), starCode=code.lower(), server=server)
    assert saved.status_code == 200, saved.text
    assert saved.json()["card"]["starCode"] == code


@pytest.mark.parametrize("code", WRONG[:-1])
def test_a_friend_card_refuses_bad_codes(login, code):
    refused = post_card(login("member"), starCode=code)
    assert refused.status_code == 422, refused.text


def test_a_friend_card_refuses_a_prefix_of_another_server(login):
    refused = post_card(login("member"), starCode="ASIA-AB12CD34", server="europe")
    assert refused.status_code == 422 and "EUR-" in refused.json()["detail"]


def test_a_legacy_card_code_does_not_block_an_unrelated_save(login, db):
    member = login("member")
    assert post_card(member).status_code == 200
    db.execute(update(FriendCard).values(star_code="OLD-PLANET"))
    db.commit()
    saved = post_card(member, starCode="old-planet", note="New note")
    assert saved.status_code == 200, saved.text
    assert saved.json()["card"]["starCode"] == "OLD-PLANET"
    assert post_card(member, starCode="OLD-PLANET2").status_code == 422


@pytest.mark.usefixtures("stocked")
def test_a_market_listing_checks_the_prefix_against_its_server(anon):
    assert post_listing(anon, ip="10.5.0.1", starCode="eur-ab12cd34").status_code == 200
    mismatch = post_listing(anon, ip="10.5.0.2", starCode="USA-AB12CD34", server="europe")
    assert mismatch.status_code == 422 and "EUR-" in mismatch.json()["detail"]
    assert post_listing(anon, ip="10.5.0.3", starCode="600123456").status_code == 422
    assert post_listing(anon, ip="10.5.0.4", starCode="EUR-AB12").status_code == 422


@pytest.mark.usefixtures("stocked")
def test_a_legacy_market_code_does_not_block_a_resave(anon, db):
    first = post_listing(anon, ip="10.5.0.5").json()
    db.execute(update(MarketListing).values(star_code="OLD-PLANET"))
    db.commit()
    again = post_listing(anon, token=first["token"], starCode="old-planet", name="Moon")
    assert again.status_code == 200, again.text
    assert again.json()["listing"]["starCode"] == "OLD-PLANET"
    changed = post_listing(anon, token=first["token"], starCode="OLD-PLANET2")
    assert changed.status_code == 422
    assert db.scalars(select(MarketListing)).one().star_code == "OLD-PLANET"


@pytest.mark.parametrize(("server", "code"), PAIRS)
def test_a_team_post_takes_each_prefix(login, server, code):
    saved = save_post(login("member"), TEAM, server=server, starCode=code.lower())
    assert saved.status_code == 200, saved.text
    assert saved.json()["post"]["starCode"] == code


def test_a_team_post_refuses_a_mismatch_and_keeps_a_legacy_code(login, db):
    member = login("member")
    assert save_post(member, TEAM, starCode="THM-AB12CD34").status_code == 422
    assert save_post(member, TEAM).status_code == 200
    db.execute(update(CommunityPost).values(star_code="OLD-PLANET"))
    db.commit()
    kept = save_post(member, TEAM, starCode="OLD-PLANET", title="Another title")
    assert kept.status_code == 200, kept.text
    assert db.scalars(select(CommunityPost)).one().star_code == "OLD-PLANET"


@pytest.mark.parametrize(("server", "code"), PAIRS)
def test_a_trade_listing_takes_each_prefix(login, seeded, server, code):
    saved = add_trade(login("member"), server=server, starCode=code.lower())
    assert saved.status_code == 200, saved.text
    assert saved.json()["listing"]["starCode"] == code


def test_a_trade_listing_refuses_a_mismatch_or_digits(login, seeded):
    member = login("member")
    assert add_trade(member, server="tw", starCode="EUR-AB12CD34").status_code == 422
    assert add_trade(member, starCode="600123456").status_code == 422
    assert not list(member.get("/api/editor/trades/mine").json()["listings"])


def planet(client, **player):
    return client.post("/api/auth/planet", json={"player": player})


def test_a_profile_takes_a_prefix_with_or_without_a_server(login):
    member = login("member")
    ok = planet(member, server="tw", starCode="thm-ab12cd34")
    assert ok.status_code == 200, ok.text
    assert ok.json()["player"]["starCode"] == "THM-AB12CD34"
    assert planet(member, starCode="USA-AB12CD34").status_code == 200
    assert planet(member, server="asia", starCode="USA-ZZ99YY88").status_code == 422
    assert planet(member, starCode="600123456").status_code == 422
    assert planet(member, starCode="").status_code == 200


def test_a_legacy_profile_code_does_not_block_an_unrelated_save(login, db):
    member = login("member")
    user = db.scalars(select(User).where(User.username == "member")).one()
    user.planet = {"player": {"name": "Mochi", "starCode": "OLD-PLANET", "server": "asia"}}
    db.commit()
    kept = planet(member, name="Moon", server="asia", starCode="old-planet")
    assert kept.status_code == 200, kept.text
    assert kept.json()["player"]["starCode"] == "OLD-PLANET"
    assert planet(member, name="Moon", server="asia", starCode="OLD-PLANET2").status_code == 422


def test_the_bot_profile_route_checks_the_prefix(make_bot):
    bot = make_bot(name="mobai", scopes=(SCOPE_PROFILE,))
    url = "/api/editor/players/discord/888000111"
    bad = bot.post(url, json={"player": {"server": "europe", "starCode": "ASIA-AB12CD34"}})
    assert bad.status_code == 422 and "EUR-" in bad.json()["detail"]
    digits = bot.post(url, json={"player": {"starCode": "600123456"}})
    assert digits.status_code == 422 and digits.json()["detail"] == friends.STAR_CODE_HELP
    good = bot.post(url, json={"player": {"server": "asia", "starCode": "asia-ab12cd34"}})
    assert good.status_code == 200, good.text
    assert good.json()["player"]["starCode"] == "ASIA-AB12CD34"
    legacy = bot.post(url, json={"player": {"starCode": "OLD-PLANET"}})
    assert legacy.status_code == 422
