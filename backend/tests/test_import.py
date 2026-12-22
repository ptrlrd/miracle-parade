import json
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.kinds import FieldError, validate_value
from app.models import Entity, Revision, SlugHistory, Update
from app.services.importer import ImportError_, import_data
from tests.data import UNNAMED_KEY, only_internal_links, pictures_are_ours, sample


def snapshot(db) -> list[tuple]:
    db.expire_all()
    rows = db.scalars(select(Entity).order_by(Entity.key)).all()
    return [
        (
            e.id,
            e.key,
            e.game_id,
            e.slug,
            e.catalog_no,
            e.visibility,
            json.dumps([e.name, e.description, e.game, e.override], sort_keys=True),
        )
        for e in rows
    ]


def count(db, model) -> int:
    return db.scalar(select(func.count()).select_from(model))


def test_import_is_idempotent(db, anon):
    first = import_data(db, sample())
    db.commit()
    assert (first.created, first.updated, first.unchanged) == (12, 0, 0)
    assert first.updates_created == 3
    before = snapshot(db)
    public_before = anon.get("/api/critter").json()

    second = import_data(db, sample())
    db.commit()
    assert (second.created, second.updated, second.unchanged) == (0, 0, 12)
    assert (second.updates_created, second.updates_updated) == (0, 0)
    assert snapshot(db) == before
    assert anon.get("/api/critter").json() == public_before
    assert (count(db, Entity), count(db, Update), count(db, Revision)) == (12, 3, 0)
    assert count(db, SlugHistory) == 0


def test_real_rows_come_in_by_game_id_without_a_name(db, seeded):
    row = db.scalars(select(Entity).where(Entity.game_id == UNNAMED_KEY)).one()
    assert (row.key, row.visibility, row.slug, row.name) == (UNNAMED_KEY, "unnamed", None, {})
    assert row.game == {"category": "fish", "sellPrice": 77, "internalTag": "fish_x"}
    numbers = db.scalars(select(Entity.catalog_no).where(Entity.section == "gallery")).all()
    assert sorted(numbers) == [1, 2, 3, 4, 5]


def test_reimport_refreshes_facts_but_keeps_editor_work(db, seeded, login, anon):
    senior = login("editor")
    senior.post(
        f"/api/editor/entities/{UNNAMED_KEY}/edits",
        json={"name": {"eng": "Glass Minnow"}, "override": {"sellPrice": 80}},
    )
    data = sample()
    row = next(e for e in data["entities"] if e.get("gameId") == UNNAMED_KEY)
    row["game"]["sellPrice"] = 90
    koi = next(e for e in data["entities"] if e.get("key") == "critter.starlit-koi")
    koi["name"] = {"eng": "Overwritten?"}
    report = import_data(db, data)
    db.commit()
    assert (report.created, report.updated, report.unchanged) == (0, 1, 11)

    minnow = anon.get("/api/critter/glass-minnow").json()
    assert minnow["visibility"] == "public"
    assert minnow["sellPrice"] == {"game": 90, "override": 80, "value": 80}
    assert anon.get("/api/critter/starlit-koi").json()["name"]["eng"] == "Starlit Koi"


def test_only_an_import_lifts_dormant_and_it_leaves_a_revision(db, seeded, login, anon):
    data = sample()
    ray = next(e for e in data["entities"] if e.get("key") == "critter.void-ray")
    ray["visibility"] = "held"
    report = import_data(db, data)
    db.commit()
    assert report.visibility_changes == ["critter.void-ray: dormant -> held"]
    revision = db.scalars(select(Revision)).one()
    assert (revision.action, revision.author_id, revision.status) == ("import", None, "approved")
    assert revision.diff == [{"path": "visibility", "before": "dormant", "after": "held"}]
    assert anon.get("/api/critter/void-ray").status_code == 404
    senior = login("editor")
    released = senior.post(
        "/api/editor/entities/critter.void-ray/visibility", json={"visibility": "public"}
    )
    assert released.status_code == 200
    assert anon.get("/api/critter/void-ray").status_code == 200


def test_import_releases_a_held_entry_unless_an_editor_held_it(db, login, anon):
    rows = [
        {"key": "neighbor.new", "kind": "neighbor", "visibility": "held", "name": {"eng": "New"}},
        {"key": "neighbor.old", "kind": "neighbor", "visibility": "public", "name": {"eng": "Old"}},
    ]
    import_data(db, {"format": 1, "entities": rows})
    db.commit()
    held = login("editor").post(
        "/api/editor/entities/neighbor.old/visibility", json={"visibility": "held"}
    )
    assert held.status_code == 200
    public = [{**row, "visibility": "public"} for row in rows]
    report = import_data(db, {"format": 1, "entities": public})
    db.commit()
    assert report.visibility_changes == ["neighbor.new: held -> public"]
    assert anon.get("/api/neighbor/new").status_code == 200
    assert anon.get("/api/neighbor/old").status_code == 404
    again = import_data(db, {"format": 1, "entities": rows})
    db.commit()
    assert again.visibility_changes == []
    assert anon.get("/api/neighbor/new").status_code == 200


def test_import_can_mark_an_entity_dormant(db, seeded, anon):
    data = sample()
    next(e for e in data["entities"] if e.get("key") == "crop.moon-melon")["visibility"] = "dormant"
    import_data(db, data)
    db.commit()
    assert anon.get("/api/crop/moon-melon").status_code == 404
    assert anon.get("/api/crop").json() == []


def test_a_lifted_dormant_entity_without_a_name_waits_in_the_naming_queue(db):
    row = {"gameId": "40001_item_x", "kind": "forage", "visibility": "dormant", "game": {}}
    import_data(db, {"format": 1, "entities": [row]})
    report = import_data(db, {"format": 1, "entities": [{**row, "visibility": "unnamed"}]})
    db.commit()
    assert report.visibility_changes == ["40001_item_x: dormant -> unnamed"]
    assert db.scalars(select(Entity)).one().visibility == "unnamed"


@pytest.mark.parametrize(
    "row",
    [
        {"kind": "critter", "visibility": "unnamed"},
        {"key": "x.y", "kind": "dragon"},
        {"key": "x.y", "kind": "critter", "visibility": "secret"},
        {"key": "x.y", "kind": "critter", "visibility": "public"},
        {"key": "x.y", "kind": "critter", "visibility": "unnamed", "name": {"eng": "Named"}},
        {"key": "x.y", "kind": "critter", "game": {"sellPrice": "cheap"}},
        {"key": "x.y", "kind": "critter", "game": {"sellPrice": {"game": 1, "value": 1}}},
        {"key": "x.y", "kind": "critter", "override": {"category": "fish"}},
        {"key": "bad key!", "kind": "critter"},
    ],
)
def test_invalid_rows_are_refused_and_nothing_is_written(db, row):
    good = {"key": "crop.ok", "kind": "crop", "visibility": "unnamed", "game": {}}
    with pytest.raises(ImportError_):
        import_data(db, {"format": 1, "entities": [good, row]})
    db.rollback()
    assert count(db, Entity) == 0


def test_exported_frontend_fixtures_import_cleanly_and_leak_nothing(db, anon):
    path = Path(__file__).parent.parent / "seed" / "fixtures.json"
    if not path.exists():
        pytest.skip("run `npm run export:fixtures` in frontend/ first")
    data = json.loads(path.read_text(encoding="utf-8"))
    report = import_data(db, data)
    db.commit()
    assert report.created == len(data["entities"])
    again = import_data(db, data)
    db.commit()
    assert (again.created, again.updated) == (0, 0)
    kinds = ["neighbor", "critter", "crop", "forage", "furniture", "recipe", "planetoid"]
    counts = {kind: len(anon.get(f"/api/{kind}").json()) for kind in kinds}
    assert counts == {
        "neighbor": 12,
        "critter": 18,
        "crop": 8,
        "forage": 8,
        "furniture": 12,
        "recipe": 10,
        "planetoid": 6,
    }
    assert len(anon.get("/api/updates").json()) == 8
    urls = [f"/api/{kind}" for kind in kinds] + [
        "/api/slugs",
        "/api/updates",
        "/api/search?q=void&limit=20",
        "/api/search?q=nebula&limit=20",
        "/api/planetoid/planetoid.pearl-shoal/backlinks",
        "/api/entities?ids=critter.void-ray,furniture.nebula-throne",
    ]
    for url in urls:
        body = anon.get(url).json()
        text = json.dumps(body["groups"] if "search" in url else body, ensure_ascii=False)
        for marker in ["void-ray", "Void Ray", "nebula-throne", "Nebula Throne"]:
            assert marker not in text, (marker, url)


def test_a_guide_imports_with_a_long_body(db, anon):
    body = "## Basics " + "A long answer. " * 1000
    row = {
        "key": "guide.long",
        "kind": "guide",
        "visibility": "public",
        "name": {"eng": "Long Guide"},
        "notes": {"eng": body},
        "game": {"category": "basics"},
    }
    import_data(db, {"format": 1, "entities": [row]})
    db.commit()
    assert len(anon.get("/api/guide/long-guide").json()["notes"]["eng"]) > 4000
    too_long = {**row, "key": "guide.huge", "notes": {"eng": "x" * 100_001}}
    with pytest.raises(ImportError_):
        import_data(db, {"format": 1, "entities": [too_long]})


def test_import_refreshes_a_guide_until_a_person_edits_it(db, login, anon):
    row = {
        "key": "guide.tips",
        "kind": "guide",
        "visibility": "public",
        "name": {"eng": "Tips"},
        "notes": {"eng": "First."},
        "game": {"category": "other"},
    }
    import_data(db, {"format": 1, "entities": [row]})
    import_data(db, {"format": 1, "entities": [{**row, "notes": {"eng": "Second."}}]})
    db.commit()
    assert anon.get("/api/guide/tips").json()["notes"]["eng"] == "Second."
    edited = login("editor").post(
        "/api/editor/entities/guide.tips/edits", json={"notes": {"eng": "By a person."}}
    )
    assert edited.status_code == 201
    import_data(db, {"format": 1, "entities": [{**row, "notes": {"eng": "Third."}}]})
    db.commit()
    assert anon.get("/api/guide/tips").json()["notes"]["eng"] == "By a person."


def test_import_fills_in_a_description_and_never_empties_one(db, anon):
    row = {
        "key": "neighbor.9001",
        "kind": "neighbor",
        "visibility": "public",
        "name": {"eng": "Pemberly"},
        "game": {},
    }
    import_data(db, {"format": 1, "entities": [row]})
    import_data(db, {"format": 1, "entities": [{**row, "description": {"eng": "Runs the shop."}}]})
    db.commit()
    assert anon.get("/api/neighbor/pemberly").json()["description"]["eng"] == "Runs the shop."
    import_data(db, {"format": 1, "entities": [row]})
    db.commit()
    assert anon.get("/api/neighbor/pemberly").json()["description"]["eng"] == "Runs the shop."


def test_an_extra_row_may_carry_an_https_link():
    row = {"label": {"eng": "Source"}, "value": {"eng": "Official post"}}
    link = "https://example.com/post"
    assert validate_value("critter", "extra", [row]) == [row]
    assert validate_value("critter", "extra", [{**row, "href": link}]) == [{**row, "href": link}]
    for bad in ("http://example.com", "javascript:alert(1)", "https://x.test/" + "a" * 300, 5, ""):
        with pytest.raises(FieldError):
            validate_value("critter", "extra", [{**row, "href": bad}])


def test_import_takes_every_game_locale_and_machine_translation_markers(db, anon):
    row = {
        "key": "critter.frost-moth",
        "kind": "critter",
        "visibility": "public",
        "name": {"eng": "Frost Moth", "fra": "Papillon de givre", "kor": "서리 나방"},
        "description": {"eng": "A pale moth.", "deu": "Ein blasser Falter."},
        "game": {"category": "bug", "machine": ["description.deu"]},
    }
    table = {
        "title": {"eng": "Moths", "ita": "Falene"},
        "machine": ["ita"],
        "sections": [{"id": "all", "title": {"eng": "All"}, "columns": [], "rows": [{}]}],
    }
    import_data(db, {"format": 1, "entities": [row], "datasets": {"moths": table}})
    db.commit()
    moth = anon.get("/api/critter/frost-moth").json()
    assert moth["name"] == row["name"] and moth["description"] == row["description"]
    assert db.scalar(select(Entity).where(Entity.key == row["key"])).game["machine"] == [
        "description.deu"
    ]
    assert anon.get("/api/datasets/moths").json()["machine"] == ["ita"]
    with pytest.raises(ImportError_):
        import_data(db, {"format": 1, "entities": [{**row, "name": {"eng": "x", "xyz": "y"}}]})


def test_reimport_adds_languages_an_entry_lacks_and_replaces_nothing(db, seeded, login, anon):
    login("editor").post(
        "/api/editor/entities/critter.starlit-koi/edits",
        json={"name": {"jpn": "ほしぞらゴイ"}},
    )
    data = sample()
    koi = next(e for e in data["entities"] if e.get("key") == "critter.starlit-koi")
    koi["name"] = {"eng": "Renamed", "jpn": "べつのなまえ", "fra": "Koï étoilé"}
    koi["notes"] = {"fra": "Une note."}
    unnamed = next(e for e in data["entities"] if e.get("gameId") == UNNAMED_KEY)
    unnamed["name"] = {"fra": "Sans nom"}
    import_data(db, data)
    db.commit()

    name = anon.get("/api/critter/starlit-koi").json()["name"]
    assert (name["eng"], name["jpn"], name["fra"]) == ("Starlit Koi", "ほしぞらゴイ", "Koï étoilé")
    assert anon.get("/api/critter/starlit-koi").json()["notes"]["fra"] == "Une note."
    hidden = db.scalars(select(Entity).where(Entity.game_id == UNNAMED_KEY)).one()
    assert hidden.name == {}

    again = import_data(db, data)
    db.commit()
    assert again.updated == 0


def test_the_site_written_guides_import_cleanly_and_twice(db, anon):
    path = Path(__file__).parent.parent / "seed" / "guides.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    first = import_data(db, data)
    db.commit()
    assert first.created == len(data["entities"]) >= 1
    again = import_data(db, data)
    db.commit()
    assert (again.created, again.updated) == (0, 0)
    for row in data["entities"]:
        assert row["kind"] == "guide" and "catalogNo" not in row
        page = anon.get(f"/api/guide/{row['slug']}")
        if row["visibility"] == "dormant":
            assert page.status_code == 404, row["slug"]
            continue
        assert row["visibility"] == "public"
        assert page.status_code == 200, row["slug"]
        body = page.json()
        assert body["name"]["eng"] == row["name"]["eng"]
        notes = row["notes"]["eng"]
        assert only_internal_links(notes) and pictures_are_ours(notes)


def test_the_site_written_characters_import_and_link_both_ways(db, seeded, anon):
    path = Path(__file__).parent.parent / "seed" / "characters.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    row = data["entities"][0]
    partner = row["game"]["partner"]["id"]
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                {
                    "key": partner,
                    "gameId": partner.replace(".", ":"),
                    "kind": "neighbor",
                    "visibility": "public",
                    "slug": "trixie",
                    "name": {"eng": "Trixie"},
                    "game": {"pronouns": "she"},
                },
                {
                    "key": row["key"],
                    "gameId": row["gameId"],
                    "kind": "neighbor",
                    "visibility": "held",
                    "name": {"eng": "Kookoo"},
                    "game": {"itemId": 501},
                },
            ],
        },
    )
    db.commit()
    assert anon.get("/api/neighbor/kookoo").status_code == 404
    first = import_data(db, data)
    db.commit()
    assert (first.created, first.updated) == (0, 1)
    again = import_data(db, data)
    db.commit()
    assert (again.created, again.updated) == (0, 0)

    page = anon.get("/api/neighbor/kookoo").json()
    assert page["name"]["jpn"] == "コッコ" and len(page["name"]) == 15
    assert len(page["description"]) == 15 and page["icon"] == "/art/kookoo.svg"
    assert page["partner"] == {"kind": "neighbor", "id": partner}
    notes = page["notes"]["eng"]
    assert "(/neighbors/trixie)" in notes and "http" not in notes
    assert notes.count("](") == notes.count("](/")

    def linked(key):
        groups = anon.get(f"/api/neighbor/{key}/backlinks").json()
        return {
            group["relation"]: [entity["slug"] for entity in group["entities"]] for group in groups
        }

    assert linked(partner)["worksWith"] == ["kookoo"]
    assert linked(row["key"])["worksWith"] == ["trixie"]
    assert "worksWith" not in linked("neighbor.mochi")
    found = anon.get("/api/search", params={"q": "kookoo"}).json()
    assert found["total"] >= 1 and '"slug": "kookoo"' in json.dumps(found)


def _renamed(key: str, english: str, french: str) -> dict:
    return {
        "format": 1,
        "entities": [
            {
                "key": key,
                "kind": "furniture",
                "visibility": "public",
                "name": {"eng": english, "fra": french},
            }
        ],
    }


def test_names_are_replaced_only_when_asked_and_the_old_address_still_leads_there(db, anon):
    import_data(db, _renamed("furniture.9001", "Woodland Shutters", "Volets"))
    db.commit()
    kept = import_data(db, _renamed("furniture.9001", "Woodland Blinds", "Stores"))
    db.commit()
    entity = db.scalar(select(Entity).where(Entity.key == "furniture.9001"))
    assert kept.updated == 0 and entity.name == {"eng": "Woodland Shutters", "fra": "Volets"}
    asked = import_data(
        db, _renamed("furniture.9001", "Woodland Blinds", "Stores"), refresh_names=True
    )
    db.commit()
    db.refresh(entity)
    assert asked.updated == 1 and entity.name == {"eng": "Woodland Blinds", "fra": "Stores"}
    assert entity.slug == "woodland-shutters"
    assert db.scalar(select(SlugHistory.slug).where(SlugHistory.entity_id == entity.id)) is None
    kept_address = anon.get("/v1/furniture/woodland-shutters", follow_redirects=False)
    assert kept_address.status_code == 200
    assert kept_address.json()["name"]["eng"] == "Woodland Blinds"


def test_a_name_a_person_edited_is_never_replaced(db, login):
    import_data(db, _renamed("furniture.9002", "Plain Stool", "Tabouret"))
    db.commit()
    edited = login("editor").post(
        "/api/editor/entities/furniture.9002/edits", json={"name": {"eng": "Sturdy Stool"}}
    )
    assert edited.status_code == 201
    entity = db.scalar(select(Entity).where(Entity.key == "furniture.9002"))
    import_data(
        db, _renamed("furniture.9002", "Simple Stool", "Tabouret simple"), refresh_names=True
    )
    db.commit()
    db.refresh(entity)
    assert entity.name["eng"] == "Sturdy Stool"


def test_a_forage_entry_takes_one_of_the_book_tabs_as_its_sub_category():
    for tab in ("flowers", "wild", "forageables", "materials"):
        assert validate_value("forage", "subCategory", tab) == tab
    for bad in ("Flowers", "crops", "", 3):
        with pytest.raises(FieldError):
            validate_value("forage", "subCategory", bad)


def test_every_seed_guide_has_a_slug_and_real_english_text():
    path = Path(__file__).parent.parent / "seed" / "guides.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    slugs = [row.get("slug") for row in data["entities"]]
    assert all(isinstance(slug, str) and slug for slug in slugs)
    assert len(set(slugs)) == len(slugs)
    for row in data["entities"]:
        assert len(row["name"]["eng"]) >= 5, row["slug"]
        assert len(row["description"]["eng"]) >= 50, row["slug"]
        assert len(row["notes"]["eng"]) >= 1500, row["slug"]
