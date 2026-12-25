from datetime import UTC, datetime

from sqlalchemy import update

from app.models import Entity, Revision
from app.services.importer import import_data

KEY = "guide.lastmod-sample"
OLD = datetime(2026, 1, 2, 3, 4, tzinfo=UTC)


def guide(**changes):
    row = {
        "key": KEY,
        "kind": "guide",
        "catalogNo": 900,
        "name": {"eng": "Lastmod Sample"},
        "description": {"eng": "A short summary."},
        "notes": {"eng": "## One\n\nThe body."},
        "visibility": "public",
        "game": {"category": "money"},
        **changes,
    }
    return {"format": 1, "entities": [row]}


def load(db, **changes):
    report = import_data(db, guide(**changes))
    db.commit()
    return report


def times(anon):
    shown = anon.get("/api/guide/lastmod-sample").json()
    return shown["contentUpdatedAt"], shown["updatedAt"]


def backdate(db):
    db.execute(update(Revision).values(reviewed_at=OLD))
    db.execute(update(Entity).where(Entity.key == KEY).values(created_at=OLD, updated_at=OLD))
    db.commit()
    db.expire_all()


def test_an_unchanged_import_moves_neither_time(anon, db, seeded):
    load(db)
    backdate(db)
    assert load(db).unchanged == 1
    assert times(anon) == (OLD.isoformat(), OLD.isoformat())


def test_a_translation_moves_the_row_but_not_the_content_time(anon, db, seeded):
    load(db)
    backdate(db)
    assert load(db, notes={"eng": "## One\n\nThe body.", "fra": "Le texte."}).updated == 1
    content, row = times(anon)
    assert content == OLD.isoformat()
    assert row > OLD.isoformat()


def test_new_english_text_moves_the_content_time(anon, db, seeded):
    load(db)
    backdate(db)
    assert load(db, notes={"eng": "## One\n\nA new body."}).updated == 1
    assert times(anon)[0] > OLD.isoformat()
