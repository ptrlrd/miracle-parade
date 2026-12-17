import pytest
from sqlalchemy import func, select

from app.models import BlueprintCreator
from app.services.importer import import_data
from tests.test_blueprint_outfits import HAT, SCARF, worn
from tests.test_blueprint_social import profile
from tests.test_blueprints import BASE
from tests.test_friends import CARD, listed, post_card


@pytest.fixture
def wardrobe(db, seeded):
    import_data(
        db,
        {
            "format": 1,
            "entities": [worn(HAT, "Straw Hat"), worn(SCARF, "Cloud Scarf")],
            "datasets": {},
        },
    )
    db.commit()


FULL = {
    "handle": "mochi_fan",
    "name": "Mochi Fan",
    "bio": "Gardener",
    "greeting": "Come say hi",
    "server": "europe",
    "galaxy": "hexia",
    "planetName": "Peachtree",
    "homeLevel": 3,
    "languages": ["eng", "fra"],
    "lookingFor": ["trade", "chat"],
    "playTime": "evenings",
    "adult": True,
    "neighbors": ["neighbor.mochi"],
}


def save(who, **changes):
    return who.post(f"{BASE}/me", json={**FULL, **changes})


def test_a_full_profile_is_saved_and_returned(login, anon, wardrobe):
    member = login("member")
    saved = save(member)
    assert saved.status_code == 200, saved.text
    expected = {
        "handle": "mochi_fan",
        "name": "Mochi Fan",
        "bio": "Gardener",
        "greeting": "Come say hi",
        "server": "europe",
        "galaxy": "hexia",
        "planetName": "Peachtree",
        "homeLevel": 3,
        "languages": ["eng", "fra"],
        "lookingFor": ["trade", "chat"],
        "playTime": "evenings",
        "adult": True,
        "neighbors": ["neighbor.mochi"],
        "wearing": [],
    }
    assert saved.json()["profile"] == expected
    assert member.get(f"{BASE}/me").json()["profile"] == expected
    page = anon.get(f"{BASE}/creators/mochi_fan").json()
    assert page["creator"] == expected


def test_a_save_that_leaves_fields_out_keeps_what_is_stored(login, wardrobe):
    member = login("member")
    assert save(member).status_code == 200
    kept = member.post(f"{BASE}/me", json={"handle": "mochi_fan", "name": "Renamed"})
    assert kept.status_code == 200, kept.text
    assert kept.json()["profile"] == {
        **kept.json()["profile"],
        "name": "Renamed",
        **{key: value for key, value in FULL.items() if key not in ("handle", "name")},
    }
    cleared = save(member, languages=[], homeLevel=None, adult=False, bio="")
    saved = cleared.json()["profile"]
    assert saved["languages"] == [] and saved["homeLevel"] is None
    assert saved["adult"] is False and saved["bio"] == ""


def test_only_a_handle_and_name_are_needed(login):
    member = login("member")
    saved = profile(member, "plain")
    assert saved["languages"] == [] and saved["homeLevel"] is None
    assert saved["adult"] is False and saved["wearing"] == [] and saved["server"] == ""


@pytest.mark.parametrize(
    "changes",
    [
        {"languages": ["xx"]},
        {"languages": ["eng", "fra", "deu", "jpn"]},
        {"lookingFor": ["nonsense"]},
        {"lookingFor": ["trade", "visit", "shop", "water", "quiet"]},
        {"playTime": "noon"},
        {"server": "mars"},
        {"galaxy": "andromeda"},
        {"homeLevel": 6},
        {"homeLevel": 0},
        {"neighbors": ["neighbor.nobody"]},
        {"neighbors": ["furniture.moon-lamp"]},
        {"neighbors": ["neighbor.mochi"] * 2 + ["clothing.straw-hat", "neighbor.x"]},
        {"planetName": "P" * 21},
        {"greeting": "g" * 61},
        {"planetName": "see https://example.com"},
        {"greeting": "hi @everyone"},
    ],
)
def test_bad_profile_details_are_refused(login, wardrobe, changes):
    member = login("member")
    refused = save(member, **changes)
    assert refused.status_code in (422,), refused.text
    assert member.get(f"{BASE}/me").json()["profile"] is None


def test_repeated_neighbors_count_once(login, wardrobe):
    member = login("member")
    assert save(member, neighbors=["neighbor.mochi", "neighbor.mochi"]).json()["profile"][
        "neighbors"
    ] == ["neighbor.mochi"]


def test_wearing_is_set_apart_from_the_rest(login, anon, wardrobe):
    member = login("member")
    assert member.post(f"{BASE}/me/wearing", json={"pieces": [HAT]}).status_code == 422
    save(member)
    saved = member.post(f"{BASE}/me/wearing", json={"pieces": [HAT, SCARF, HAT]})
    assert saved.status_code == 200, saved.text
    assert saved.json()["profile"]["wearing"] == [HAT, SCARF]
    assert saved.json()["profile"]["greeting"] == "Come say hi"
    assert anon.get(f"{BASE}/creators/mochi_fan").json()["creator"]["wearing"] == [HAT, SCARF]
    cleared = member.post(f"{BASE}/me/wearing", json={"pieces": []})
    assert cleared.json()["profile"]["wearing"] == []


@pytest.mark.parametrize(
    "pieces",
    [["clothing.unknown"], ["furniture.moon-lamp"], [f"clothing.x{n}" for n in range(21)]],
)
def test_wearing_refuses_unknown_and_non_clothing(login, wardrobe, pieces):
    member = login("member")
    save(member)
    assert member.post(f"{BASE}/me/wearing", json={"pieces": pieces}).status_code == 422


def test_wearing_needs_an_account_and_csrf(login, anon, wardrobe):
    assert anon.post(f"{BASE}/me/wearing", json={"pieces": []}).status_code == 401
    member = login("member")
    save(member)
    assert member.client.post(f"{BASE}/me/wearing", json={"pieces": []}).status_code == 403


def test_friend_cards_carry_the_new_details(login, anon):
    member = login("member")
    saved = post_card(
        member,
        languages=["eng", "jpn"],
        lookingFor=["trade"],
        playTime="nights",
        adult=True,
    )
    assert saved.status_code == 200, saved.text
    card = saved.json()["card"]
    assert card["languages"] == ["eng", "jpn"]
    assert card["lookingFor"] == ["trade"]
    assert (card["playTime"], card["adult"], card["profile"]) == ("nights", True, None)
    assert member.get("/api/editor/friends/mine").json()["card"] == card


@pytest.mark.parametrize(
    "changes",
    [
        {"languages": ["xx"]},
        {"languages": ["eng", "fra", "deu", "jpn"]},
        {"lookingFor": ["trade", "visit", "shop", "water", "quiet"]},
        {"lookingFor": ["pizza"]},
        {"playTime": "noon"},
    ],
)
def test_bad_friend_card_details_are_refused(login, anon, changes):
    member = login("member")
    assert post_card(member, **changes).status_code == 422
    assert listed(anon) == []


def test_friend_cards_filter_by_the_new_details(login, anon):
    first, second, third = login("member", "one"), login("member", "two"), login("member", "three")
    post_card(
        first, starCode="EUR-AAAA1111", languages=["eng"], lookingFor=["trade"], playTime="nights"
    )
    post_card(
        second,
        starCode="EUR-BBBB2222",
        languages=["fra", "eng"],
        lookingFor=["chat", "trade"],
        playTime="evenings",
        adult=True,
    )
    post_card(third, starCode="EUR-CCCC3333")

    def codes(**params):
        return sorted(card["starCode"] for card in listed(anon, **params))

    assert codes() == ["EUR-AAAA1111", "EUR-BBBB2222", "EUR-CCCC3333"]
    assert codes(language="eng") == ["EUR-AAAA1111", "EUR-BBBB2222"]
    assert codes(language="fra") == ["EUR-BBBB2222"]
    assert codes(looking="trade") == ["EUR-AAAA1111", "EUR-BBBB2222"]
    assert codes(looking="chat") == ["EUR-BBBB2222"]
    assert codes(time="nights") == ["EUR-AAAA1111"]
    assert codes(adults="true") == ["EUR-BBBB2222"]
    assert codes(adults="false") == ["EUR-AAAA1111", "EUR-BBBB2222", "EUR-CCCC3333"]
    assert codes(language="eng", time="evenings") == ["EUR-BBBB2222"]
    assert codes(language="deu") == []


def test_a_card_links_to_its_posters_profile(login, anon, db, seeded):
    with_profile, without = login("member", "one"), login("member", "two")
    profile(with_profile, "star_gazer")
    first = post_card(with_profile, starCode="EUR-AAAA1111").json()["card"]
    post_card(without, starCode="EUR-BBBB2222")
    by_code = {card["starCode"]: card for card in listed(anon)}
    assert by_code["EUR-AAAA1111"]["profile"] == "star_gazer"
    assert by_code["EUR-BBBB2222"]["profile"] is None
    assert first["profile"] == "star_gazer"
    assert with_profile.get("/api/editor/friends/mine").json()["card"]["profile"] == "star_gazer"
    assert set(CARD) <= set(by_code["EUR-AAAA1111"]) | {"starCode"}


def test_public_page_shows_only_the_body_look(login, anon, wardrobe):
    member = login("member")
    save(member)
    assert anon.get(f"{BASE}/creators/mochi_fan").json()["look"] is None
    saved = member.post(
        "/api/auth/planet",
        json={
            "character": {
                "pieces": {"hair": 11, "face": 12, "top": 13},
                "skin": "tan",
                "hair_color": "red",
            }
        },
    )
    assert saved.status_code == 200, saved.text
    look = anon.get(f"{BASE}/creators/mochi_fan").json()["look"]
    assert look == {"pieces": {"hair": 11, "face": 12}, "skin": "tan", "hair_color": "red"}


def test_neighbors_are_set_apart_from_the_rest(login, anon, wardrobe):
    member = login("member")
    save(member)
    saved = member.post(f"{BASE}/me/neighbors", json={"neighbors": []})
    assert saved.status_code == 200, saved.text
    profile_now = saved.json()["profile"]
    assert profile_now["neighbors"] == []
    assert profile_now["greeting"] == "Come say hi" and profile_now["bio"] == "Gardener"
    again = member.post(f"{BASE}/me/neighbors", json={"neighbors": ["neighbor.mochi"]})
    assert again.json()["profile"]["neighbors"] == ["neighbor.mochi"]
    assert anon.get(f"{BASE}/creators/mochi_fan").json()["creator"]["neighbors"] == [
        "neighbor.mochi"
    ]


def test_neighbors_need_a_profile_and_make_none(login, db, wardrobe):
    member = login("member")
    refused = member.post(f"{BASE}/me/neighbors", json={"neighbors": ["neighbor.mochi"]})
    assert refused.status_code == 422
    assert member.get(f"{BASE}/me").json()["profile"] is None
    assert db.scalar(select(func.count()).select_from(BlueprintCreator)) == 0


@pytest.mark.parametrize(
    "neighbors",
    [
        ["neighbor.unknown"],
        ["clothing.x"],
        ["neighbor.mochi"] * 2 + [f"neighbor.n{n}" for n in range(3)],
    ],
)
def test_neighbors_refuse_unknown_and_too_many(login, wardrobe, neighbors):
    member = login("member")
    assert member.post(f"{BASE}/me/neighbors", json={"neighbors": neighbors}).status_code == 422
