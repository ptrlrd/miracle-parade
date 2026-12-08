from sqlalchemy import select

from app.models import Dataset, Entity

CDN = "https://cdn.example.com/icons"


def add_icon_table(db):
    db.add(
        Dataset(
            key="icons",
            data={
                "title": {"eng": "Icons"},
                "sections": [
                    {
                        "id": "currency",
                        "title": {"eng": "Currencies"},
                        "columns": [],
                        "rows": [
                            {
                                "id": "dough",
                                "name": {"eng": "Dough", "jpn": "ドウ"},
                                "icon": f"{CDN}/currency/dough.webp",
                                "full": f"{CDN}/currency/dough.png",
                            },
                            {"id": "broken", "name": {"eng": "No picture"}},
                        ],
                    },
                    {
                        "id": "ui",
                        "title": {"eng": "Interface"},
                        "columns": [],
                        "rows": [
                            {"id": "star", "name": {"eng": "Star"}, "icon": f"{CDN}/ui/star.webp"}
                        ],
                    },
                ],
            },
        )
    )
    db.commit()


def test_icon_index_lists_entry_and_extra_icons(anon, db, seeded):
    koi = db.scalar(select(Entity).where(Entity.slug == "starlit-koi"))
    hidden = db.scalar(select(Entity).where(Entity.slug == "void-ray"))
    koi.icon = f"{CDN}/koi_s.webp"
    hidden.icon = f"{CDN}/void_s.webp"
    add_icon_table(db)

    icons = anon.get("/v1/icons").json()
    by_id = {icon["id"]: icon for icon in icons}
    shown = next(icon for icon in icons if icon.get("page", {}).get("slug") == "starlit-koi")
    assert shown["group"] == "critter"
    assert shown["url"] == f"{CDN}/koi_s.webp"
    assert shown["full"] == f"{CDN}/full/koi_s.png"
    assert not any(icon.get("page", {}).get("slug") == "void-ray" for icon in icons)
    assert by_id["currency.dough"] == {
        "id": "currency.dough",
        "group": "currency",
        "name": "Dough",
        "url": f"{CDN}/currency/dough.webp",
        "full": f"{CDN}/currency/dough.png",
    }
    assert "full" not in by_id["ui.star"]
    assert "currency.broken" not in by_id


def test_icon_index_filters_by_group_and_language(anon, db, seeded):
    add_icon_table(db)
    currency = anon.get("/v1/icons?group=currency&lang=jpn").json()
    assert [icon["name"] for icon in currency] == ["ドウ"]
    assert anon.get("/v1/icons?group=nothing").json() == []


def test_icon_index_works_without_the_extra_table(anon, seeded):
    assert anon.get("/v1/icons?group=currency").json() == []
    assert anon.get("/v1/icons").status_code == 200


def test_icon_index_merges_a_table_row_into_the_entry_with_the_same_picture(anon, db, seeded):
    koi = db.scalar(select(Entity).where(Entity.slug == "starlit-koi"))
    koi.icon = f"{CDN}/currency/dough.webp"
    add_icon_table(db)

    icons = anon.get("/v1/icons").json()
    same = [icon for icon in icons if icon["url"] == f"{CDN}/currency/dough.webp"]
    assert [icon["id"] for icon in same] == [koi.key]
    assert same[0]["full"] == f"{CDN}/currency/dough.png"
