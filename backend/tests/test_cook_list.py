import copy

import pytest
from sqlalchemy import select

from app.models import User
from app.services import cook_list
from tests.test_overlay import bearer, signed_in_overlay

COOKLIST = "/v1/overlay/cooklist"
PLANET = "/api/auth/planet"
SOUP = {"servings": 2, "name": "Spring Noodle Soup"}


def pick(servings=1, name=""):
    return {"servings": servings, "name": name}


@pytest.fixture()
def overlay(anon, login):
    token, member = signed_in_overlay(anon, login)

    def save(**body):
        return anon.post(COOKLIST, json=body, headers=bearer(token))

    def read():
        response = anon.get(COOKLIST, headers=bearer(token))
        assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
        return response.json()["picks"]

    save.read, save.member = read, member
    return save


def planet_of(db, name="member"):
    db.expire_all()
    return copy.deepcopy(db.scalar(select(User).where(User.username == name)).planet)


def test_a_list_starts_empty_and_changes_one_recipe_at_a_time(overlay):
    assert overlay.read() == {}
    saved = overlay(set={"120001": SOUP, "fruity-popcorn": pick()})
    assert saved.status_code == 200 and saved.headers["cache-control"] == "no-store"
    assert saved.json()["picks"] == {"120001": SOUP, "fruity-popcorn": pick()}
    changed = overlay(set={"120002": pick(3)}, remove=["fruity-popcorn", "999"])
    assert changed.json()["picks"] == {"120001": SOUP, "120002": pick(3)}
    assert overlay(set={"120001": pick(5)}).json()["picks"]["120001"] == pick(5)
    assert overlay.read() == {"120001": pick(5), "120002": pick(3)}


def test_a_website_save_keeps_the_list_and_never_sees_it(overlay, db):
    overlay(set={"120001": SOUP})
    bodies = (
        {"name": "Clover"},
        {"name": "Clover", "found": {}, "character": {"pieces": {}}},
        {"player": {"name": "Clover", "uid": "123456"}},
        {"name": "Clover", "cookList": {}},
    )
    for body in bodies:
        saved = overlay.member.post(PLANET, json=body)
        assert saved.status_code == 200 and "cookList" not in saved.json()
        assert overlay.read() == {"120001": SOUP}, body
    overlay.member.post(f"{PLANET}/found", json={"add": {"critter.koi": "critter"}})
    star = {"set": {"critter.koi": {"level": 1, "radiant": False}}}
    overlay.member.post(f"{PLANET}/stars", json=star)
    assert planet_of(db)["cookList"] == {"120001": SOUP}


def test_an_account_without_a_list_gains_no_key(overlay, db):
    overlay.member.post(PLANET, json={"name": "Clover"})
    assert "cookList" not in planet_of(db)


def test_changing_the_list_leaves_the_rest_of_the_planet_alone(overlay, db):
    overlay.member.post(PLANET, json={"name": "Clover", "found": {"critter.koi": "critter"}})
    before = planet_of(db)
    overlay(set={"120001": SOUP})
    after = planet_of(db)
    assert after.pop("cookList") == {"120001": SOUP}
    assert after == before


def test_names_lose_hidden_characters_and_are_cut_like_the_site(overlay):
    overlay(set={"1": pick(name="So\u0007up\u200b\u2028"), "2": pick(name="x" * 200)})
    assert overlay.read() == {"1": pick(name="Soup"), "2": pick(name="x" * 80)}


@pytest.mark.parametrize(
    "body",
    [
        {"set": {"120001": pick(0)}},
        {"set": {"120001": pick(100)}},
        {"set": {"120001": pick("2")}},
        {"set": {"120001": pick(True)}},
        {"set": {"120001": {**SOUP, "note": "x"}}},
        {"set": {"120001": pick(name="x" * 401)}},
        {"set": {"recipe.120001": SOUP}},
        {"set": {"soup": SOUP}},
        {"set": {"1" * 41: SOUP}},
        {"set": {"": SOUP}},
        {"remove": ["120001\n"]},
        {"picks": {}},
    ],
)
def test_a_bad_change_is_refused_and_changes_nothing(overlay, body):
    overlay(set={"120001": SOUP})
    assert overlay(**body).status_code == 422
    assert overlay.read() == {"120001": SOUP}


def test_the_list_and_one_change_are_limited_in_size(overlay):
    full = {str(n): pick() for n in range(cook_list.MAX_PICKS)}
    assert overlay(set=full).status_code == 200
    assert overlay(set={"5000": pick()}).status_code == 422
    assert overlay(set={"5000": pick()}, remove=["0"]).status_code == 200
    assert len(overlay.read()) == cook_list.MAX_PICKS
    many = [str(n) for n in range(cook_list.MAX_CHANGES + 1)]
    assert overlay(remove=many).status_code == 422
    assert overlay(remove=many[:-1]).status_code == 200


def test_the_list_needs_a_token_and_belongs_to_one_account(overlay, anon, login):
    overlay(set={"120001": SOUP})
    assert anon.get(COOKLIST).status_code == 401
    assert anon.post(COOKLIST, json={"set": {"120001": SOUP}}).status_code == 401
    token, _other = signed_in_overlay(anon, login, "other")
    assert anon.get(COOKLIST, headers=bearer(token)).json() == {"picks": {}}
