from app.models import Dataset
from app.services.importer import import_data


def ref(key):
    return {"kind": key.split(".")[0], "id": key}


def named(eng, jpn=None):
    return {"eng": eng, "jpn": jpn} if jpn else {"eng": eng}


def row(label, eng, jpn=None):
    return {"label": {"eng": label}, "value": named(eng, jpn)}


def entity(key, name, game=None, visibility="public"):
    kind, slug = key.split(".")
    return {
        "key": key,
        "kind": kind,
        "visibility": visibility,
        "slug": slug,
        "name": {"eng": name},
        "game": game or {},
    }


def classed(key, name, price, classes, grade=None, dishes=("recipe.popcorn",)):
    game = {
        "sellPrice": price,
        "countsAs": [{"key": c.lower().replace(" ", "-"), "name": {"eng": c}} for c in classes],
        "cooksInto": [ref(dish) for dish in dishes],
    }
    if grade:
        game["cookingGrade"] = grade
    return entity(key, name, game)


def bounds(dish):
    return {key: dish["sellPriceRange"][key] for key in ("min", "max", "complete")}


def picks(dish, end):
    return [(pick["entry"]["slug"], pick["qty"]) for pick in dish["sellPriceRange"][end]]


def seed(db):
    popcorn = {
        "extra": [
            row(
                "Ingredients",
                "Corn (Rare) + Red Fruit / Flower + Shellfish + Vegetables ×2",
                "トウモロコシ (こだわり) + 赤い果物／花 + 貝類 + 野菜 ×2",
            ),
            row("Dish type", "Dessert · Signature"),
        ]
    }
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                entity("recipe.popcorn", "Fruity Popcorn", popcorn),
                entity(
                    "recipe.bun",
                    "Peach Bun",
                    {
                        "extra": [
                            row("Ingredients", "Red Fruit + Milk"),
                            row("Recipe", "Secret recipe"),
                        ]
                    },
                ),
                entity(
                    "recipe.salad",
                    "Corn Salad",
                    {"extra": [row("Ingredients", "Corn + Vegetables + Red Fruit")]},
                ),
                entity("recipe.soup", "Egg Soup", {"extra": [row("Ingredients", "Egg")]}),
                entity(
                    "recipe.hidden", "Hidden Stew", {"extra": [row("Ingredients", "Corn")]}, "held"
                ),
                entity(
                    "recipe.bench",
                    "Bench Recipe",
                    {"materials": [{"item": ref("crop.corn"), "qty": 2}]},
                ),
                classed("crop.corn", "Corn", 24, ["Corn"]),
                classed("crop.plump-corn", "Plump Corn", 50, ["Corn"], 2),
                classed("crop.strange-corn", "Strange Corn", 40, ["Corn"], 2),
                classed("crop.crown-corn", "Crown Corn", 300, ["Corn"], 3),
                classed(
                    "forage.apple",
                    "Apple",
                    2,
                    ["Apple", "Red Fruit"],
                    dishes=("recipe.popcorn", "recipe.bun"),
                ),
                classed("forage.rose", "Rose", 5, ["Flower"]),
                classed("forage.secret-berry", "Secret Berry", 1, ["Red Fruit"])
                | {"visibility": "held"},
                entity(
                    "critter.oyster",
                    "Pearl Oyster",
                    {
                        "category": "critter",
                        "sellPrice": 25,
                        "rarity": 1,
                        "creatureClass": {"eng": "Shellfish"},
                        "classKey": "shellfish",
                        "cooksInto": [ref("recipe.popcorn")],
                    },
                ),
                entity("neighbor.pip", "Pip", {"lovedGifts": [ref("recipe.popcorn")]}),
                entity("neighbor.manna", "Manna"),
            ],
        },
    )
    db.add(
        Dataset(
            key="cooking",
            data={
                "title": {"eng": "Cooking"},
                "sections": [
                    {
                        "id": "dishes",
                        "rows": [
                            {
                                "dish": [
                                    {"ref": "recipe.popcorn", "name": {"eng": "Fruity Popcorn"}}
                                ],
                                "cookware": {"eng": "Oven", "jpn": "オーブン"},
                                "chef": 5,
                                "price": 10,
                            },
                            {
                                "dish": [{"ref": "recipe.bun", "name": {"eng": "Peach Bun"}}],
                                "price": 7,
                            },
                        ],
                    },
                    {
                        "id": "proficiency",
                        "rows": [{"price": 0.0}, {"price": 10.0}, {"price": 20.0}],
                    },
                ],
            },
        )
    )
    db.add(
        Dataset(
            key="bond-levels",
            data={
                "title": {"eng": "Bonds"},
                "sections": [
                    {
                        "id": "bff-gifts",
                        "rows": [
                            {
                                "neighbor": [{"ref": "neighbor.manna", "name": {"eng": "Manna"}}],
                                "recipe": [{"ref": "recipe.bun", "name": {"eng": "Peach Bun"}}],
                            }
                        ],
                    }
                ],
            },
        )
    )
    db.commit()


def test_a_dish_carries_its_slots_facts_and_relations(anon, db, seeded):
    seed(db)
    for prefix in ("/api", "/v1"):
        dish = anon.get(f"{prefix}/recipe/popcorn").json()["dish"]
        corn, either, shell, veg = dish["slots"]
        assert (corn["label"]["eng"], corn["label"]["jpn"]) == (
            "Corn (Rare)",
            "トウモロコシ (こだわり)",
        )
        assert (corn["grade"], corn["qty"], len(corn["options"])) == ("rare", 1, 1)
        option = corn["options"][0]
        assert (option["classKey"], option["expandable"], option["partial"]) == (
            "corn",
            True,
            False,
        )
        assert (option["name"]["jpn"], option["count"]) == ("トウモロコシ", 2)
        assert [fit["slug"] for fit in option["fits"]] == ["strange-corn", "plump-corn"]
        assert option["fits"][0] == {
            "kind": "crop",
            "id": "crop.strange-corn",
            "slug": "strange-corn",
            "name": {"eng": "Strange Corn"},
            "sellPrice": 40,
        }
        assert [o["name"]["jpn"] for o in either["options"]] == ["赤い果物", "花"]
        assert [(o["classKey"], [f["slug"] for f in o["fits"]]) for o in either["options"]] == [
            ("red-fruit", ["apple"]),
            ("flower", ["rose"]),
        ]
        assert [fit["slug"] for fit in shell["options"][0]["fits"]] == ["oyster"]
        assert (veg["qty"], veg["grade"]) == (2, None)
        assert veg["options"][0] == {
            "name": {"eng": "Vegetables", "jpn": "野菜"},
            "classKey": None,
            "expandable": False,
            "partial": False,
            "count": 0,
            "fits": [],
        }
        assert [other["slug"] for other in dish["related"]] == ["salad", "bun"]
        assert [neighbor["slug"] for neighbor in dish["lovedBy"]] == ["pip"]
        assert dish["cookware"] == {"eng": "Oven", "jpn": "オーブン"}
        assert dish["source"] == {"type": "chef", "chefLevel": 5}
        assert (dish["sellPrice"], dish["sellPriceBonus"], dish["topSellPrice"]) == (None, 20, None)
        assert bounds(dish) == {"min": 67, "max": None, "complete": False}

    bun = anon.get("/v1/recipe/bun").json()["dish"]
    assert bun["source"]["type"] == "neighbor" and bun["source"]["neighbor"]["slug"] == "manna"
    assert (bun["sellPrice"], bun["sellPriceBonus"], bun["topSellPrice"]) == (None, 20, None)
    assert bounds(bun) == {"min": 2, "max": None, "complete": False}
    assert "cookware" not in bun and bun["lovedBy"] == []
    assert bun["slots"][1]["options"][0]["expandable"] is False

    trimmed = anon.get("/v1/recipe/popcorn", params={"langs": "eng"}).json()["dish"]
    assert trimmed["slots"][0]["label"] == {"eng": "Corn (Rare)"}
    assert trimmed["cookware"] == {"eng": "Oven"}


def test_only_dishes_carry_dish_details(anon, db, seeded):
    seed(db)
    assert "dish" not in anon.get("/v1/recipe/bench").json()
    assert "dish" not in anon.get("/v1/critter/oyster").json()
    assert all("dish" not in each for each in anon.get("/v1/recipe").json())
    soup = anon.get("/v1/recipe/soup").json()["dish"]
    assert "source" not in soup and soup["sellPrice"] is None and soup["related"] == []
    assert bounds(soup) == {"min": None, "max": None, "complete": False}


def test_wide_classes_fill_their_slots_with_exact_quality(anon, db, seeded):
    def crop(key, name, price, classes, grade=None):
        return classed(key, name, price, classes, grade, dishes=("recipe.soba",))

    import_data(
        db,
        {
            "format": 1,
            "entities": [
                entity(
                    "recipe.soba",
                    "Veggie Soba",
                    {"extra": [row("Ingredients", "Vegetables (Rare) + Fruit + Fish")]},
                ),
                crop("crop.tomato", "Tomato", 24, ["Tomato", "Red Vegetable", "Vegetables"]),
                crop(
                    "crop.plump-tomato",
                    "Plump Tomato",
                    50,
                    ["Tomato", "Red Vegetable", "Vegetables"],
                    2,
                ),
                crop("crop.crown-tomato", "Crown Tomato", 300, ["Tomato", "Vegetables"], 3),
                crop("forage.apple-pie-fruit", "Pie Apple", 2, ["Apple", "Red Fruit", "Fruit"]),
                crop("forage.koi-fillet", "Koi Fillet", 9, ["Fish"]),
            ],
        },
    )
    db.commit()
    veg, fruit, fish = anon.get("/v1/recipe/soba").json()["dish"]["slots"]
    assert veg["grade"] == "rare"
    option = veg["options"][0]
    assert (option["classKey"], option["expandable"], option["partial"]) == (
        "vegetables",
        True,
        False,
    )
    assert [fit["slug"] for fit in option["fits"]] == ["plump-tomato"]
    assert fruit["options"][0]["partial"] is False and fruit["options"][0]["count"] == 1
    assert fish["options"][0]["partial"] is False
    assert bounds(anon.get("/v1/recipe/soba").json()["dish"]) == {
        "min": 61,
        "max": 61,
        "complete": True,
    }
    page = anon.get("/v1/crop/tomato").json()
    assert [each["key"] for each in page["countsAs"]] == ["tomato", "red-vegetable", "vegetables"]


def test_a_slot_naming_one_ingredient_lists_that_entry(anon, db, seeded):
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                entity(
                    "recipe.toast",
                    "Avocado Toast",
                    {
                        "extra": [row("Ingredients", "Avocado + Mystery Dust + Avocado (Rare)")],
                        "taste": ["sweet", "savory"],
                    },
                ),
                entity(
                    "forage.avocado",
                    "Avocado",
                    {"sellPrice": 30, "shopPrice": 90, "subCategory": "forageables"},
                ),
                entity(
                    "furniture.avocado",
                    "Avocado",
                    {"category": "decor", "subCategory": "Potted Plants"},
                ),
                entity(
                    "critter.pond-skater", "Pond Skater", {"category": "bug", "habitat": "Lowlake"}
                ),
            ],
        },
    )
    db.commit()
    page = anon.get("/v1/recipe/toast").json()
    plain, unknown, graded = [slot["options"][0] for slot in page["dish"]["slots"]]
    assert (plain["expandable"], plain["classKey"], plain["count"]) == (True, None, 1)
    assert [fit["id"] for fit in plain["fits"]] == ["forage.avocado"]
    assert (unknown["expandable"], unknown["fits"]) == (False, [])
    assert graded["expandable"] is False
    assert page["taste"] == ["sweet", "savory"]
    assert anon.get("/v1/forage/avocado").json()["shopPrice"] == 90
    assert anon.get("/v1/forage/avocado").json()["subCategory"] == "forageables"
    assert anon.get("/v1/furniture/avocado").json()["subCategory"] == "Potted Plants"
    assert anon.get("/v1/critter/pond-skater").json()["habitat"] == "Lowlake"
    assert "habitat" not in anon.get("/v1/critter/starlit-koi").json()


def test_dish_details_are_built_once_until_the_data_changes(anon, db, seeded, monkeypatch):
    from app.services import dishes

    built = []
    build = dishes._build

    def counted(session, payload):
        built.append(payload["id"])
        return build(session, payload)

    monkeypatch.setattr(dishes, "_build", counted)
    dishes._held.clear()
    seed(db)
    first = anon.get("/v1/recipe/popcorn").json()["dish"]
    again = anon.get("/v1/recipe/popcorn?langs=jpn").json()["dish"]
    assert built == ["recipe.popcorn"]
    assert len(again["slots"]) == len(first["slots"])
    import_data(db, {"format": 1, "entities": [entity("item.fresh-salt", "Fresh Salt")]})
    db.commit()
    anon.get("/v1/recipe/popcorn")
    assert built == ["recipe.popcorn", "recipe.popcorn"]


def test_a_stale_dish_is_served_while_another_request_rebuilds(anon, db, seeded):
    from app.services import dishes

    seed(db)
    dishes._held.clear()
    first = anon.get("/v1/recipe/popcorn").json()["dish"]
    import_data(db, {"format": 1, "entities": [entity("item.late-salt", "Late Salt")]})
    db.commit()
    assert dishes._building.acquire(blocking=False)
    try:
        assert anon.get("/v1/recipe/popcorn").json()["dish"] == first
    finally:
        dishes._building.release()


def _tea(db):
    def flavor(key, name, price, classes):
        return classed(key, name, price, classes, dishes=("recipe.tea",))

    def named_ref(key, name):
        return [{"ref": key, "name": {"eng": name}}]

    import_data(
        db,
        {
            "format": 1,
            "entities": [
                entity(
                    "recipe.tea",
                    "Berry Tea",
                    {"extra": [row("Ingredients", "Red Fruit + Flower ×2")]},
                ),
                entity("recipe.feast", "Miracle Feast Stew", {"extra": [row("Dish type", "Stew")]}),
                flavor("forage.cherry", "Cherry", 6, ["Red Fruit"]),
                flavor("forage.plum", "Plum", 11, ["Red Fruit"]),
                flavor("forage.daisy", "Daisy", 3, ["Flower"]),
                flavor("forage.lily", "Lily", 8, ["Flower"]),
            ],
        },
    )
    price = {"key": "price", "label": {"eng": "Sell price"}, "type": "number"}
    feast = named_ref("recipe.feast", "Miracle Feast Stew")
    db.add(
        Dataset(
            key="cooking",
            data={
                "title": {"eng": "Cooking"},
                "intro": {"eng": "How cooking works.", "jpn": "料理のしくみ。"},
                "sections": [
                    {
                        "id": "dishes",
                        "title": {"eng": "All dishes"},
                        "columns": [
                            {"key": "dish", "label": {"eng": "Dish"}, "type": "items"},
                            price,
                        ],
                        "rows": [
                            {"dish": named_ref("recipe.tea", "Berry Tea"), "price": 10},
                            {"dish": feast, "price": 200},
                        ],
                    },
                    {
                        "id": "miracle-feasts",
                        "columns": [
                            {"key": "feast", "label": {"eng": "Miracle Feast"}, "type": "items"},
                            price,
                        ],
                        "rows": [{"feast": feast, "price": 200}],
                    },
                    {"id": "proficiency", "rows": [{"price": 0.0}, {"price": 20.0}]},
                ],
            },
        )
    )
    db.commit()


def test_a_dish_sells_for_the_sum_of_its_ingredients(anon, db, seeded):
    _tea(db)
    dish = anon.get("/v1/recipe/tea").json()["dish"]
    assert bounds(dish) == {"min": 12, "max": 27, "complete": True}
    assert (dish["sellPrice"], dish["topSellPrice"], dish["sellPriceBonus"]) == (None, None, 20)


def test_the_price_range_names_the_ingredient_that_gives_each_end(anon, db, seeded):
    _tea(db)
    dish = anon.get("/v1/recipe/tea").json()["dish"]
    assert picks(dish, "cheapest") == [("cherry", 1), ("daisy", 2)]
    assert picks(dish, "dearest") == [("plum", 1), ("lily", 2)]
    for end, total in (("cheapest", "min"), ("dearest", "max")):
        chosen = dish["sellPriceRange"][end]
        assert dish["sellPriceRange"][total] == sum(
            pick["entry"]["sellPrice"] * pick["qty"] for pick in chosen
        )


def test_ingredients_of_the_same_price_are_picked_by_the_lowest_catalog_number(anon, db, seeded):
    def flower(key, name, price, number):
        found = classed(key, name, price, ["Flower"], dishes=("recipe.tea",))
        return {**found, "catalogNo": number}

    _tea(db)
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                flower("forage.aster", "Aster", 2, 40),
                flower("forage.violet", "Violet", 2, 20),
                flower("forage.zinnia", "Zinnia", 9, 30),
                flower("forage.dahlia", "Dahlia", 9, 50),
            ],
        },
    )
    db.commit()
    dish = anon.get("/v1/recipe/tea").json()["dish"]
    assert picks(dish, "cheapest")[1] == ("violet", 2)
    assert picks(dish, "dearest")[1] == ("zinnia", 2)


def test_a_range_says_when_a_stunted_or_dreamcrown_crop_falls_outside_it(anon, db, seeded):
    _tea(db)
    left_out = anon.get("/v1/recipe/tea").json()["dish"]["sellPriceRange"]["leavesOut"]
    assert left_out == {"cheaper": False, "dearer": False}

    def cherry(key, name, price, grade=None):
        return classed(key, name, price, ["Red Fruit"], grade, dishes=("recipe.tea",))

    import_data(db, {"format": 1, "entities": [cherry("crop.stunted", "Stunted Cherry", 1)]})
    db.commit()
    dish = anon.get("/v1/recipe/tea").json()["dish"]
    assert dish["sellPriceRange"]["leavesOut"] == {"cheaper": True, "dearer": False}
    assert bounds(dish) == {"min": 12, "max": 27, "complete": True}

    import_data(db, {"format": 1, "entities": [cherry("crop.top", "Dreamcrown Cherry", 300, 3)]})
    db.commit()
    dish = anon.get("/v1/recipe/tea").json()["dish"]
    assert dish["sellPriceRange"]["leavesOut"] == {"cheaper": True, "dearer": True}


def test_a_range_with_an_open_slot_names_no_ingredients(anon, db, seeded):
    seed(db)
    dish = anon.get("/v1/recipe/popcorn").json()["dish"]
    assert dish["sellPriceRange"]["max"] is None
    assert picks(dish, "cheapest") == picks(dish, "dearest") == []


def test_the_cooking_table_shows_dish_price_ranges(anon, db, seeded):
    _tea(db)
    table = anon.get("/v1/datasets/cooking").json()
    dishes, feasts, _levels = table["sections"]
    assert [column["key"] for column in dishes["columns"]] == ["dish", "priceLow", "priceHigh"]
    assert dishes["columns"][1]["label"]["eng"] == "Lowest sell price"
    tea, feast = dishes["rows"]
    assert (tea["priceLow"], tea["priceHigh"], "price" in tea) == (12, 27, False)
    assert (feast["priceLow"], feast["priceHigh"]) == (200, 200)
    assert feasts["rows"][0]["price"] == 200
    assert table["intro"]["eng"].startswith("How cooking works. A cooked dish sells for roughly")
    assert table["intro"]["jpn"].startswith("料理のしくみ。料理の売値は")
    assert db.get(Dataset, "cooking").data["sections"][0]["rows"][0]["price"] == 10
    mentioned = anon.get("/v1/datasets/mentions/recipe.tea").json()
    assert mentioned[0]["rows"][0]["priceLow"] == 12
    assert "price" not in mentioned[0]["rows"][0]


def test_the_question_helper_gives_the_dish_price_range(db, seeded):
    from app.services import notes, retrieval

    _tea(db)
    question = "berry tea sell price"
    reply = notes.answer(db, question, "eng", retrieval.ranked(db, question, "eng"))
    assert reply is not None
    assert "Lowest sell price: 12" in reply and "Highest sell price: 27" in reply
    assert ": 10" not in reply


def test_a_price_runs_from_normal_to_plump_produce_and_fish_means_any_fish(anon, db, seeded):
    def crop(key, name, price, grade=None):
        return classed(key, name, price, ["Tomato", "Vegetables"], grade, dishes=("recipe.salad",))

    def fish(key, name, price, kind):
        return entity(
            key,
            name,
            {
                "sellPrice": price,
                "classKey": kind.lower().replace(" ", "-"),
                "creatureClass": {"eng": kind},
            },
        )

    import_data(
        db,
        {
            "format": 1,
            "entities": [
                entity(
                    "recipe.salad",
                    "Harbor Salad",
                    {"extra": [row("Ingredients", "Vegetables + Fish ×2")]},
                ),
                crop("crop.stunted-tomato", "Stunted Tomato", 12),
                crop("crop.tomato", "Tomato", 24),
                crop("crop.plump-tomato", "Plump Tomato", 50, 2),
                crop("crop.strange-tomato", "Strange Tomato", 55, 2),
                crop("crop.dreamcrown-tomato", "Dreamcrown Tomato", 300, 3),
                fish("critter.grass-carp", "Grass Carp", 14, "Freshwater Fish"),
                fish("critter.bluefin-tuna", "Bluefin Tuna", 220, "Saltwater Fish"),
                fish("critter.blue-crab", "Blue Crab", 90, "Crab"),
            ],
        },
    )
    db.commit()
    dish = anon.get("/v1/recipe/salad").json()["dish"]
    assert dish["sellPriceRange"]["min"] == 24 + 2 * 14
    assert dish["sellPriceRange"]["max"] == 50 + 2 * 220
    fits = [fit["slug"] for fit in dish["slots"][1]["options"][0]["fits"]]
    assert set(fits) == {"grass-carp", "bluefin-tuna"}


def test_everyday_price_questions_get_the_dish_price_range(db, seeded):
    from app.services import notes, retrieval

    _tea(db)
    for question in (
        "how much does berry tea sell for",
        "what does berry tea sell for",
        "berry tea price",
        "how much is berry tea worth",
    ):
        reply = notes.answer(db, question, "eng", retrieval.ranked(db, question, "eng"))
        assert reply is not None, question
        assert "Lowest sell price: 12" in reply and "Highest sell price: 27" in reply, question


def _seafood_dish(db):
    def creature(key, name, price, kind, cooks=()):
        return entity(
            key,
            name,
            {
                "sellPrice": price,
                "classKey": kind.lower().replace(" ", "-"),
                "creatureClass": {"eng": kind},
                "cooksInto": [ref(dish) for dish in cooks],
            },
        )

    import_data(
        db,
        {
            "format": 1,
            "entities": [
                entity(
                    "recipe.steamed-seafood",
                    "Steamed Seafood",
                    {"extra": [row("Ingredients", "Seafood + Seafood")]},
                ),
                entity(
                    "recipe.fish-soup",
                    "Fish Soup",
                    {"extra": [row("Ingredients", "Fish + Fish")]},
                ),
                creature("critter.clam", "Clam", 10, "Seafood", ["recipe.steamed-seafood"]),
                creature("critter.pink-shrimp", "Pink Shrimp", 30, "Shrimp"),
                creature("critter.red-lobster", "Red Lobster", 400, "Lobster"),
                creature("critter.blue-crab", "Blue Crab", 90, "Crab"),
                creature("critter.moon-shell", "Moon Shell", 20, "Shellfish"),
                creature("critter.purple-urchin", "Purple Urchin", 50, "Sea Urchin"),
                creature("critter.grass-carp", "Grass Carp", 14, "Freshwater Fish"),
                creature("critter.bluefin-tuna", "Bluefin Tuna", 220, "Saltwater Fish"),
            ],
        },
    )
    db.commit()


def test_shrimp_lobster_crab_shellfish_and_urchin_count_as_seafood(anon, db, seeded):
    _seafood_dish(db)
    dish = anon.get("/v1/recipe/steamed-seafood").json()["dish"]
    option = dish["slots"][0]["options"][0]
    assert option["count"] == 6
    assert {fit["slug"] for fit in option["fits"]} <= {
        "clam",
        "pink-shrimp",
        "red-lobster",
        "blue-crab",
        "moon-shell",
        "purple-urchin",
    }
    assert "grass-carp" not in {fit["slug"] for fit in option["fits"]}
    assert dish["sellPriceRange"]["min"] == 2 * 10
    assert dish["sellPriceRange"]["max"] == 2 * 400


def test_fish_do_not_count_as_seafood_and_still_count_as_fish(anon, db, seeded):
    _seafood_dish(db)
    seafood = anon.get("/v1/recipe/steamed-seafood").json()["dish"]["slots"][0]["options"][0]
    assert {"grass-carp", "bluefin-tuna"}.isdisjoint({fit["slug"] for fit in seafood["fits"]})
    fish = anon.get("/v1/recipe/fish-soup").json()["dish"]["slots"][0]["options"][0]
    assert {fit["slug"] for fit in fish["fits"]} == {"grass-carp", "bluefin-tuna"}


def test_a_seafood_creature_page_lists_the_seafood_dishes_it_cooks_into(anon, db, seeded):
    _seafood_dish(db)
    shrimp = anon.get("/v1/critter/pink-shrimp").json()
    assert [each["id"] for each in shrimp["cooksInto"]] == ["recipe.steamed-seafood"]
    carp = anon.get("/v1/critter/grass-carp").json()
    assert carp["cooksInto"] == []
    clam = anon.get("/v1/critter/clam").json()
    assert [each["id"] for each in clam["cooksInto"]] == ["recipe.steamed-seafood"]


def test_an_ingredient_page_lists_the_dishes_that_ask_for_it_by_name(anon, db, seeded):
    def named_dish(key, name, ingredients, visibility="public"):
        return entity(key, name, {"extra": [row("Ingredients", ingredients)]}, visibility)

    import_data(
        db,
        {
            "format": 1,
            "entities": [
                named_dish("recipe.cookie", "Cookie", "Egg + Milk + Wheat"),
                named_dish("recipe.omelet", "Omelet", "Egg ×2"),
                named_dish("recipe.stew", "Stew", "Carrot (Rare) + Meat"),
                named_dish("recipe.blend", "Fruit Blend", "Plum + Fruit"),
                named_dish("recipe.hidden-pie", "Hidden Pie", "Egg + Plum", "held"),
                classed("forage.egg", "Egg", 2, ["Egg"], dishes=()),
                classed("forage.plum", "Plum", 2, ["Plum", "Fruit"], dishes=("recipe.salad",)),
                classed("forage.plump-carrot", "Plump Carrot", 50, ["Carrot"], 2, dishes=()),
                classed("forage.carrot", "Carrot", 24, ["Carrot"], dishes=()),
                named_dish("recipe.salad", "Fruit Salad", "Fruit"),
            ],
        },
    )
    db.commit()

    def dishes_of(slug):
        return [each["id"] for each in anon.get(f"/v1/forage/{slug}").json()["cooksInto"]]

    assert dishes_of("egg") == ["recipe.cookie", "recipe.omelet"]
    assert dishes_of("plum") == ["recipe.salad", "recipe.blend"]
    assert dishes_of("carrot") == []
    assert dishes_of("plump-carrot") == []
