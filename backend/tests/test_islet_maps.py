import copy
import json
from datetime import datetime, timedelta

import pytest
from sqlalchemy import select

from app import kinds
from app.models import Entity, Revision
from app.services import retrieval
from app.services.importer import ImportError_, import_data

KEY = "islet.orchard-islet"
URL = f"/api/editor/entities/{KEY}"
STAR = "m0123456789"
CHEST = "mabcdefabcd"
SPOT = {"type": "star", "x": 1.25, "z": -2.5, "sure": True}

MAP = {
    "version": 1,
    "art": {
        "light": "islet-maps/v1/light/orchard-islet.svg",
        "dark": "islet-maps/v1/dark/orchard-islet.svg",
    },
    "size": {"w": 320, "h": 320},
    "world": {"minX": -10, "maxX": 10, "minZ": -10, "maxZ": 10},
    "pixelsPerUnit": 16,
    "surfaces": ["ground", "water"],
    "floors": ["path"],
    "levels": 3,
    "features": ["waterfall"],
    "landmarks": [
        {"type": "building", "x": 2, "z": 2},
        {"type": "crop", "x": 3, "z": 3, "entity": {"kind": "crop", "id": "crop.moon-melon"}},
        {"type": "crop", "x": 4, "z": 3, "entity": {"kind": "crop", "id": "crop.not-here"}},
    ],
    "spots": {
        "puzzle-1": {
            "type": "puzzle",
            "x": -5.65,
            "z": -5.73,
            "sure": True,
            "note": {"eng": "Empty plot"},
            "picture": "islet-maps/v1/pictures/orchard-1.webp",
        },
        "puzzle-2": {"type": "puzzle", "x": 0, "z": 0, "sure": True},
        "neighbor-1": {"type": "neighbor", "x": 6, "z": 6, "sure": True, "held": True},
    },
}
UP = {"degrees": 0, "confirmed": False}


def tilted(**changes) -> dict:
    def art(end: str) -> dict:
        return {
            theme: f"islet-maps/v2-tilted/{theme}/orchard-islet{end}.webp"
            for theme in ("light", "dark")
        }

    return {
        "art": art(""),
        "art2x": art("-2x"),
        "size": {"w": 480, "h": 320},
        "left": {"x": 0.04, "z": 0.018, "at": 0.5},
        "top": {"x": 0.02, "y": -0.05, "z": -0.05, "at": 0.6},
        "sight": {"x": 0.36, "z": -0.82},
        "ground": {
            "cell": 0.6,
            "minX": -10,
            "minZ": -10,
            "heights": [-0.14, 0, 0.6],
            "rows": ["3.12ab", "16c"],
        },
        **changes,
    }


def ground(**changes) -> dict:
    return tilted(ground={**tilted()["ground"], **changes})


def row(key: str, name: str, game: dict) -> dict:
    return {
        "key": key,
        "kind": "islet",
        "visibility": "public",
        "name": {"eng": name},
        "description": {"eng": f"{name} text."},
        "game": {"type": "crop", **game},
    }


def rows() -> list[dict]:
    return [
        row(KEY, "Orchard Islet", {}),
        row("islet.bare-islet", "Bare Islet", {}),
        {
            "key": "crop.moon-melon",
            "kind": "crop",
            "visibility": "public",
            "name": {"eng": "Moon Melon"},
        },
    ]


def fact_file(**changes) -> dict:
    game = {"map": {**copy.deepcopy(MAP), **changes}, "mapUp": UP}
    return {"format": 1, "facts": [{"key": KEY, "kind": "islet", "game": game}]}


@pytest.fixture()
def mapped(db):
    import_data(db, {"format": 1, "entities": rows()})
    report = import_data(db, fact_file())
    db.commit()
    return report


def stored(db) -> Entity:
    db.expire_all()
    return db.scalars(select(Entity).where(Entity.key == KEY)).one()


def spots(client, path: str = "/v1/islet/orchard-islet") -> dict[str, dict]:
    return {spot.pop("id"): spot for spot in client.get(path).json()["spots"]}


def mark(client, markers: dict, **extra):
    return client.post(f"{URL}/edits", json={"markers": markers, **extra})


def test_an_import_fills_the_map_and_the_public_api_serves_it_without_held_spots(anon, mapped):
    assert (mapped.facts_updated, mapped.facts_missing) == (1, 0)
    islet = anon.get("/v1/islet/orchard-islet").json()
    assert islet["map"]["art"]["dark"] == "islet-maps/v1/dark/orchard-islet.svg"
    assert "spots" not in islet["map"]
    assert islet["mapUp"] == {"game": UP, "value": UP}
    assert [mark["type"] for mark in islet["map"]["landmarks"]] == ["building", "crop"]
    assert [spot["id"] for spot in islet["spots"]] == ["puzzle-1", "puzzle-2"]
    assert islet["spots"][0]["note"] == {"eng": "Empty plot"}


def test_a_tilted_map_is_served_as_imported_and_stays_optional(anon, mapped, db):
    assert "tilted" not in anon.get("/v1/islet/orchard-islet").json()["map"]
    assert import_data(db, fact_file(tilted=tilted())).facts_updated == 1
    db.commit()
    islet = anon.get("/v1/islet/orchard-islet").json()
    assert islet["map"]["tilted"] == tilted()
    assert islet["map"]["art"] == MAP["art"]
    assert [spot["id"] for spot in islet["spots"]] == ["puzzle-1", "puzzle-2"]
    assert import_data(db, fact_file(tilted=tilted())).facts_unchanged == 1


@pytest.mark.parametrize(
    "wrong",
    [
        tilted(art=MAP["art"]),
        tilted(art={theme: tilted()["art"]["light"] for theme in ("light", "dark")}),
        tilted(size={"w": 0, "h": 320}),
        tilted(left={"x": 1, "z": 1}),
        tilted(extra=1),
        ground(rows=["3.12d"]),
        ground(rows=["0a"]),
        ground(rows=["12"]),
        ground(rows=[""]),
        ground(rows=["a"] * 201),
        ground(rows=["a" * 201]),
        ground(rows=["200ab"]),
        ground(heights=["0"]),
        ground(heights=[0] * 27),
        ground(heights=[0, 0, 10.01]),
        ground(cell=0.01),
        ground(minX=-201),
        tilted(size={"w": 2001, "h": 320}),
        tilted(sight={"x": 5.01, "z": 0}),
    ],
)
def test_a_bad_tilted_map_is_refused_by_the_import(mapped, db, wrong):
    with pytest.raises(ImportError_, match="tilted"):
        import_data(db, fact_file(tilted=wrong))


def test_a_tilted_map_at_every_limit_is_accepted(mapped, db):
    largest = ground(heights=[10] * 26, rows=["200z", "z" * 200] * 100)
    assert import_data(db, fact_file(tilted=largest)).facts_updated == 1


def test_the_top_down_picture_cannot_be_a_tilted_one(mapped, db):
    with pytest.raises(ImportError_, match="art"):
        import_data(db, fact_file(art=tilted()["art"]))


def test_the_puzzle_help_and_an_unconfirmed_star_come_with_the_map(anon, mapped, db):
    help_text = {"eng": "Plant the last fruit."}
    star = {**SPOT, "sure": False, "note": {"eng": "Behind the big tree"}}
    import_data(db, fact_file(puzzleHelp=help_text, spots={"star-1": star}))
    db.commit()
    islet = anon.get("/v1/islet/orchard-islet").json()
    assert islet["map"]["puzzleHelp"] == help_text
    assert islet["spots"] == [{"id": "star-1", **star}]
    found = retrieval.retrieve(db, "orchard islet last fruit", "eng", 12)
    assert "Plant the last" not in " ".join(chunk.text for chunk, *_ in found)
    import_data(db, fact_file())
    db.commit()
    assert "puzzleHelp" not in anon.get("/v1/islet/orchard-islet").json()["map"]


@pytest.mark.parametrize("wrong", ["Plant it", {"xxx": "Plant it"}, {"eng": 5}, {}])
def test_puzzle_help_that_is_not_text_by_language_is_refused(db, mapped, wrong):
    with pytest.raises(ImportError_, match="puzzleHelp"):
        import_data(db, fact_file(puzzleHelp=wrong))


def test_an_editor_confirms_and_nudges_an_imported_star(anon, login, mapped, db):
    star = {**SPOT, "sure": False, "note": {"eng": "Behind the big tree"}}
    import_data(db, fact_file(spots={"star-1": star}))
    db.commit()
    editor = login("editor")
    assert editor.get("/api/editor/islet-maps").json()[0]["stars"] == 1
    settled = {**star, "x": 1.5, "sure": True}
    assert mark(editor, {"star-1": settled}).status_code == 201
    import_data(db, fact_file(spots={"star-1": {**star, "z": 0}}))
    db.commit()
    assert spots(anon)["star-1"] == settled


def test_a_star_that_gives_the_puzzle_away_says_so_until_an_editor_turns_that_off(
    anon, login, mapped, db
):
    star = {**SPOT, "sure": False, "spoiler": True}
    import_data(db, fact_file(spots={"star-1": star, "star-2": SPOT}))
    db.commit()
    assert spots(anon) == {"star-1": star, "star-2": SPOT}
    editor = login("editor")
    assert spots(editor, URL)["star-1"]["spoiler"] is True
    assert mark(editor, {"star-1": {**SPOT, "x": 2}}).status_code == 201
    assert spots(anon)["star-1"] == {**SPOT, "x": 2, "spoiler": True}
    assert mark(editor, {"star-1": {**SPOT, "x": 2, "spoiler": False}}).status_code == 201
    assert spots(anon)["star-1"]["spoiler"] is False
    assert mark(editor, {STAR: {**SPOT, "spoiler": True}}).status_code == 201
    assert spots(anon)[STAR]["spoiler"] is True


@pytest.mark.parametrize("wrong", ["yes", 1, {"eng": "yes"}])
def test_an_import_takes_only_true_or_false_for_a_spoiler(db, mapped, wrong):
    with pytest.raises(ImportError_, match="spoiler"):
        import_data(db, fact_file(spots={"star-1": {**SPOT, "spoiler": wrong}}))


def test_an_islet_without_a_map_carries_no_map_keys(anon, mapped):
    bare = anon.get("/v1/islet/bare-islet").json()
    assert not {"map", "mapUp", "spots", "markers"} & bare.keys()


@pytest.mark.parametrize(
    "path",
    [
        "/v1/islet",
        "/v1/islet/orchard-islet",
        f"/v1/entities?ids={KEY}",
        "/v1/export",
        f"/v1/islet/{KEY}/siblings",
        "/v1/islet/islet.bare-islet/siblings",
        "/v1/search?q=orchard",
        "/v1/search-index",
        "/v1/retrieve?q=orchard islet neighbor",
        "/v1/crop/crop.moon-melon/backlinks",
    ],
)
def test_no_public_answer_mentions_a_held_spot(anon, mapped, path):
    answer = anon.get(path)
    assert answer.status_code == 200
    assert "neighbor-1" not in answer.text and '"held"' not in answer.text


def test_held_spots_are_shown_to_editors_and_not_to_members_or_bots(login, make_bot, mapped):
    assert spots(login("editor"), URL)["neighbor-1"]["held"] is True
    for reader in (login("member"), make_bot("admin", scopes=["queue:read"])):
        answer = reader.get(URL)
        assert answer.status_code == 200 and "neighbor-1" not in answer.text


def test_an_editor_who_saves_a_held_spot_releases_it_and_undo_holds_it_again(anon, login, mapped):
    editor = login("editor")
    saved = mark(editor, {"neighbor-1": {**SPOT, "type": "neighbor"}}).json()
    assert "game" not in saved["diff"][0]
    assert spots(anon)["neighbor-1"]["x"] == 1.25
    editor.post(f"/api/editor/revisions/{saved['id']}/revert")
    assert "neighbor-1" not in spots(anon)


def held_file(**changes) -> dict:
    fresh = {**MAP["spots"]["puzzle-1"], "held": True, "picture": NEW_PICTURE, **changes}
    return fact_file(spots={**copy.deepcopy(MAP["spots"]), "puzzle-1": fresh})


def bring_in(db, data: dict) -> None:
    import_data(db, data)
    db.commit()


PUZZLE = {**SPOT, "type": "puzzle"}
NEW_PICTURE = "islet-maps/v2/pictures/orchard-1.webp"
PUBLIC_PATHS = ("/v1/islet/orchard-islet", f"/v1/entities?ids={KEY}", "/v1/export")


def test_an_import_that_holds_a_spot_wins_over_an_older_mark(anon, login, mapped, db):
    editor = login("editor")
    assert mark(editor, {"puzzle-1": PUZZLE}).status_code == 201
    assert spots(anon)["puzzle-1"]["x"] == 1.25
    bring_in(db, held_file())
    assert "puzzle-1" not in spots(anon)
    for path in PUBLIC_PATHS:
        answer = anon.get(path)
        assert answer.status_code == 200
        assert "puzzle-1" not in answer.text and NEW_PICTURE not in answer.text
    assert stored(db).markers == {"puzzle-1": PUZZLE}
    assert spots(editor, URL)["puzzle-1"] == {**PUZZLE, "held": True, "picture": NEW_PICTURE}


def test_saving_the_same_mark_after_the_hold_shows_the_spot_and_undo_holds_it_again(
    anon, login, mapped, db
):
    editor = login("editor")
    first = mark(editor, {"puzzle-1": PUZZLE}).json()
    bring_in(db, held_file(spoiler=True))
    saved = mark(editor, {"puzzle-1": PUZZLE})
    assert saved.status_code == 201
    assert spots(anon)["puzzle-1"] == {**PUZZLE, "spoiler": True}
    for path in PUBLIC_PATHS:
        text = anon.get(path).text
        assert NEW_PICTURE not in text and "released" not in text
    assert editor.post(f"/api/editor/revisions/{saved.json()['id']}/revert").status_code == 200
    assert "puzzle-1" not in spots(anon)
    assert editor.post(f"/api/editor/revisions/{first['id']}/revert").status_code == 200
    assert "puzzle-1" not in spots(anon) and stored(db).markers == {}


def test_a_released_spot_stays_shown_until_an_import_holds_it_anew(anon, login, mapped, db):
    editor = login("editor")
    bring_in(db, held_file())
    mark(editor, {"puzzle-1": PUZZLE})
    bring_in(db, held_file(x=-1))
    assert spots(anon)["puzzle-1"] == PUZZLE
    bring_in(db, fact_file())
    assert spots(anon)["puzzle-1"] == {**PUZZLE, "picture": MAP["spots"]["puzzle-1"]["picture"]}
    bring_in(db, held_file())
    assert "puzzle-1" not in spots(anon)
    mark(editor, {"puzzle-1": PUZZLE})
    assert spots(anon)["puzzle-1"] == PUZZLE


def test_a_removed_spot_stays_removed_when_an_import_holds_and_frees_it(anon, login, mapped, db):
    mark(login("editor"), {"puzzle-1": None})
    for data in (held_file(), fact_file()):
        bring_in(db, data)
        assert "puzzle-1" not in spots(anon)


def test_the_picker_lists_mapped_islets_with_fresh_counts_for_editors_only(
    anon, login, make_bot, mapped
):
    editor = login("editor")
    mark(editor, {STAR: SPOT, CHEST: {**SPOT, "type": "chest"}})
    assert editor.get("/api/editor/islet-maps").json() == [
        {"id": KEY, "name": {"eng": "Orchard Islet"}, "stars": 1, "chests": 1}
    ]
    mark(editor, {STAR: None})
    assert editor.get("/api/editor/islet-maps").json()[0]["stars"] == 0
    assert anon.get("/api/editor/islet-maps").status_code == 401
    for reader in (login("member"), make_bot("admin", scopes=["queue:read"])):
        assert reader.get("/api/editor/islet-maps").status_code == 403


def test_the_question_box_never_reads_map_data(db, mapped):
    found = retrieval.retrieve(db, "orchard islet", "eng", 12)
    text = " ".join(chunk.text for chunk, *_ in found)
    assert "Orchard Islet text." in text
    assert "puzzle" not in text and "islet-maps" not in text and "Empty plot" not in text


def test_a_spot_is_added_moved_and_deleted_at_once_by_an_editor(anon, login, mapped, db):
    editor = login("editor")
    full = {
        **SPOT,
        "note": {"eng": "  Behind   the big tree ", "fra": "", "jpn": None},
        "tiers": [3, 2, 3],
        "seenOn": "2026-12-20",
    }
    added = mark(editor, {STAR: full})
    assert added.status_code == 201 and added.json()["status"] == "approved"
    clean = {
        **SPOT,
        "note": {"eng": "Behind the big tree"},
        "tiers": [2, 3],
        "seenOn": "2026-12-20",
    }
    assert added.json()["diff"] == [{"path": f"markers.{STAR}", "before": None, "after": clean}]
    assert spots(anon)[STAR] == clean

    mark(editor, {STAR: {**SPOT, "x": 2, "sure": False}})
    assert spots(anon)[STAR] == {**SPOT, "x": 2, "sure": False}
    mark(editor, {STAR: None})
    assert STAR not in spots(anon) and stored(db).markers == {}


def test_sending_the_same_spot_or_the_same_deletion_again_says_it_changes_nothing(login, mapped):
    editor = login("editor")
    for change in ({STAR: SPOT}, {STAR: None}, {"puzzle-1": None}):
        assert mark(editor, change).status_code == 201
        again = mark(editor, change)
        assert (again.status_code, again.json()["detail"]) == (422, "The edit changes nothing.")


def test_a_moved_import_spot_keeps_its_picture_and_drops_the_old_note(anon, login, mapped):
    saved = mark(login("editor"), {"puzzle-1": {**SPOT, "type": "puzzle"}}).json()
    assert saved["diff"][0]["game"]["x"] == -5.65
    assert spots(anon)["puzzle-1"] == {
        **SPOT,
        "type": "puzzle",
        "picture": "islet-maps/v1/pictures/orchard-1.webp",
    }


def test_importing_again_leaves_moved_added_and_removed_spots_as_edited(anon, login, mapped, db):
    editor = login("editor")
    mark(editor, {STAR: SPOT, "puzzle-1": {**SPOT, "type": "puzzle"}, "puzzle-2": None})
    turned = {"degrees": 90, "confirmed": True}
    editor.post(f"{URL}/edits", json={"override": {"mapUp": turned}})
    before, markers = spots(anon), stored(db).markers
    assert set(before) == {STAR, "puzzle-1"} and markers["puzzle-2"] == {"removed": True}

    same = import_data(db, fact_file())
    assert (same.facts_updated, same.facts_unchanged) == (0, 1)
    fresh = copy.deepcopy(MAP["spots"])
    fresh["puzzle-1"]["x"] = fresh["puzzle-2"]["x"] = -1
    fresh["chest-1"] = {**SPOT, "type": "chest"}
    assert import_data(db, fact_file(spots=fresh, version=2)).facts_updated == 1
    db.commit()
    assert stored(db).markers == markers
    assert spots(anon) == {**before, "chest-1": {**SPOT, "type": "chest"}}
    islet = anon.get("/v1/islet/orchard-islet").json()
    assert islet["map"]["version"] == 2 and islet["mapUp"]["value"] == turned


def test_a_plain_entry_import_keeps_the_map_it_does_not_mention(anon, mapped, db):
    report = import_data(db, {"format": 1, "entities": rows()})
    db.commit()
    assert (report.updated, report.unchanged) == (0, 3)
    assert set(spots(anon)) == {"puzzle-1", "puzzle-2"}


def test_marking_spots_does_not_stop_later_text_imports(login, mapped, db):
    editor = login("editor")
    mark(editor, {STAR: SPOT})
    editor.post(f"{URL}/edits", json={"override": {"mapUp": {"degrees": 5, "confirmed": True}}})
    newer = rows()
    newer[0]["description"] = {"eng": "Newer text."}
    import_data(db, {"format": 1, "entities": newer})
    db.commit()
    assert stored(db).description["eng"] == "Newer text."
    editor.post(f"{URL}/edits", json={"description": {"eng": "By hand."}})
    import_data(db, {"format": 1, "entities": newer})
    db.commit()
    assert stored(db).description["eng"] == "By hand."


def test_reverting_one_spot_leaves_the_others_alone(anon, login, mapped):
    editor = login("editor")
    first = mark(editor, {STAR: {**SPOT, "note": {"eng": "Here"}, "tiers": [2]}}).json()
    mark(editor, {CHEST: {**SPOT, "type": "chest"}})
    moved = mark(editor, {STAR: {**SPOT, "x": 9}}).json()
    gone = mark(editor, {STAR: None}).json()

    refused = editor.post(f"/api/editor/revisions/{moved['id']}/revert")
    assert refused.status_code == 409 and f"markers.{STAR}" in refused.json()["detail"]
    for revision, x in ((gone, 9), (moved, 1.25)):
        assert editor.post(f"/api/editor/revisions/{revision['id']}/revert").status_code == 200
        assert spots(anon)[STAR]["x"] == x
    assert spots(anon)[STAR] == {**SPOT, "note": {"eng": "Here"}, "tiers": [2]}
    assert editor.post(f"/api/editor/revisions/{first['id']}/revert").status_code == 200
    assert STAR not in spots(anon) and spots(anon)[CHEST]["type"] == "chest"
    assert len(editor.get(f"{URL}/history").json()) == 7


def test_undoing_the_removal_of_an_import_spot_brings_it_back(anon, login, mapped, db):
    editor = login("editor")
    gone = mark(editor, {"puzzle-1": None}).json()
    assert gone["diff"][0]["after"] == {"removed": True}
    assert "puzzle-1" not in spots(anon)
    editor.post(f"/api/editor/revisions/{gone['id']}/revert")
    assert spots(anon)["puzzle-1"]["x"] == -5.65 and stored(db).markers == {}


def test_spots_and_turning_never_reach_the_public_updates(anon, login, mapped):
    editor = login("editor")
    mark(editor, {STAR: SPOT})
    editor.post(f"{URL}/edits", json={"override": {"mapUp": {"degrees": 5, "confirmed": True}}})
    assert anon.get("/api/updates").json() == []
    mark(editor, {STAR: None}, notes={"eng": "A note."})
    assert [u["summary"]["eng"] for u in anon.get("/api/updates").json()] == ["notes updated."]


@pytest.mark.parametrize(
    "body",
    [{"markers": {STAR: SPOT}}, {"override": {"mapUp": {"degrees": 90, "confirmed": True}}}],
)
def test_only_editors_and_admins_change_a_map(anon, login, make_bot, mapped, db, body):
    assert anon.post(f"{URL}/edits", json=body).status_code == 401
    bot = make_bot("admin", scopes=["edits:write"])
    for client in (login("member"), bot):
        refused = client.post(f"{URL}/edits", json=body)
        assert refused.status_code == 403, refused.text
    assert db.scalars(select(Revision)).all() == []
    for role in ("editor", "admin"):
        client = login(role)
        sent = client.post(f"{URL}/edits", json=body)
        assert (sent.status_code, sent.json()["status"]) == (201, "approved")
        client.post(f"/api/editor/revisions/{sent.json()['id']}/revert")


def bad(**changes) -> dict:
    return {**SPOT, **changes}


@pytest.mark.parametrize(
    ("spot_id", "value"),
    [
        ("m123", SPOT),
        ("mABCDEF0123", SPOT),
        ("puzzle-9", SPOT),
        (STAR, {}),
        (STAR, bad(type="tree")),
        (STAR, bad(x=10.02)),
        (STAR, bad(x=-10.02)),
        (STAR, bad(z=10.02)),
        (STAR, bad(z=-10.02)),
        (STAR, bad(x="1")),
        (STAR, bad(x=True)),
        (STAR, bad(sure="yes")),
        (STAR, bad(spoiler="yes")),
        (STAR, bad(spoiler=1)),
        (STAR, {"type": "star", "x": 1, "z": 1}),
        (STAR, bad(note={"eng": "x" * 201})),
        (STAR, bad(note={"xxx": "Here"})),
        (STAR, bad(note="Here")),
        (STAR, bad(note={"eng": "Hid\u200bden"})),
        (STAR, bad(tiers=[4])),
        (STAR, bad(tiers=2)),
        (STAR, bad(seenOn="yesterday")),
        (STAR, bad(seenOn="2999-01-01")),
        (STAR, bad(picture="islet-maps/v1/pictures/a.webp")),
        (STAR, bad(held=True)),
        (STAR, bad(released=True)),
        ("neighbor-1", bad(released=True)),
        (STAR, bad(removed=True)),
    ],
)
def test_a_spot_that_breaks_a_rule_is_refused(login, mapped, db, spot_id, value):
    refused = mark(login("editor"), {CHEST: SPOT, spot_id: value})
    assert refused.status_code == 422, refused.text
    assert stored(db).markers == {}


def test_the_edges_of_the_world_and_a_full_length_note_are_accepted(login, mapped):
    editor = login("editor")
    assert mark(editor, {STAR: bad(x=-10, z=10, note={"eng": "x" * 200})}).status_code == 201
    assert mark(editor, {CHEST: bad(x=10, z=-10, tiers=[], note={})}).json()["diff"][0][
        "after"
    ] == bad(x=10, z=-10)


def test_not_a_number_is_refused(login, mapped):
    editor = login("editor")
    text = json.dumps({"markers": {STAR: bad(x=float("nan"))}})
    headers = {"X-CSRF-Token": editor.csrf, "content-type": "application/json"}
    refused = editor.client.post(f"{URL}/edits", content=text, headers=headers)
    assert refused.status_code == 422


def test_the_last_day_a_spot_can_be_seen_on_is_today_in_pacific_time(login, mapped):
    editor = login("editor")
    today = datetime.now(kinds.PACIFIC).date()
    assert mark(editor, {STAR: bad(seenOn=str(today))}).status_code == 201
    late = mark(editor, {CHEST: bad(seenOn=str(today + timedelta(days=1)))})
    assert late.status_code == 422 and "future" in late.json()["detail"]


@pytest.mark.parametrize("degrees", [-1, 360, 1.5, "90"])
def test_a_map_turns_by_whole_degrees_below_a_full_turn(login, mapped, degrees):
    body = {"override": {"mapUp": {"degrees": degrees, "confirmed": True}}}
    assert login("editor").post(f"{URL}/edits", json=body).status_code == 422


def test_turning_a_map_can_be_undone_and_never_moves_a_spot(anon, login, mapped):
    editor, before = login("editor"), spots(anon)
    body = {"override": {"mapUp": {"degrees": 359, "confirmed": True}}}
    turned = editor.post(f"{URL}/edits", json=body).json()
    islet = anon.get("/v1/islet/orchard-islet").json()
    assert islet["mapUp"]["value"] == {"degrees": 359, "confirmed": True}
    assert spots(anon) == before
    editor.post(f"/api/editor/revisions/{turned['id']}/revert")
    assert anon.get("/v1/islet/orchard-islet").json()["mapUp"]["value"] == UP


def test_a_map_holds_sixty_spots_and_undo_cannot_pass_that_either(login, mapped):
    editor = login("editor")
    many = {f"m{n:010x}": SPOT for n in range(57)}
    assert mark(editor, many).status_code == 201
    full = mark(editor, {STAR: SPOT})
    assert full.status_code == 422 and "full" in full.json()["detail"]
    assert mark(editor, {"m0000000001": bad(x=3)}).status_code == 201
    gone = mark(editor, {"puzzle-1": None}).json()
    assert mark(editor, {STAR: SPOT}).status_code == 201
    assert editor.post(f"/api/editor/revisions/{gone['id']}/revert").status_code == 422


@pytest.mark.parametrize("key", ["islet.bare-islet", "crop.moon-melon"])
def test_an_entry_without_a_map_takes_no_spots(login, mapped, key):
    refused = login("editor").post(
        f"/api/editor/entities/{key}/edits", json={"markers": {STAR: SPOT}}
    )
    assert (refused.status_code, refused.json()["detail"]) == (422, "This entry has no map.")


@pytest.mark.parametrize(
    "changes",
    [
        {"confidence": "certain"},
        {"art": {"light": "https://example.com/a.svg", "dark": MAP["art"]["dark"]}},
        {"art": {"light": MAP["art"]["dark"], "dark": MAP["art"]["dark"]}},
        {"world": {"minX": 10, "maxX": -10, "minZ": -10, "maxZ": 10}},
        {"landmarks": [{"type": "building", "x": 11, "z": 0}]},
        {"landmarks": [{"type": "chest", "x": 1, "z": 0}]},
        {"surfaces": ["lava"]},
        {"surfaces": ["ground"] * 6},
        {"floors": ["path"] * 4},
        {"features": ["rim"] * 3},
        {"landmarks": [{"type": "building", "x": 1, "z": 0}] * 41},
        {"levels": 31},
        {"pixelsPerUnit": 101},
        {"size": {"w": 320, "h": 2001}},
        {"world": {"minX": -201, "maxX": 10, "minZ": -10, "maxZ": 10}},
        {"spots": {STAR: SPOT}},
        {"spots": {"star-1": {**SPOT, "x": 11}}},
        {"spots": {f"star-{n}": SPOT for n in range(1, 62)}},
    ],
)
def test_a_bad_map_is_refused_by_the_import(mapped, db, changes):
    with pytest.raises(ImportError_):
        import_data(db, fact_file(**changes))
