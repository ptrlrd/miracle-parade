import copy

from sqlalchemy import select

from app.models import User
from app.services import stars
from app.services.daily import running_days
from tests.test_overlay import me, signed_in_overlay

STARS = "/api/auth/planet/stars"
FOUND = "/api/auth/planet/found"
PLANET = "/api/auth/planet"

OLD_PLANET = {
    "name": "Clover Hollow",
    "galaxy": "planetoid.hexia",
    "found": {
        "critter.goldfish": "critter",
        "critter.sardine": "critter",
        "critter.thorny-oyster": "critter",
        "neighbor.mochi": "neighbor",
    },
    "daily": {"day": running_days()[0], "done": ["water"], "custom": ["Feed the koi"]},
    "character": {"pieces": {"hair": 60204}},
    "player": {"name": "Clover", "uid": "123456", "server": "", "starCode": "", "neighbor": ""},
}


def old_account(login, db, role="member"):
    member = login(role)
    user = db.scalar(select(User).where(User.username == role))
    user.planet = copy.deepcopy(OLD_PLANET)
    db.commit()
    return member


def stored(db, role="member"):
    db.expire_all()
    return db.scalar(select(User).where(User.username == role)).planet


def test_old_accounts_keep_their_marks_and_gain_no_stars(login, db):
    member = old_account(login, db)
    profile = member.get(PLANET).json()
    assert profile["found"] == OLD_PLANET["found"]
    assert "stars" not in profile
    assert stored(db) == OLD_PLANET


def test_stars_are_set_cleared_and_kept_apart_from_found(login, db):
    member = old_account(login, db)
    saved = member.post(
        STARS,
        json={"set": {"critter.goldfish": {"level": 3, "radiant": True}}},
    )
    assert saved.status_code == 200
    assert saved.json() == {"stars": {"critter.goldfish": {"level": 3, "radiant": True}}}
    profile = member.get(PLANET).json()
    assert profile["found"] == OLD_PLANET["found"]
    assert profile["stars"] == {"critter.goldfish": {"level": 3, "radiant": True}}
    assert stored(db)["found"] == OLD_PLANET["found"]

    member.post(STARS, json={"set": {"critter.goldfish": {"level": 0, "radiant": False}}})
    assert "stars" not in member.get(PLANET).json()
    assert stored(db)["stars"] == {}
    assert stored(db)["found"] == OLD_PLANET["found"]


def test_an_old_client_changing_found_cannot_touch_stars(login, db):
    member = old_account(login, db)
    stars = {
        "critter.goldfish": {"level": 2, "radiant": False},
        "critter.sardine": {"level": 3, "radiant": True},
    }
    member.post(STARS, json={"set": stars})
    changed = member.post(
        FOUND, json={"add": {"critter.koi": "critter"}, "remove": ["critter.goldfish"]}
    )
    assert changed.status_code == 200
    assert "critter.goldfish" not in changed.json()["found"]
    assert stored(db)["stars"] == stars
    member.post(FOUND, json={"add": {"critter.goldfish": "critter"}})
    assert member.get(PLANET).json()["stars"] == stars


def test_an_old_client_saving_the_whole_planet_cannot_erase_stars(login, db):
    member = old_account(login, db)
    stars = {"critter.sardine": {"level": 1, "radiant": True}}
    member.post(STARS, json={"set": stars})
    for body in (
        {"name": "Clover Dell"},
        {"name": "Clover Dell", "found": {"critter.sardine": "critter"}},
        {**OLD_PLANET, "found": OLD_PLANET["found"]},
        {"name": "x", "daily": {"day": "", "done": [], "custom": []}, "character": {"pieces": {}}},
    ):
        saved = member.post(PLANET, json=body)
        assert saved.status_code == 200, body
        assert saved.json()["stars"] == stars
        assert stored(db)["stars"] == stars


def test_a_stale_page_sending_stars_in_the_planet_cannot_overwrite_them(login, db):
    member = old_account(login, db)
    stars = {"critter.sardine": {"level": 3, "radiant": False}}
    member.post(STARS, json={"set": stars})
    member.post(PLANET, json={"name": "Clover", "stars": {"critter.sardine": {"level": 1}}})
    assert stored(db)["stars"] == stars


def test_sign_in_merge_keeps_the_higher_level_and_radiant_from_either_side(login, db):
    member = old_account(login, db)
    member.post(
        STARS,
        json={
            "set": {
                "critter.goldfish": {"level": 3, "radiant": False},
                "critter.sardine": {"level": 1, "radiant": True},
            }
        },
    )
    merged = member.post(
        STARS,
        json={
            "merge": {
                "critter.goldfish": {"level": 2, "radiant": True},
                "critter.sardine": {"level": 2, "radiant": False},
                "critter.thorny-oyster": {"level": 1, "radiant": False},
            }
        },
    )
    assert merged.json()["stars"] == {
        "critter.goldfish": {"level": 3, "radiant": True},
        "critter.sardine": {"level": 2, "radiant": True},
        "critter.thorny-oyster": {"level": 1, "radiant": False},
    }
    assert stored(db)["found"] == OLD_PLANET["found"]


def test_unmarking_found_keeps_stars_so_marking_again_restores_them(login, db):
    member = old_account(login, db)
    member.post(STARS, json={"set": {"critter.sardine": {"level": 3, "radiant": True}}})
    member.post(FOUND, json={"remove": ["critter.sardine"]})
    assert member.get(PLANET).json()["stars"] == {"critter.sardine": {"level": 3, "radiant": True}}
    member.post(FOUND, json={"add": {"critter.sardine": "critter"}})
    assert member.get(PLANET).json()["stars"]["critter.sardine"]["level"] == 3


def test_other_planet_fields_survive_every_star_change(login, db):
    member = old_account(login, db)
    member.post(STARS, json={"set": {"critter.sardine": {"level": 2, "radiant": False}}})
    planet = stored(db)
    for key in ("name", "galaxy", "found", "daily", "character", "player"):
        assert planet[key] == OLD_PLANET[key]


def test_bad_star_changes_are_refused(login, anon):
    assert anon.post(STARS, json={}).status_code == 401
    member = login("member")
    assert member.client.post(STARS, json={}).status_code == 403
    for body in (
        {"set": {"critter.sardine": {"level": 4, "radiant": False}}},
        {"set": {"critter.sardine": {"level": -1, "radiant": False}}},
        {"set": {"critter.sardine": {"level": "3", "radiant": False}}},
        {"set": {"critter.sardine": {"level": 1, "radiant": "yes"}}},
        {"set": {"": {"level": 1, "radiant": False}}},
        {"merge": {"x" * 121: {"level": 1, "radiant": False}}},
        {"extra": {}},
    ):
        assert member.post(STARS, json=body).status_code == 422, body


def test_an_overlay_profile_holds_only_the_stars_of_its_own_player(anon, login):
    token, member = signed_in_overlay(anon, login)
    level = {"level": 3, "radiant": True}
    login("member", "other").post(STARS, json={"set": {"critter.goldfish": level}})
    member.post(STARS, json={"set": {"critter.sardine": level}})
    profile = me(anon, token)
    assert profile.status_code == 200
    assert profile.json()["stars"] == {"critter.sardine": level}


def test_stars_are_per_account(login, db):
    member = old_account(login, db)
    member.post(STARS, json={"set": {"critter.sardine": {"level": 3, "radiant": True}}})
    assert "stars" not in login("editor").get(PLANET).json()


def test_an_oversized_change_list_is_refused_before_any_entry_is_checked(login, db):
    member = old_account(login, db)
    many = {f"critter.c{n}": {"level": 9} for n in range(stars.MAX_STAR_CHANGES + 1)}
    refused = member.post(STARS, json={"set": many})
    assert refused.status_code == 422
    assert len(refused.json()["detail"]) == 1
    assert "Too many changes" in refused.json()["detail"][0]["msg"]
    split = member.post(
        STARS,
        json={"set": dict(list(many.items())[:1500]), "merge": dict(list(many.items())[1500:])},
    )
    assert split.status_code == 422 and len(split.json()["detail"]) == 1
    big_found = {f"critter.c{n}": "critter" for n in range(2001)}
    assert member.post(FOUND, json={"add": big_found}).status_code == 422
    assert (
        member.post(FOUND, json={"remove": [f"critter.c{n}" for n in range(2001)]}).status_code
        == 422
    )
    assert len(member.post(FOUND, json={"add": big_found}).json()["detail"]) == 1
    huge = {f"critter.c{n}": "critter" for n in range(10_001)}
    refused_planet = member.post(PLANET, json={"found": huge})
    assert refused_planet.status_code == 422 and len(refused_planet.json()["detail"]) == 1


def test_star_keys_must_look_like_entity_ids_and_nothing_stored_is_lost(login, db):
    member = old_account(login, db)
    for bad in (
        "hello",
        "critter.",
        "nothing.goldfish",
        "critter.gold fish",
        "critter.é",
        "x" * 121,
        "",
        ".critter",
    ):
        refused = member.post(STARS, json={"set": {bad: {"level": 1}}})
        assert refused.status_code == 422, bad
        assert "x" * 100 not in refused.text
    kept = member.post(
        STARS, json={"set": {"critter.goldfish": {"level": 2}, "forage.sea-grape_2": {"level": 1}}}
    )
    assert kept.status_code == 200
    user = db.scalar(select(User).where(User.username == "member"))
    user.planet = {
        **user.planet,
        "stars": {**user.planet["stars"], "legacy key with spaces": {"level": 1, "radiant": False}},
    }
    db.commit()
    again = member.post(STARS, json={"merge": {"critter.goldfish": {"level": 3}}})
    assert again.status_code == 200
    assert "legacy key with spaces" in again.json()["stars"]
    assert "legacy key with spaces" in member.get(PLANET).json()["stars"]


def test_reading_the_planet_is_limited_far_above_normal_use(login, db):
    member = old_account(login, db)
    calls = [member.get(PLANET).status_code for _ in range(60)]
    assert calls == [200] * 60
    from app.config import get_settings

    assert get_settings().read_rate_limit_per_minute >= 300
