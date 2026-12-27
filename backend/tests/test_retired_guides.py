import json
from pathlib import Path

from app.services.importer import import_data

SEED = Path(__file__).parent.parent / "seed" / "guides.json"


def guide(slug, name, visibility="public"):
    return {
        "key": f"guide.{slug}",
        "kind": "guide",
        "visibility": visibility,
        "slug": slug,
        "name": {"eng": name},
        "description": {"eng": "A short blurb about gifts."},
        "notes": {"eng": "Giving every Neighbor a lantern gift daily."},
    }


def retire_by_seed(db):
    import_data(db, {"format": 1, "entities": [guide("neighbor-gift-strategy", "Lantern Gifts")]})
    db.commit()
    import_data(db, json.loads(SEED.read_text(encoding="utf-8")))
    db.commit()


def test_the_seed_retires_the_merged_guide_and_keeps_it_retired(anon, db):
    retire_by_seed(db)
    import_data(db, json.loads(SEED.read_text(encoding="utf-8")))
    db.commit()
    assert anon.get("/v1/guide/neighbor-gift-strategy").status_code == 404
    assert "guide.neighbor-gift-strategy" not in public_guide_keys(anon)
    exported = [row["id"] for row in anon.get("/v1/export").json()["guide"]]
    assert "guide.neighbor-gift-strategy" not in exported
    found = anon.get("/v1/search", params={"q": "Lantern Gifts"}).text
    assert "/guides/neighbor-gift-strategy" not in found
    assert '"neighbor-gift-strategy"' not in anon.get("/v1/search-index").text


def public_guide_keys(anon):
    return [row["id"] for row in anon.get("/v1/guide").json()]


def test_importing_the_real_file_retires_a_public_guide(anon, db):
    import_data(db, {"format": 1, "entities": [guide("neighbor-gift-strategy", "Lantern Gifts")]})
    db.commit()
    assert "guide.neighbor-gift-strategy" in public_guide_keys(anon)
    import_data(db, json.loads(SEED.read_text(encoding="utf-8")))
    db.commit()
    assert "guide.neighbor-gift-strategy" not in public_guide_keys(anon)
    assert "guide.neighbor-gift-strategy" not in [
        row["id"] for row in anon.get("/v1/export").json()["guide"]
    ]


def test_a_fresh_database_never_shows_the_retired_guide(anon, db):
    import_data(db, json.loads(SEED.read_text(encoding="utf-8")))
    db.commit()
    assert anon.get("/v1/guide/neighbor-gift-strategy").status_code == 404
    assert "neighbor-gift-strategy" not in [row["slug"] for row in anon.get("/v1/guide").json()]


def test_a_retired_guide_comes_back_only_when_an_import_says_public(anon, db):
    retire_by_seed(db)
    import_data(db, {"format": 1, "entities": [guide("neighbor-gift-strategy", "Lantern Gifts")]})
    db.commit()
    assert "guide.neighbor-gift-strategy" in [row["id"] for row in anon.get("/v1/guide").json()]


def seeded_row(key):
    rows = json.loads(SEED.read_text(encoding="utf-8"))["entities"]
    return next(row for row in rows if row["key"] == key)


def newer(key, text):
    row = dict(seeded_row(key))
    return {"format": 1, "entities": [{**row, "notes": {"eng": text}}]}


def notes_of(anon, slug):
    return anon.get(f"/v1/guide/{slug}").json()["notes"]["eng"]


def test_a_plain_seed_import_overwrites_newer_text_and_is_not_protected(anon, db):
    from sqlalchemy import select

    from app.models import Revision

    key = "guide.how-to-make-dough-fast"
    import_data(db, json.loads(SEED.read_text(encoding="utf-8")))
    import_data(db, newer(key, "Fresh wording from a release import."))
    db.commit()
    assert notes_of(anon, "how-to-make-dough-fast") == "Fresh wording from a release import."
    import_data(db, json.loads(SEED.read_text(encoding="utf-8")))
    db.commit()
    assert notes_of(anon, "how-to-make-dough-fast") == seeded_row(key)["notes"]["eng"].strip()
    authors = {row.author_id for row in db.scalars(select(Revision)).all()}
    assert authors == {None}


def test_a_create_only_seed_import_keeps_newer_text_and_retired_guides(
    anon, db, monkeypatch, tmp_path
):
    from app import cli
    from app import db as database

    key = "guide.how-to-make-dough-fast"
    retire_by_seed(db)
    assert "guide.neighbor-gift-strategy" not in public_guide_keys(anon)
    import_data(db, newer(key, "Fresh wording from a release import."))
    db.commit()
    monkeypatch.setattr(database, "SessionLocal", lambda: db)
    assert cli.main(["import-data", "--create-only", str(SEED)]) == 0
    assert notes_of(anon, "how-to-make-dough-fast") == "Fresh wording from a release import."
    assert "guide.neighbor-gift-strategy" not in public_guide_keys(anon)


def test_a_create_only_seed_import_still_fills_a_fresh_database(anon, db, monkeypatch):
    from app import cli
    from app import db as database

    monkeypatch.setattr(database, "SessionLocal", lambda: db)
    assert cli.main(["import-data", "--create-only", str(SEED)]) == 0
    public = [
        row
        for row in json.loads(SEED.read_text(encoding="utf-8"))["entities"]
        if row["visibility"] == "public"
    ]
    assert {row["slug"] for row in public} <= {row["slug"] for row in anon.get("/v1/guide").json()}
    assert anon.get("/v1/guide/neighbor-gift-strategy").status_code == 404


def test_a_create_only_seed_import_keeps_tables_changed_since(db, monkeypatch):
    from app import cli
    from app import db as database
    from app.models import Dataset

    import_data(db, json.loads(SEED.read_text(encoding="utf-8")))
    newer_table = {"title": {"eng": "Redeem Codes"}, "sections": []}
    import_data(db, {"format": 1, "datasets": {"redeem-codes": newer_table}})
    db.commit()
    monkeypatch.setattr(database, "SessionLocal", lambda: db)
    assert cli.main(["import-data", "--create-only", str(SEED)]) == 0
    assert db.get(Dataset, "redeem-codes").data == newer_table
