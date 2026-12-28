import pytest
from sqlalchemy import select

from app.models import Entity
from app.services.importer import ImportError_, import_data

SOURCE = {
    "type": "shop",
    "label": {"eng": "Glenn's Goods"},
    "price": 320,
    "currency": {"eng": "Dough"},
}


def base_rows():
    return {
        "format": 1,
        "entities": [
            {
                "key": "clothing.61474",
                "gameId": "clothing:61474",
                "kind": "clothing",
                "visibility": "public",
                "name": {"eng": "Unfallen Rain Top"},
                "game": {"category": "top", "sellPrice": 10},
            },
            {
                "key": "furniture.1128",
                "gameId": "furniture:1128",
                "kind": "furniture",
                "visibility": "public",
                "name": {"eng": "Fabricart Stool"},
                "game": {"category": "basic", "size": {"w": 1, "h": 1}},
            },
            {
                "key": "neighbor.1019",
                "gameId": "neighbor:1019",
                "kind": "neighbor",
                "visibility": "public",
                "name": {"eng": "Heyu"},
                "game": {"lovedGifts": []},
            },
            {
                "key": "furniture-set.floradise",
                "kind": "furniture-set",
                "visibility": "public",
                "name": {"eng": "Floradise"},
                "game": {"pieces": []},
            },
        ],
    }


def info_rows():
    return {
        "format": 1,
        "datasets": {
            "tags": {
                "tags": {
                    "color:gray": {"family": "color", "name": {"eng": "Gray", "fra": "Gris"}},
                    "clothing:top": {"family": "clothing", "name": {"eng": "Top"}},
                }
            }
        },
        "facts": [
            {
                "key": "clothing.61474",
                "kind": "clothing",
                "description": {"eng": "Top from the Unfallen Rain outfit."},
                "game": {
                    "flavor": {"eng": "Pitter-patter, drip-drop."},
                    "slot": "clothing:top",
                    "colors": ["color:gray"],
                    "sources": [SOURCE],
                },
            },
            {
                "key": "furniture.1128",
                "kind": "furniture",
                "game": {
                    "footprint": {"w": 1.5, "h": 1},
                    "sizeTag": "1.5x1",
                    "colors": ["color:gray"],
                },
            },
            {
                "key": "neighbor.1019",
                "kind": "neighbor",
                "game": {
                    "likedTags": ["color:gray"],
                    "dislikedTags": ["clothing:top"],
                    "giftProfile": "known",
                },
            },
            {
                "key": "furniture-set.floradise",
                "kind": "furniture-set",
                "description": {"eng": "A haven brimming with life."},
                "game": {"sources": [SOURCE]},
            },
            {"key": "clothing.99999", "kind": "clothing", "game": {"colors": ["color:gray"]}},
        ],
    }


@pytest.fixture()
def loaded(db):
    import_data(db, base_rows())
    report = import_data(db, info_rows())
    db.commit()
    return report


def test_facts_merge_into_the_game_layer_and_skip_unknown_entries(db, loaded):
    assert (loaded.facts_updated, loaded.facts_unchanged, loaded.facts_missing) == (4, 0, 1)
    clothing = db.scalars(select(Entity).where(Entity.key == "clothing.61474")).one()
    assert clothing.game["category"] == "top"
    assert clothing.game["slot"] == "clothing:top"
    assert clothing.game["sources"] == [SOURCE]
    assert clothing.description == {"eng": "Top from the Unfallen Rain outfit."}
    assert db.scalars(select(Entity).where(Entity.key == "clothing.99999")).first() is None


def test_importing_the_facts_again_changes_nothing(db, loaded):
    again = import_data(db, info_rows())
    assert (again.facts_updated, again.facts_unchanged, again.facts_missing) == (0, 4, 1)
    assert again.datasets == 0


def test_a_later_full_import_keeps_the_info_fields(db, loaded):
    import_data(db, base_rows())
    db.commit()
    clothing = db.scalars(select(Entity).where(Entity.key == "clothing.61474")).one()
    assert clothing.game["colors"] == ["color:gray"]
    assert clothing.game["flavor"] == {"eng": "Pitter-patter, drip-drop."}


def test_an_editor_override_and_description_survive_a_reimport(db, loaded, login, anon):
    senior = login("editor")
    edit = senior.post(
        "/api/editor/entities/clothing.61474/edits",
        json={
            "description": {"eng": "Our own words."},
            "override": {"flavor": {"eng": "A better line."}},
        },
    )
    assert edit.status_code == 201, edit.text
    import_data(db, info_rows())
    db.commit()
    clothing = anon.get("/v1/clothing/unfallen-rain-top").json()
    assert clothing["description"]["eng"] == "Our own words."
    assert clothing["flavor"] == {
        "game": {"eng": "Pitter-patter, drip-drop."},
        "override": {"eng": "A better line."},
        "value": {"eng": "A better line."},
    }


@pytest.mark.parametrize(
    "game",
    [
        {"colors": ["White"]},
        {"colors": "color:white"},
        {"sources": [{"type": "shop"}]},
        {"footprint": {"w": 0, "h": 1}},
        {"unknownField": 1},
    ],
)
def test_bad_facts_are_refused_before_anything_is_written(db, game):
    import_data(db, base_rows())
    bad = {"format": 1, "facts": [{"key": "furniture.1128", "kind": "furniture", "game": game}]}
    with pytest.raises(ImportError_):
        import_data(db, bad)


def test_public_payload_carries_the_new_fields(anon, db, loaded):
    clothing = anon.get("/v1/clothing/unfallen-rain-top").json()
    assert clothing["slot"]["value"] == "clothing:top"
    assert clothing["colors"]["value"] == ["color:gray"]
    assert clothing["flavor"]["value"] == {"eng": "Pitter-patter, drip-drop."}
    assert clothing["sources"]["value"] == [SOURCE]
    stool = anon.get("/v1/furniture/fabricart-stool").json()
    assert stool["footprint"]["value"] == {"w": 1.5, "h": 1}
    assert stool["size"]["value"] == {"w": 1, "h": 1}
    heyu = anon.get("/v1/neighbor/heyu").json()
    assert heyu["likedTags"]["value"] == ["color:gray"]
    assert heyu["giftProfile"]["value"] == "known"
    sets = anon.get("/v1/furniture-set/floradise").json()
    assert sets["description"] == {"eng": "A haven brimming with life."}
    assert sets["sources"]["value"] == [SOURCE]


def test_tags_are_listed_with_their_names(anon, loaded):
    tags = anon.get("/v1/tags").json()
    assert [tag["id"] for tag in tags] == ["clothing:top", "color:gray"]
    gray = tags[1]
    assert gray["family"] == "color"
    assert gray["name"] == {"eng": "Gray", "fra": "Gris"}
    only = anon.get("/v1/tags", params={"langs": "fra"}).json()
    assert only[1]["name"] == {"fra": "Gris", "eng": "Gray"}


def test_tags_are_empty_before_any_import(anon, db):
    assert anon.get("/v1/tags").json() == []


def vignette_table():
    row = {"name": {"eng": "Picnic Meadow"}, "stars": 1, "status": "live"}
    held = {"name": {"eng": "Transit Stop"}, "stars": 2, "status": "testMarked"}
    return {
        "title": {"eng": "Vignettes"},
        "sections": [
            {
                "id": "more",
                "title": {"eng": "More"},
                "columns": [{"key": "name", "type": "text", "label": {"eng": "Vignette"}}],
                "rows": [row, held],
            }
        ],
    }


def test_test_marked_vignettes_are_not_served(anon, db):
    import_data(
        db,
        {
            "format": 1,
            "datasets": {
                "vignettes": vignette_table(),
                "vignettes-held": {"held": [{"name": {"eng": "Transit Stop"}}]},
            },
        },
    )
    db.commit()
    served = anon.get("/v1/datasets/vignettes").json()
    names = [row["name"]["eng"] for row in served["sections"][0]["rows"]]
    assert names == ["Picnic Meadow"]
    assert "Transit Stop" not in anon.get("/v1/export").text
    assert anon.get("/v1/datasets/vignettes-held").status_code == 404
    listed = {table["key"]: table["rows"] for table in anon.get("/v1/datasets").json()}
    assert listed["vignettes"] == 1
    assert "vignettes-held" not in listed


def test_private_datasets_shaped_like_tables_are_not_served_anywhere(anon, db):
    secret = {
        "title": {"eng": "Hidden Ledger"},
        "sections": [
            {
                "id": "rows",
                "title": {"eng": "Rows"},
                "columns": [{"key": "name", "type": "text", "label": {"eng": "Name"}}],
                "rows": [{"name": {"eng": "Zorblax Secret"}}],
            }
        ],
    }
    import_data(
        db, {"format": 1, "datasets": {"news-sync": secret, "visible-ledger": vignette_table()}}
    )
    db.commit()
    assert anon.get("/v1/datasets/news-sync").status_code == 404
    listed = {table["key"] for table in anon.get("/v1/datasets").json()}
    assert "news-sync" not in listed and "visible-ledger" in listed
    assert anon.get("/v1/search", params={"q": "Zorblax"}).json()["total"] == 0
    assert "Zorblax" not in anon.get("/v1/export").text


def test_a_full_import_does_not_undo_the_game_gift_lists(db, loaded):
    rows = base_rows()
    rows["entities"][2]["game"] = {"lovedGifts": [{"kind": "furniture", "id": "furniture.1128"}]}
    again = import_data(db, rows)
    db.commit()
    heyu = db.scalars(select(Entity).where(Entity.key == "neighbor.1019")).one()
    assert heyu.game["likedTags"] == ["color:gray"]
    assert again.updated == 0


def test_retrieval_text_carries_no_ids_or_flags(anon, db, loaded):
    import_data(
        db,
        {
            "format": 1,
            "datasets": {
                "vignettes": {
                    "title": {"eng": "Vignettes"},
                    "sections": [
                        {
                            "id": "more",
                            "title": {"eng": "More"},
                            "columns": [{"key": "name", "type": "text", "label": {"eng": "Name"}}],
                            "rows": [
                                {
                                    "name": {"eng": "Picnic Meadow"},
                                    "image": "https://cdn.example/icons/vignettes/v.webp",
                                    "status": "live",
                                }
                            ],
                        }
                    ],
                }
            },
        },
    )
    db.commit()
    found = anon.get("/v1/retrieve", params={"q": "Unfallen Rain Top"}).json()
    text = " ".join(chunk["text"] for chunk in found["chunks"])
    assert "Unfallen Rain Top" in text or found["chunks"] == []
    assert "color:" not in text
    assert "clothing:top" not in text
    table = anon.get("/v1/retrieve", params={"q": "Picnic Meadow"}).json()
    ttext = " ".join(chunk["text"] for chunk in table["chunks"])
    assert "http" not in ttext
    assert "status" not in ttext.lower()


def house_request():
    piece = {"kind": "furniture", "id": "furniture.1128"}
    return {
        "questName": {"eng": "Heyu's Decoration Quest"},
        "buy": {"entity": piece, "price": 300},
        "craft": {"entity": piece},
        "category": {
            "kind": "potted",
            "prepare": {"eng": "Prepare a 1x1 potted plant"},
            "qualifying": [piece],
        },
        "confidence": "conflict",
        "note": "The game's text and data disagree.",
    }


def test_a_house_request_is_stored_and_served(anon, db, loaded):
    rows = {
        "format": 1,
        "facts": [
            {"key": "neighbor.1019", "kind": "neighbor", "game": {"houseRequest": house_request()}}
        ],
    }
    report = import_data(db, rows)
    db.commit()
    assert report.facts_updated == 1
    served = anon.get("/v1/neighbor/heyu").json()["houseRequest"]["value"]
    assert served["confidence"] == "conflict"
    assert served["category"]["qualifying"] == [{"kind": "furniture", "id": "furniture.1128"}]


def test_a_malformed_house_request_is_refused(db, loaded):
    bad = house_request()
    bad["category"]["kind"] = "chair"
    rows = {
        "format": 1,
        "facts": [{"key": "neighbor.1019", "kind": "neighbor", "game": {"houseRequest": bad}}],
    }
    with pytest.raises(ImportError_):
        import_data(db, rows)


def currency_rows():
    return {
        "format": 1,
        "entities": [
            {
                "key": "currency.200025",
                "kind": "currency",
                "visibility": "public",
                "name": {"eng": "White Archiboo"},
                "description": {"eng": "Our own words."},
            },
            {
                "key": "currency.200008",
                "kind": "currency",
                "visibility": "public",
                "name": {"eng": "Snowspring Archiboo"},
            },
            {
                "key": "currency.200003",
                "kind": "currency",
                "visibility": "public",
                "name": {"eng": "Footprint"},
            },
        ],
    }


def currency_facts():
    return {
        "format": 1,
        "facts": [
            {
                "key": "currency.200025",
                "kind": "currency",
                "game": {
                    "gameDescription": {"eng": "Omnivorous Archiboo.\nThey eat anything."},
                    "gameHelp": [{"eng": "Archiboo appearances are tied to Vitality."}],
                    "sources": [{"type": "tag", "label": {"eng": "Daily Footprint Activities"}}],
                    "usedFor": [
                        {"label": {"eng": "Neighbor Keepsakes"}},
                        {
                            "label": {"eng": "Glenn's Goods"},
                            "entity": {"kind": "shop", "id": "shop.glenns-goods"},
                        },
                    ],
                },
            },
            {
                "key": "currency.200008",
                "kind": "currency",
                "game": {
                    "seasonEnd": {
                        "convertsTo": {"kind": "currency", "id": "currency.200003"},
                        "warningDays": 7,
                        "warning": {"eng": "The season is ending in 7 days."},
                        "message": {"eng": "The season has ended."},
                    }
                },
            },
        ],
    }


@pytest.fixture()
def currencies(db):
    import_data(db, currency_rows())
    report = import_data(db, currency_facts())
    db.commit()
    return report


def test_currency_facts_are_stored_and_served(anon, currencies):
    assert currencies.facts_updated == 2
    white = anon.get("/v1/currency/white-archiboo").json()
    assert white["gameDescription"]["value"] == {"eng": "Omnivorous Archiboo.\nThey eat anything."}
    assert white["gameHelp"]["value"] == [{"eng": "Archiboo appearances are tied to Vitality."}]
    assert white["sources"]["value"][0]["label"] == {"eng": "Daily Footprint Activities"}
    assert white["usedFor"]["value"][1]["entity"] == {"kind": "shop", "id": "shop.glenns-goods"}
    assert white["description"]["eng"] == "Our own words."
    snow = anon.get("/v1/currency/snowspring-archiboo").json()
    assert snow["seasonEnd"]["value"]["convertsTo"] == {"kind": "currency", "id": "currency.200003"}
    assert snow["seasonEnd"]["value"]["warningDays"] == 7


def test_currency_facts_import_twice_without_changes(db, currencies):
    again = import_data(db, currency_facts())
    assert (again.facts_updated, again.facts_unchanged) == (0, 2)


def test_an_icon_import_keeps_the_currency_facts(db, currencies):
    rows = currency_rows()
    rows["entities"][0]["icon"] = "https://cdn.miracleparade.com/icons/currency/white-archiboo.webp"
    import_data(db, rows)
    db.commit()
    white = db.scalars(select(Entity).where(Entity.key == "currency.200025")).one()
    assert white.icon.endswith("white-archiboo.webp")
    assert white.game["gameHelp"] == [{"eng": "Archiboo appearances are tied to Vitality."}]
    assert white.description == {"eng": "Our own words."}


@pytest.mark.parametrize(
    "game",
    [
        {"usedFor": [{"entity": {"kind": "shop", "id": "shop.glenns-goods"}}]},
        {"usedFor": [{"label": {"eng": "Shop"}, "entity": "shop.glenns-goods"}]},
        {"seasonEnd": {"convertsTo": {"kind": "shop", "id": "shop.glenns-goods"}}},
        {"gameHelp": "Archiboos eat anything."},
        {"gameDescription": {"xxx": "Unknown locale."}},
    ],
)
def test_bad_currency_facts_are_refused(db, game):
    import_data(db, currency_rows())
    bad = {"format": 1, "facts": [{"key": "currency.200025", "kind": "currency", "game": game}]}
    with pytest.raises(ImportError_):
        import_data(db, bad)


def keepsake_dataset():
    return {
        "title": {"eng": "Neighbor Keepsakes"},
        "sections": [
            {
                "id": "archiboos",
                "title": {"eng": "Which Archiboo each Neighbor takes"},
                "columns": [{"key": "neighbor", "type": "items", "label": {"eng": "Neighbor"}}],
                "rows": [{"neighbor": [{"ref": "neighbor.1019", "name": {"eng": "Heyu"}}]}],
            }
        ],
    }


def test_the_keepsake_dataset_is_replaced_whole_and_reimported_unchanged(anon, db):
    rows = {"format": 1, "datasets": {"neighbor-keepsakes": keepsake_dataset()}}
    first = import_data(db, rows)
    db.commit()
    second = import_data(db, rows)
    assert (first.datasets, second.datasets) == (1, 0)
    served = anon.get("/v1/datasets/neighbor-keepsakes").json()
    assert served["sections"][0]["id"] == "archiboos"


SCENE = {
    "card": "https://cdn.miracleparade.com/icons/furniture-sets/floradise-640.webp",
    "full": "https://cdn.miracleparade.com/icons/furniture-sets/floradise.webp",
}


def scene_rows(scene):
    return {
        "format": 1,
        "facts": [
            {
                "key": "furniture-set.floradise",
                "kind": "furniture-set",
                "game": {"scene": scene},
            }
        ],
    }


def test_a_set_scene_is_public_and_survives_the_next_full_import(anon, db, loaded):
    assert "scene" not in anon.get("/v1/furniture-set/floradise").json()
    assert import_data(db, scene_rows(SCENE)).facts_updated == 1
    import_data(db, base_rows())
    db.commit()
    shown = anon.get("/v1/furniture-set/floradise").json()
    assert shown["scene"] == SCENE
    assert shown["sources"]["value"] == [SOURCE]


@pytest.mark.parametrize(
    "scene",
    [
        {"card": SCENE["card"]},
        {**SCENE, "full": SCENE["full"].replace("https:", "http:")},
        {**SCENE, "full": "https://pictures.test/icons/furniture-sets/floradise.webp"},
        {**SCENE, "card": "https://cdn.miracleparade.com.pictures.test/icons/floradise.webp"},
        {**SCENE, "card": "https://cdnxmiracleparade.com/icons/floradise.webp"},
        {**SCENE, "card": "https://cdn.miracleparade.com/icons/../floradise.webp"},
        {**SCENE, "card": f"{SCENE['card']}?next=1"},
        {**SCENE, "card": "https://cdn.miracleparade.com/icons/floradise.svg"},
        {**SCENE, "card": "icons/furniture-sets/floradise.webp"},
        SCENE["full"],
    ],
)
def test_a_set_scene_needs_two_pictures_on_our_image_host(db, loaded, scene):
    with pytest.raises(ImportError_):
        import_data(db, scene_rows(scene))
