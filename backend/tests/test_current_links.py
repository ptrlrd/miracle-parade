from app.models import Dataset, Entity
from app.services.table_paths import with_current_links


def test_old_table_addresses_become_the_pages_that_replaced_them():
    assert with_current_links("/data/shops") == "/shops"
    assert with_current_links("https://miracleparade.com/data/neighbor-keepsakes") == (
        "https://miracleparade.com/neighbors#keepsakes"
    )
    assert with_current_links("/jpn/data/hair-dye") == "/jpn/tools/flower-breeding#hair-dye"
    assert with_current_links("/data/shops#glenn-offers") == "/shops/glenns-goods#glenn-offers"
    assert with_current_links("/data") == "/systems"
    assert with_current_links("[a](/data/cooking) and [b](/data/crop-rules).") == (
        "[a](/recipes) and [b](/greennote#grades)."
    )


def test_addresses_that_only_look_like_tables_stay():
    for text in ("https://api.miracleparade.com/data/shops", "/v1/datasets/shops", "/database"):
        assert with_current_links(text) == text


def test_the_api_links_entries_and_changes_to_current_pages(anon, db, seeded):
    entity = db.query(Entity).filter(Entity.key == "critter.starlit-koi").one()
    entity.game = {
        **entity.game,
        "extra": [
            {
                "label": {"eng": "Sold at"},
                "value": {"eng": "Shops"},
                "href": "https://miracleparade.com/data/shops",
            }
        ],
    }
    entity.notes = {"eng": "See [the table](/data/creature-sizes)."}
    db.add(
        Dataset(
            key="site-changes",
            data=[
                {"date": "2026-12-01", "title": {"eng": "Sizes"}, "href": "/data/creature-sizes"}
            ],
        )
    )
    db.commit()
    served = anon.get("/v1/critter/starlit-koi").json()
    assert served["extra"][0]["href"] == "https://miracleparade.com/shops"
    assert served["notes"]["eng"] == "See [the table](/gallery#creature-sizes)."
    changes = anon.get("/v1/datasets/site-changes").json()
    assert changes[0]["href"] == "/gallery#creature-sizes"
