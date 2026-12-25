import logging

import pytest
from sqlalchemy import select

from app.models import CatchRecord, Dataset, Entity, User
from app.services import records
from app.services.editing import SCOPE_PROFILE, SCOPE_RECORDS
from tests.test_overlay import bearer, me, signed_in_overlay

BASE = "/api/editor/records"
KOI = "critter.starlit-koi"
FIREFLY = "critter.ember-firefly"


@pytest.fixture()
def sized(db, seeded):
    db.add(
        Dataset(
            key="creature-sizes",
            data={
                "title": {"eng": "Creature sizes"},
                "sections": [
                    {
                        "id": "fish",
                        "rows": [
                            {
                                "creature": [{"ref": KOI, "name": {"eng": "Starlit Koi"}}],
                                "min": 60,
                                "max": 120,
                            },
                            {"creature": [{"ref": "critter.void-ray"}], "min": 10, "max": 20},
                            {"creature": [{"name": {"eng": "No page"}}], "min": 1, "max": 2},
                            {"creature": [{"ref": "critter.backwards"}], "min": 9, "max": 3},
                        ],
                    }
                ],
            },
        )
    )
    db.commit()


def catch(who, creature=KOI, size=80, **more):
    return who.post(f"{BASE}/mine", json={"creature": creature, "sizeCm": size, **more})


def top(client, **params):
    response = client.get(f"{BASE}/top", params=params)
    assert response.status_code == 200, response.text
    return response.json()["records"]


def ten(client, creature=KOI):
    response = client.get(f"{BASE}/creature/{creature}")
    assert response.status_code == 200, response.text
    return response.json()


def test_the_scope_string_is_the_one_the_bot_expects():
    assert SCOPE_RECORDS == "records:write"


def test_anonymous_can_read_but_not_submit(anon, sized):
    assert top(anon) == []
    assert ten(anon)["records"] == []
    assert anon.get(f"{BASE}/mine").status_code == 401
    assert anon.post(f"{BASE}/mine", json={"creature": KOI, "sizeCm": 80}).status_code == 401
    assert anon.post(f"{BASE}/mine/delete", json={"creature": KOI}).status_code == 401


def test_a_member_records_a_catch_and_keeps_their_best(login, anon, db, sized):
    member = login("member")
    first = catch(member, size=80.5)
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["improved"] is True
    assert (body["record"]["creature"], body["record"]["sizeCm"]) == (KOI, 80.5)
    assert body["record"]["anonymous"] is False

    smaller = catch(member, size=70).json()
    assert smaller["improved"] is False and smaller["record"]["sizeCm"] == 80.5
    bigger = catch(member, size="99.25").json()
    assert bigger["improved"] is True and bigger["record"]["sizeCm"] == 99.25
    assert bigger["record"]["id"] == body["record"]["id"]
    assert len(db.scalars(select(CatchRecord)).all()) == 1
    assert member.get(f"{BASE}/mine").json()["records"] == [bigger["record"]]

    listed = top(anon)
    assert len(listed) == 1
    assert listed[0]["sizeCm"] == 99.25 and listed[0]["name"] == "member"
    assert listed[0]["creature"]["id"] == KOI and listed[0]["creature"]["slug"] == "starlit-koi"
    assert listed[0]["creature"]["category"] == "fish"
    assert set(listed[0]) == {"id", "sizeCm", "name", "caughtOn", "caughtAt", "creature"}


def test_a_catch_can_be_anonymous_and_switch_back(login, anon, db, sized):
    member = login("member")
    catch(member, size=90, anonymous=True)
    assert top(anon)[0]["name"] is None
    user = db.scalars(select(User).where(User.username == "member")).one()
    text = anon.get(f"{BASE}/top").text + anon.get(f"{BASE}/creature/{KOI}").text
    assert "member" not in text and str(user.id) not in text
    shown = catch(member, size=90, anonymous=False).json()
    assert shown["improved"] is False and shown["record"]["anonymous"] is False
    assert top(anon)[0]["name"] == "member" and top(anon)[0]["sizeCm"] == 90


@pytest.mark.parametrize("hidden", [True, False])
@pytest.mark.parametrize("path", ["site", "overlay"])
def test_only_an_equal_or_bigger_catch_changes_who_is_named(login, anon, sized, path, hidden):
    token, member = signed_in_overlay(anon, login)

    def save(size, **more):
        saved = (
            catch(member, size=size, **more)
            if path == "site"
            else overlay_catch(anon, token, size, **more)
        )
        assert saved.status_code == 200, saved.text
        return saved.json()

    name = None if hidden else "member"
    first = save(90, anonymous=hidden)["record"]
    assert save(70) == {"record": first, "improved": False}
    assert save(70, anonymous=not hidden) == {"record": first, "improved": False}
    assert save(90)["record"] == first
    assert top(anon)[0]["name"] == name
    assert save(95)["record"]["anonymous"] is hidden
    switched = save(95, anonymous=not hidden)
    assert switched["improved"] is False and switched["record"]["anonymous"] is not hidden
    assert top(anon)[0]["name"] == ("member" if hidden else None)


def test_sizes_must_fit_the_known_range(login, anon, sized):
    member = login("member")
    too_big = catch(member, size=120.01)
    assert too_big.status_code == 422 and "biggest" in too_big.json()["detail"]
    assert "120 cm" in too_big.json()["detail"]
    too_small = catch(member, size=59.99)
    assert too_small.status_code == 422 and "smallest" in too_small.json()["detail"]
    assert catch(member, size=120).status_code == 200
    assert catch(member, size=60).status_code == 200
    assert ten(anon)["range"] == {"min": 60.0, "max": 120.0}
    assert catch(login("editor"), creature=FIREFLY, size=3.2).status_code == 200
    assert ten(anon, FIREFLY)["range"] is None


@pytest.mark.parametrize(
    "body",
    [
        {"creature": KOI, "sizeCm": 0},
        {"creature": KOI, "sizeCm": -5},
        {"creature": KOI, "sizeCm": 80.123},
        {"creature": KOI, "sizeCm": "eighty"},
        {"creature": KOI, "sizeCm": "nan"},
        {"creature": KOI, "sizeCm": "1e3"},
        {"creature": KOI, "sizeCm": True},
        {"creature": KOI},
        {"creature": "critter.void-ray", "sizeCm": 15},
        {"creature": "critter.nobody", "sizeCm": 15},
        {"creature": "neighbor.mochi", "sizeCm": 15},
        {"creature": "Bad Key", "sizeCm": 15},
        {"creature": FIREFLY, "sizeCm": 10000},
        {"creature": KOI, "sizeCm": 80, "anonymous": "maybe"},
        {"creature": KOI, "sizeCm": 80, "extra": 1},
    ],
)
def test_bad_catches_are_refused(login, anon, sized, body):
    response = login("member").post(f"{BASE}/mine", json=body)
    assert response.status_code == 422, response.text
    assert top(anon) == []


def test_the_ranking_shows_the_best_of_each_creature(login, anon, sized):
    catch(login("member"), size=80)
    catch(login("editor"), size=110)
    catch(login("member", "third"), size=110)
    catch(login("member", "bugger"), creature=FIREFLY, size=4.5)
    listed = top(anon)
    assert {(entry["creature"]["id"], entry["sizeCm"], entry["name"]) for entry in listed} == {
        (KOI, 110.0, "editor"),
        (FIREFLY, 4.5, "bugger"),
    }
    assert [entry["creature"]["id"] for entry in top(anon, category="fish")] == [KOI]
    assert [entry["creature"]["id"] for entry in top(anon, category="bug")] == [FIREFLY]
    assert top(anon, category="critter") == []
    assert anon.get(f"{BASE}/top", params={"category": "bird"}).status_code == 422
    board = ten(anon)
    assert [(entry["sizeCm"], entry["name"]) for entry in board["records"]] == [
        (110.0, "editor"),
        (110.0, "third"),
        (80.0, "member"),
    ]
    assert board["creature"]["id"] == KOI
    assert anon.get(f"{BASE}/creature/critter.void-ray").status_code == 404
    assert anon.get(f"{BASE}/creature/critter.nobody").status_code == 404


def test_the_top_ten_is_capped(login, anon, sized, monkeypatch):
    monkeypatch.setattr(records, "TOP_PER_CREATURE", 2)
    for at, name in enumerate(("a", "b", "c")):
        catch(login("member", name), size=70 + at)
    assert [entry["sizeCm"] for entry in ten(anon)["records"]] == [72.0, 71.0]


def test_a_creature_that_stops_being_public_leaves_the_ranking(login, anon, db, sized):
    catch(login("member"), size=80)
    koi = db.scalars(select(Entity).where(Entity.key == KOI)).one()
    koi.visibility = "held"
    db.commit()
    assert top(anon) == []
    assert anon.get(f"{BASE}/creature/{KOI}").status_code == 404


def test_owner_deletes_their_record(login, anon, sized):
    member = login("member")
    catch(member, size=80)
    catch(login("editor"), size=70)
    gone = member.post(f"{BASE}/mine/delete", json={"creature": KOI})
    assert gone.status_code == 200 and gone.json() == {"record": None}
    assert [entry["name"] for entry in ten(anon)["records"]] == ["editor"]
    assert (
        member.client.post(f"{BASE}/mine", json={"creature": KOI, "sizeCm": 80}).status_code == 403
    )


def test_admins_remove_records_and_others_cannot(login, anon, make_bot, sized, caplog):
    record = catch(login("member"), size=80).json()["record"]
    url = f"{BASE}/{record['id']}/remove"
    assert anon.post(url).status_code == 401
    assert login("editor").post(url).status_code == 403
    assert make_bot(role="admin").post(url).status_code == 403
    with caplog.at_level(logging.WARNING, logger="miracleparade.records"):
        removed = login("admin").post(url)
    assert removed.status_code == 200 and removed.json() == {"removed": record["id"]}
    assert "removed by admin" in caplog.text
    assert top(anon) == []
    assert login("admin", "again").post(url).status_code == 404


def test_saves_are_limited_per_account(login, sized):
    member = login("member")
    codes = [catch(member, size=80).status_code for _ in range(records.SAVES_PER_MINUTE + 1)]
    assert codes == [200] * records.SAVES_PER_MINUTE + [429]


def test_bot_keys_cannot_use_the_member_routes(make_bot, sized):
    bot = make_bot(role="editor")
    assert bot.post(f"{BASE}/mine", json={"creature": KOI, "sizeCm": 80}).status_code == 403
    assert bot.get(f"{BASE}/mine").status_code == 403


def test_a_scoped_bot_records_for_a_discord_user(login, anon, make_bot, db, sized):
    url = f"{BASE}/discord/{{id}}"
    body = {"username": "mochi_fan", "creature": KOI, "sizeCm": 101.5}
    assert anon.post(url.format(id="555000111"), json=body).status_code == 401
    assert login("admin").post(url.format(id="555000111"), json=body).status_code == 403
    other = make_bot(name="other", role="admin", scopes=(SCOPE_PROFILE,))
    assert other.post(url.format(id="555000111"), json=body).status_code == 403
    bot = make_bot(name="mobai", scopes=(SCOPE_RECORDS,))
    saved = bot.post(url.format(id="555000111"), json=body)
    assert saved.status_code == 200, saved.text
    assert saved.json()["improved"] is True and saved.json()["record"]["sizeCm"] == 101.5
    user = db.scalars(select(User).where(User.discord_id == "555000111")).one()
    assert (user.username, user.role, user.is_bot) == ("mochi_fan", "member", False)
    assert top(anon)[0]["name"] == "mochi_fan"

    member = login("member")
    catch(member, size=90)
    again = bot.post(
        url.format(id="id-member"),
        json={"username": "renamed", "creature": KOI, "sizeCm": 95, "anonymous": True},
    )
    assert again.json()["improved"] is True
    db.expire_all()
    assert db.scalars(select(User).where(User.discord_id == "id-member")).one().username == "member"
    assert member.get(f"{BASE}/mine").json()["records"][0]["sizeCm"] == 95

    for bad, part in (
        ({"creature": KOI, "sizeCm": 500}, "biggest"),
        ({"creature": "critter.nobody", "sizeCm": 5}, "Pick a creature"),
        ({"creature": KOI}, "sizeCm"),
    ):
        refused = bot.post(url.format(id="777000111"), json={"username": "x", **bad})
        assert refused.status_code == 422 and part in refused.json()["detail"], bad
    assert db.scalars(select(User).where(User.discord_id == "777000111")).first() is None
    assert bot.post(url.format(id="x"), json=body).status_code == 422


OVERLAY = "/v1/overlay/catches"


def overlay_catch(client, token, size, creature=KOI, **more):
    body = {"creature": creature, "sizeCm": size, **more}
    return client.post(OVERLAY, json=body, headers=bearer(token))


def test_the_overlay_saves_lists_and_deletes_the_same_records_as_the_site(login, anon, sized):
    token, member = signed_in_overlay(anon, login)
    saved = overlay_catch(anon, token, 80.5)
    assert saved.status_code == 200 and saved.headers["cache-control"] == "no-store"
    assert saved.json()["improved"] is True and saved.json()["record"]["sizeCm"] == 80.5
    smaller = overlay_catch(anon, token, 70).json()
    assert smaller["improved"] is False and smaller["record"]["sizeCm"] == 80.5
    assert overlay_catch(anon, token, 121).status_code == 422
    assert overlay_catch(anon, token, 59).status_code == 422
    assert overlay_catch(anon, token, 15, creature="critter.void-ray").status_code == 422

    own = anon.get(OVERLAY, headers=bearer(token))
    assert own.headers["cache-control"] == "no-store"
    assert own.json() == member.get(f"{BASE}/mine").json() == {"records": [saved.json()["record"]]}
    assert [row["name"] for row in top(anon)] == ["member"]

    removed = anon.post(f"{OVERLAY}/delete", json={"creature": KOI}, headers=bearer(token))
    assert removed.status_code == 200 and removed.json() == {"record": None}
    assert top(anon) == [] and member.get(f"{BASE}/mine").json() == {"records": []}


def test_overlay_catches_need_a_token_and_touch_only_their_owner(login, anon, sized):
    catch(login("member", "other"), size=90)
    token, _member = signed_in_overlay(anon, login)
    assert anon.get(OVERLAY).status_code == 401
    assert anon.post(OVERLAY, json={"creature": KOI, "sizeCm": 80}).status_code == 401
    assert anon.post(f"{OVERLAY}/delete", json={"creature": KOI}).status_code == 401
    assert anon.get(OVERLAY, headers=bearer(token)).json() == {"records": []}
    anon.post(f"{OVERLAY}/delete", json={"creature": KOI}, headers=bearer(token))
    assert [row["name"] for row in top(anon)] == ["other"]


def test_an_anonymous_overlay_catch_hides_the_name(login, anon, sized):
    token, _member = signed_in_overlay(anon, login)
    overlay_catch(anon, token, 80, anonymous=True)
    assert [row["name"] for row in top(anon)] == [None]


def test_the_overlay_and_the_site_share_one_save_limit(login, anon, sized):
    token, member = signed_in_overlay(anon, login)
    for size in range(80, 80 + records.SAVES_PER_MINUTE - 1):
        assert catch(member, size=size).status_code == 200
    assert overlay_catch(anon, token, 100).status_code == 200
    assert overlay_catch(anon, token, 101).status_code == 429
    assert catch(member, size=101).status_code == 429


def test_marks_and_stars_from_the_overlay_never_post_a_catch(login, anon, sized):
    token, _member = signed_in_overlay(anon, login)
    anon.post("/v1/overlay/found", json={"add": {KOI: "critter"}}, headers=bearer(token))
    star = {"merge": {KOI: {"level": 3, "radiant": True}}}
    anon.post("/v1/overlay/stars", json=star, headers=bearer(token))
    assert me(anon, token).json()["stars"]
    assert top(anon) == []
