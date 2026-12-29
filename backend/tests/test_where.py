import pytest
from sqlalchemy import select, update

from app.models import Dataset, Entity, SlugHistory
from app.services import public, retrieval, where
from app.services.importer import import_data


def named(eng, **others):
    return {"eng": eng, **others}


def cell(key, eng):
    return [{"ref": key, "name": named(eng)}]


def entity(key, slug, name, **game):
    return {
        "key": key,
        "kind": key.split(".")[0],
        "visibility": "public",
        "slug": slug,
        "name": name if isinstance(name, dict) else named(name),
        "description": named("About it."),
        "game": game,
    }


def planet(*names):
    return {"locations": [{"kind": "planetoid", "id": f"planetoid.{name}"} for name in names]}


PINE = "forage.50366"
FROSTPINE = "forage.30115"
FIR = "forage.50135"
FIR_WOOD = "forage.30107"
APPLE = "forage.50193"
PLUM = "forage.50295"
RAW_TIMBER = "forage.30108"
IRON = "forage.30130"
BROKEN = "forage.30104"
GINKGO = "forage.50134"
HELD_TREE = "forage.50999"

ENTITIES = [
    entity("planetoid.hexia", "hexia", "Hexia"),
    entity("planetoid.starsea", "starsea-islets", "Starsea Islets"),
    entity(
        PINE,
        "welcoming-pine",
        named("Welcoming Pine", deu="Willkommenskiefer", jpn="迎客松"),
        **planet("starsea"),
    ),
    entity(FROSTPINE, "frostpine-wood", named("Frostpine Wood", deu="Frostkiefernholz")),
    entity(FIR, "fir", "Fir", **planet("hexia")),
    entity(FIR_WOOD, "fir-wood", "Fir Wood"),
    entity(APPLE, "apple-tree", "Apple Tree", **planet("starsea")),
    entity(PLUM, "plum-tree", "Plum Tree", **planet("hexia")),
    entity(RAW_TIMBER, "raw-timber", "Raw Timber"),
    entity(GINKGO, "ginkgo", "Ginkgo", **planet("starsea")),
    entity(BROKEN, "broken-wood", "Broken Wood"),
    entity(IRON, "iron-ore", "Iron Ore"),
    entity("islet.snowspring-islet", "snowspring-islet", "Snowspring Islet", type="specialty"),
    entity("islet.pinespring-islet", "pinespring-islet", "Pinespring Islet", type="specialty"),
    entity("islet.ashen-ore-islet", "ashen-ore-islet", "Ashen Ore Islet", type="ore"),
    entity("islet.orevale-islet", "orevale-islet", "Orevale Islet", type="ore"),
    {**entity(HELD_TREE, "secret-tree", "Secret Tree"), "visibility": "held"},
]

H84 = named("Season of Snowfall - Hexia Zone H84")


def tree_row(plant, plant_name, wood, wood_name):
    return {"plant": cell(plant, plant_name), "wood": cell(wood, wood_name)}


def chop(plant, plant_name, drop, drop_name, chance=None):
    row = {"plant": cell(plant, plant_name), "drop": cell(drop, drop_name)}
    return row if chance is None else {**row, "chance": chance}


def islet_row(name, *specialties, **more):
    return {
        "islet": named(name),
        "unlock": named("From the start"),
        "specialties": [{"ref": key, "name": named("x")} for key in specialties],
        **more,
    }


TABLES = {
    "growth-stages": {
        "title": named("Growth stages"),
        "sections": [
            {
                "id": "trees",
                "title": named("Trees"),
                "columns": [],
                "rows": [
                    tree_row(FIR, "Fir", FIR_WOOD, "Fir Wood"),
                    tree_row(PINE, "Welcoming Pine", FROSTPINE, "Frostpine Wood"),
                ],
            },
            {
                "id": "chopping",
                "title": named("Chopping drops"),
                "columns": [],
                "rows": [
                    chop(GINKGO, "Ginkgo", BROKEN, "Broken Wood", 63.0),
                    chop(FIR, "Fir", BROKEN, "Broken Wood", 63.0),
                    chop(FIR, "Fir", FIR_WOOD, "Fir Wood", 27.0),
                    chop(APPLE, "Apple Tree", BROKEN, "Broken Wood", 63.0),
                    chop(APPLE, "Apple Tree", RAW_TIMBER, "Raw Timber", 27.0),
                    chop(PLUM, "Plum Tree", RAW_TIMBER, "Raw Timber", 27.0),
                    chop(PINE, "Welcoming Pine", BROKEN, "Broken Wood", 0),
                    chop(HELD_TREE, "Secret Tree", RAW_TIMBER, "Raw Timber", 50.0),
                ],
            },
        ],
    },
    "drops": {
        "title": named("Drops"),
        "sections": [
            {
                "id": "stone-deposits",
                "title": named("Stone deposits"),
                "columns": [],
                "rows": [
                    {
                        "deposit": named("Iron Deposit"),
                        "item": cell(IRON, "Iron Ore"),
                        "chance": named("24%"),
                        "times": 5,
                    },
                    {
                        "deposit": named("Pure Iron Deposit"),
                        "item": cell(IRON, "Iron Ore"),
                        "chance": named("100%"),
                        "times": 5,
                    },
                ],
            }
        ],
    },
    "islets": {
        "title": named("Islets"),
        "sections": [
            {
                "id": "hexia-h83",
                "title": named("Hexia Zone H83"),
                "columns": [],
                "rows": [islet_row("Ashen Ore Islet", IRON)],
            },
            {
                "id": "season-of-snowfall-h84",
                "title": H84,
                "columns": [],
                "rows": [
                    islet_row("Snowspring Islet", PINE),
                    islet_row("Pinespring Islet", PINE),
                    islet_row("Test Islet", FIR, status="testMarked"),
                ],
            },
            {
                "id": "taffeh-t31",
                "title": named("Taffeh Zone T31"),
                "columns": [],
                "rows": [islet_row("Orevale Islet", IRON)],
            },
        ],
    },
}


@pytest.fixture()
def grown(db):
    import_data(db, {"format": 1, "entities": ENTITIES, "datasets": TABLES})
    db.commit()
    return db


def ask(anon, key):
    response = anon.get(f"/v1/forage/{key}/where")
    assert response.status_code == 200
    return response.json()


def names(rows):
    return [row["name"]["eng"] for row in rows]


def test_a_wood_names_its_tree_and_carries_the_trees_islets(anon, grown):
    found = ask(anon, FROSTPINE)
    first_map = "/starsea?zone=season-of-snowfall-h84&islet=snowspring-islet&item=welcoming-pine"
    assert found["status"] == "islets"
    assert found["mapPath"] == first_map
    assert found["places"][0] == {
        "ref": {"kind": "islet", "id": "islet.snowspring-islet", "slug": "snowspring-islet"},
        "name": named("Snowspring Islet"),
        "zone": {"id": "season-of-snowfall-h84", "title": H84},
        "unlock": named("From the start"),
        "mapPath": first_map,
    }
    assert names(found["places"]) == ["Snowspring Islet", "Pinespring Islet"]
    [tree] = found["droppedBy"]
    assert tree["ref"] == {"kind": "forage", "id": PINE, "slug": "welcoming-pine"}
    assert (tree["chance"], tree["method"], tree["status"]) == (None, "chop", "islets")
    assert tree["places"] == found["places"]
    assert found["drops"] == []


def test_a_tree_lists_its_main_wood_first_and_never_a_zero_chance(anon, grown):
    pine = ask(anon, PINE)
    assert names(pine["drops"]) == ["Frostpine Wood", "Broken Wood"]
    assert [drop["chance"] for drop in pine["drops"]] == [None, None]
    assert pine["droppedBy"] == []
    fir = ask(anon, FIR)
    assert [(d["name"]["eng"], d["chance"]) for d in fir["drops"]] == [
        ("Fir Wood", 27.0),
        ("Broken Wood", 63.0),
    ]


def test_a_home_planet_tree_has_a_planet_and_no_map(anon, grown):
    found = ask(anon, FIR_WOOD)
    assert (found["status"], found["places"], found["mapPath"]) == ("planet", [], None)
    assert names(found["planets"]) == ["Hexia"]
    assert found["planets"][0]["ref"]["slug"] == "hexia"


def test_starsea_islets_without_a_name_are_said_to_be_unnamed(anon, grown):
    assert ask(anon, APPLE)["status"] == "islets-unnamed"
    assert ask(anon, APPLE)["planets"] == []
    timber = ask(anon, RAW_TIMBER)
    assert [(t["name"]["eng"], t["status"]) for t in timber["droppedBy"]] == [
        ("Apple Tree", "islets-unnamed"),
        ("Plum Tree", "planet"),
    ]
    assert timber["status"] == "planet"


def test_an_ore_has_its_islets_in_zone_order_and_its_deposits(anon, grown):
    found = ask(anon, IRON)
    assert names(found["places"]) == ["Ashen Ore Islet", "Orevale Islet"]
    assert found["places"][1]["mapPath"] == (
        "/starsea?zone=taffeh-t31&islet=orevale-islet&item=iron-ore"
    )
    assert [
        (d["ref"], d["name"]["eng"], d["chance"], d["method"], d["times"])
        for d in found["droppedBy"]
    ] == [(None, "Iron Deposit", 24.0, "mine", 5), (None, "Pure Iron Deposit", 100.0, "mine", 5)]


def test_a_slug_works_like_the_id_and_an_old_slug_moves_on(anon, grown):
    by_id = anon.get(f"/v1/forage/{FROSTPINE}/where").json()
    assert by_id["droppedBy"]
    assert anon.get("/v1/forage/frostpine-wood/where").json() == by_id
    assert anon.get("/v1/crop/frostpine-wood/where").status_code == 404

    wood = grown.scalar(select(Entity).where(Entity.key == FROSTPINE))
    grown.add(SlugHistory(entity_id=wood.id, section=wood.section, slug="old-pine-wood"))
    grown.commit()
    moved = anon.get("/v1/forage/old-pine-wood/where?langs=eng", follow_redirects=False)
    assert moved.status_code == 301
    assert moved.headers["location"] == "/v1/forage/frostpine-wood/where?langs=eng"


def test_a_held_tree_is_never_named_and_other_entries_are_empty_or_missing(anon, grown):
    assert "Secret Tree" not in anon.get(f"/v1/forage/{RAW_TIMBER}/where").text
    assert anon.get(f"/v1/forage/{HELD_TREE}/where").status_code == 404
    assert anon.get(f"/v1/crop/{PINE}/where").status_code == 404
    assert anon.get(f"/v1/nonsense/{PINE}/where").status_code == 404
    assert anon.get("/v1/planetoid/planetoid.hexia/where").json() == {
        "droppedBy": [],
        "drops": [],
        "places": [],
        "planets": [],
        "status": "unknown",
        "mapPath": None,
    }


def hold(db, *keys):
    db.execute(update(Entity).where(Entity.key.in_(keys)).values(visibility="held"))
    db.commit()


def test_an_islet_that_is_held_back_is_never_named(anon, grown):
    hold(grown, "islet.snowspring-islet")
    response = anon.get(f"/v1/forage/{PINE}/where")
    assert "Snowspring" not in response.text
    found = response.json()
    assert names(found["places"]) == ["Pinespring Islet"]
    assert found["mapPath"] == (
        "/starsea?zone=season-of-snowfall-h84&islet=pinespring-islet&item=welcoming-pine"
    )


def test_an_entry_whose_islets_are_all_held_back_grows_on_unnamed_islets(anon, grown):
    hold(grown, "islet.snowspring-islet", "islet.pinespring-islet")
    found = ask(anon, PINE)
    assert found["places"] == [] and found["mapPath"] is None
    assert found["status"] == "islets-unnamed"


def test_langs_keeps_the_asked_language(anon, grown):
    found = anon.get(f"/v1/forage/{FROSTPINE}/where?langs=deu").json()
    assert found["droppedBy"][0]["name"] == {
        "eng": "Welcoming Pine",
        "deu": "Willkommenskiefer",
    }


def results(anon, query, **more):
    found = anon.get("/api/search", params={"q": query, **more}).json()
    return {hit["slug"]: hit for group in found["groups"] for hit in group["results"]}


@pytest.mark.parametrize("indexed", [True, False])
def test_the_name_of_the_tree_finds_the_wood(anon, grown, monkeypatch, indexed):
    if not indexed:
        monkeypatch.setattr(public, "_search_indexed", lambda *_args: None)
    assert list(results(anon, "welcoming pine wood")) == ["frostpine-wood"]
    both = results(anon, "welcoming pine")
    assert list(both) == ["welcoming-pine", "frostpine-wood"]
    assert both["welcoming-pine"]["drops"] == ["Frostpine Wood"]
    assert both["frostpine-wood"]["from"] == ["Welcoming Pine"]
    assert list(results(anon, "迎客松")) == ["welcoming-pine", "frostpine-wood"]
    german = results(anon, "welcoming pine", lang="deu")
    assert german["frostpine-wood"]["from"] == ["Willkommenskiefer"]


@pytest.mark.parametrize("indexed", [True, False])
def test_a_wood_found_by_its_tree_ranks_above_a_description(anon, grown, monkeypatch, indexed):
    if not indexed:
        monkeypatch.setattr(public, "_search_indexed", lambda *_args: None)
    scent = entity("forage.39999", "resin", "Resin")
    scent["description"] = named("Smells of welcoming pine.")
    wood = {**ENTITIES[3], "description": named("Wood with the scent of welcoming pine.")}
    import_data(grown, {"format": 1, "entities": [scent, wood]})
    grown.execute(update(Entity).where(Entity.key == "forage.39999").values(catalog_no=0))
    grown.commit()
    found = list(results(anon, "welcoming pine"))
    assert found[:2] == ["welcoming-pine", "frostpine-wood"]
    assert found[2:] == (["resin"] if indexed else [])


def test_a_wood_from_many_trees_counts_them_and_is_not_found_by_each(anon, grown):
    assert results(anon, "broken wood")["broken-wood"]["fromKinds"] == 4
    assert "broken-wood" not in results(anon, "ginkgo")
    assert "from" not in results(anon, "iron ore")["iron-ore"]


def test_the_browser_index_carries_the_second_line_and_follows_the_tables(anon, grown):
    def row(lang):
        rows = anon.get(f"/api/search-index?lang={lang}").json()
        return next(each for each in rows if each["id"] == FROSTPINE)

    assert row("eng")["from"] == ["Welcoming Pine"]
    assert "fromAlt" not in row("eng")
    assert row("deu")["from"] == ["Willkommenskiefer"]
    assert row("deu")["fromAlt"] == ["Welcoming Pine"]
    table = grown.get(Dataset, "growth-stages")
    table.data = {**table.data, "sections": []}
    grown.commit()
    assert "from" not in row("eng")


def text_of(db, slug):
    corpus = retrieval.corpus_for(db, "eng")
    return next(chunk.text for chunk in corpus.chunks if chunk.path == f"/gallery/{slug}")


def test_the_question_box_reads_the_source_before_the_recipes(grown):
    recipe = entity(
        "recipe.112400",
        "frostpine-desk",
        "Frostpine Desk",
        materials=[{"item": {"kind": "forage", "id": FROSTPINE}, "qty": 4}],
    )
    import_data(grown, {"format": 1, "entities": [recipe]})
    grown.commit()
    text = text_of(grown, "frostpine-wood")
    assert "droppedBy: Welcoming Pine; growsOn: Snowspring Islet (" in text
    assert "Pinespring Islet (" in text
    assert text.index("growsOn") < text.index("usedIn")
    assert "droppedBy: Fir 27%; growsOn: Hexia" in text_of(grown, "fir-wood")
    assert "growsOn: Starsea islets, which ones is not known yet" in text_of(grown, "apple-tree")
    assert "foundOnIslets: Ashen Ore Islet (Hexia Zone H83), Orevale" in text_of(grown, "iron-ore")
    top = retrieval.retrieve(grown, "Where do I get Frostpine Wood?", "eng")[0][0]
    assert "Snowspring Islet" in top.text


def test_the_lookup_is_built_once_per_version_of_the_data(grown):
    first = where.index(grown)
    assert where.index(grown) is first
    grown.execute(update(Entity).where(Entity.key == PINE).values(visibility="held"))
    grown.commit()
    assert FROSTPINE not in where.index(grown).dropped_by
