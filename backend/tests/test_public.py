import json
import threading
import time
import uuid
from datetime import timedelta
from pathlib import Path

import anyio
import pytest
from sqlalchemy import select, update
from starlette.requests import Request
from starlette.responses import Response

from app.config import Settings
from app.kinds import ENTITY_KINDS, KIND_SECTION, slugify
from app.models import Entity
from app.request_text import ReadableRequests
from app.services import datatables
from app.services import public as public_service
from app.services.importer import ImportError_, import_data
from tests.data import HIDDEN_MARKERS, UNNAMED_KEY

HIDDEN = [
    ("critter", "critter.void-ray", "void-ray"),
    ("planetoid", "planetoid.hidden-moon", "hidden-moon"),
    ("furniture", "furniture.nebula-throne", "nebula-throne"),
    ("recipe", "recipe.nebula-throne-recipe", "nebula-throne-recipe"),
    ("critter", UNNAMED_KEY, UNNAMED_KEY),
]
ALL_KEYS = (
    "planetoid.pearl-shoal,planetoid.hidden-moon,critter.starlit-koi,critter.ember-firefly,"
    f"critter.void-ray,{UNNAMED_KEY},furniture.moon-lamp,furniture.nebula-throne,"
    "recipe.moon-lamp-recipe,recipe.nebula-throne-recipe,neighbor.mochi,crop.moon-melon"
)


def crawl(client) -> dict[str, object]:
    urls = ["/api/slugs", "/api/name-index", "/api/updates", f"/api/entities?ids={ALL_KEYS}"]
    for kind in ENTITY_KINDS:
        urls += [f"/api/{kind}", f"/api/{kind}?sort=name", f"/api/{kind}?q=a"]
    for kind, key, slug in HIDDEN:
        urls += [
            f"/api/{kind}/{slug}",
            f"/api/{kind}/{key}/backlinks",
            f"/api/{kind}/{key}/siblings",
        ]
    for kind, key in [
        ("planetoid", "planetoid.pearl-shoal"),
        ("critter", "critter.starlit-koi"),
        ("furniture", "furniture.moon-lamp"),
    ]:
        urls += [f"/api/{kind}/{key}/backlinks", f"/api/{kind}/{key}/siblings"]
    for term in ["void", "ray", "throne", "nebula", "hidden", "moon", "secret", "a", "30106"]:
        urls += [f"/api/search?q={term}&lang=eng&limit=20", f"/api/search?q={term}&lang=jpn"]
    out = {}
    for url in urls:
        response = client.get(url)
        assert response.status_code in (200, 404), (url, response.status_code)
        out[url] = response.json()
    return out


def assert_no_leak(client) -> None:
    for url, body in crawl(client).items():
        text = json.dumps(body, ensure_ascii=False)
        if url.startswith("/api/search"):
            text = json.dumps(body["groups"], ensure_ascii=False)
        for marker in HIDDEN_MARKERS:
            assert marker not in text, f"{marker!r} leaked through {url}"


def test_health(anon):
    assert anon.get("/api/health").json() == {"status": "ok"}


def test_nothing_hidden_leaks_by_any_route(anon, seeded):
    assert_no_leak(anon)


def test_hidden_entities_are_absent_from_each_route(anon, seeded):
    for kind, key, slug in HIDDEN:
        assert anon.get(f"/api/{kind}/{slug}").status_code == 404
        assert all(e["id"] != key for e in anon.get(f"/api/{kind}").json())
        assert anon.get(f"/api/entities?ids={key}").json() == []
        assert anon.get(f"/api/{kind}/{key}/backlinks").json() == []
    index = anon.get("/api/slugs").json()
    assert index["slugs"] == {
        "neighbors": ["mochi"],
        "gallery": ["starlit-koi", "ember-firefly", "moon-melon"],
        "furniture": ["moon-lamp"],
        "clothing": [],
        "recipes": ["moon-lamp-recipe"],
        "starsea": ["pearl-shoal"],
        "currencies": [],
        "shops": [],
        "starsea-call": [],
        "furniture-sets": [],
        "outfit-sets": [],
        "items": [],
        "islets": [],
        "guides": [],
        "wiki": [],
        "news": [],
    }
    updates = anon.get("/api/updates").json()
    assert [u["id"] for u in updates] == ["upd-001"]
    assert updates[0]["target"]["id"] == updates[0]["entity"]["id"] == "critter.starlit-koi"


def test_siblings_are_the_neighbors_in_the_public_list(anon, seeded):
    checked = 0
    for kind in ENTITY_KINDS:
        listed = anon.get(f"/api/{kind}").json()
        for at, entry in enumerate(listed):
            found = anon.get(f"/api/{kind}/{entry['id']}/siblings").json()
            before = listed[at - 1]["id"] if at > 0 else None
            after = listed[at + 1]["id"] if at + 1 < len(listed) else None
            assert (found["prev"] or {}).get("id") == before, entry["id"]
            assert (found["next"] or {}).get("id") == after, entry["id"]
            checked += 1
    assert checked > 5
    assert anon.get("/api/critter/critter.starlit-koi/siblings").json()["prev"] is None


def test_siblings_keep_neighbors_and_characters_apart(anon, db, seeded):
    rows = [
        {
            "key": f"neighbor.{name}",
            "kind": "neighbor",
            "visibility": "public",
            "slug": name,
            "name": {"eng": name.title()},
            "game": {"role": role},
        }
        for name, role in [("ada", "npc"), ("bea", "neighbor"), ("cy", "npc"), ("dee", "neighbor")]
    ]
    import_data(db, {"format": 1, "entities": rows})
    db.commit()
    around = anon.get("/api/neighbor/neighbor.cy/siblings").json()
    assert around["prev"]["id"] == "neighbor.ada"
    assert around["next"] is None
    around = anon.get("/api/neighbor/neighbor.bea/siblings").json()
    assert around["prev"]["id"] == "neighbor.mochi"
    assert around["next"]["id"] == "neighbor.dee"


def test_siblings_of_an_unknown_or_hidden_entry_are_empty(anon, seeded):
    assert anon.get("/api/critter/critter.nope/siblings").json() == {"prev": None, "next": None}
    assert anon.get("/api/nonsense/x/siblings").status_code == 404


def test_refs_to_hidden_entities_are_scrubbed(anon, seeded):
    mochi = anon.get("/api/neighbor/mochi").json()
    assert mochi["lovedGifts"] == [{"kind": "critter", "id": "critter.starlit-koi"}]
    assert mochi["likedGifts"] == [{"kind": "furniture", "id": "furniture.moon-lamp"}]
    recipe = anon.get("/api/recipe/moon-lamp-recipe").json()
    assert recipe["materials"] == [
        {"item": {"kind": "critter", "id": "critter.starlit-koi"}, "qty": 1}
    ]
    koi = anon.get("/api/critter/starlit-koi").json()
    assert koi["spawn"] == [
        {"biomes": [{"kind": "planetoid", "id": "planetoid.pearl-shoal"}], "hours": [[19, 4]]}
    ]
    groups = anon.get("/api/planetoid/planetoid.pearl-shoal/backlinks").json()
    assert {g["relation"]: [e["slug"] for e in g["entities"]] for g in groups} == {
        "spawnsHere": ["starlit-koi", "ember-firefly"]
    }


SHOP_ROWS = [
    {
        "key": "currency.moon-coin",
        "kind": "currency",
        "visibility": "public",
        "slug": "moon-coin",
        "name": {"eng": "Moon Coin"},
        "description": {"eng": "The everyday coin."},
        "game": {},
    },
    {
        "key": "shop.corner-store",
        "kind": "shop",
        "visibility": "public",
        "slug": "corner-store",
        "name": {"eng": "Corner Store"},
        "description": {"eng": "A little bit of everything."},
        "game": {
            "keeper": {"kind": "neighbor", "id": "neighbor.mochi"},
            "currencies": [{"kind": "currency", "id": "currency.moon-coin"}],
            "stock": {"table": "shops", "prefix": "corner-"},
        },
    },
    {
        "key": "shop.back-room",
        "kind": "shop",
        "visibility": "held",
        "slug": "back-room",
        "name": {"eng": "Back Room"},
        "description": {"eng": "Not confirmed yet."},
        "game": {
            "keeper": {"kind": "neighbor", "id": "neighbor.mochi"},
            "currencies": [{"kind": "currency", "id": "currency.moon-coin"}],
        },
    },
]


def relations(client, url: str) -> dict[str, list[str]]:
    return {g["relation"]: [e["slug"] for e in g["entities"]] for g in client.get(url).json()}


def test_a_shop_carries_its_keeper_currencies_and_stock(anon, db, seeded):
    import_data(db, {"format": 1, "entities": SHOP_ROWS})
    db.commit()

    shop = anon.get("/api/shop/corner-store").json()
    assert shop["keeper"] == {"kind": "neighbor", "id": "neighbor.mochi"}
    assert shop["currencies"] == [{"kind": "currency", "id": "currency.moon-coin"}]
    assert shop["stock"] == {"table": "shops", "prefix": "corner-"}
    assert [e["slug"] for e in anon.get("/api/shop").json()] == ["corner-store"]
    assert anon.get("/api/slugs").json()["slugs"]["shops"] == ["corner-store"]


def test_a_neighbor_links_back_to_the_shops_they_run(anon, db, seeded):
    import_data(db, {"format": 1, "entities": SHOP_ROWS})
    db.commit()

    assert relations(anon, "/api/neighbor/neighbor.mochi/backlinks")["runs"] == ["corner-store"]
    assert "runs" not in relations(anon, "/api/currency/currency.moon-coin/backlinks")


def test_a_currency_links_back_to_the_shops_that_take_it(anon, db, seeded):
    import_data(db, {"format": 1, "entities": SHOP_ROWS})
    db.commit()

    assert relations(anon, "/api/currency/currency.moon-coin/backlinks") == {
        "acceptedAt": ["corner-store"]
    }
    assert "acceptedAt" not in relations(anon, "/api/neighbor/neighbor.mochi/backlinks")


BANNER_ROWS = [
    SHOP_ROWS[0],
    {
        "key": "banner.lantern-night",
        "kind": "banner",
        "visibility": "public",
        "slug": "lantern-night",
        "name": {"eng": "Lantern Night"},
        "description": {"eng": "A pool of paper lamps."},
        "game": {
            "currencies": [{"kind": "currency", "id": "currency.moon-coin"}],
            "tables": [
                {"table": "starsea-call-pools", "section": "pool-1"},
                {"table": "starsea-call-pools", "section": "exchange-1"},
            ],
            "featured": [
                {"kind": "furniture", "id": "furniture.moon-lamp"},
                {"kind": "furniture", "id": "furniture.nebula-throne"},
            ],
            "status": "permanent",
        },
    },
    {
        "key": "banner.first-light",
        "kind": "banner",
        "visibility": "public",
        "slug": "first-light",
        "name": {"eng": "First Light"},
        "description": {"eng": "The opening pool."},
        "game": {},
    },
    {
        "key": "banner.unannounced",
        "kind": "banner",
        "visibility": "held",
        "slug": "unannounced",
        "name": {"eng": "Unannounced"},
        "description": {"eng": "Not confirmed yet."},
        "game": {
            "currencies": [{"kind": "currency", "id": "currency.moon-coin"}],
            "featured": [{"kind": "furniture", "id": "furniture.moon-lamp"}],
        },
    },
]


def test_a_banner_carries_its_cost_tables_featured_items_and_status(anon, db, seeded):
    import_data(db, {"format": 1, "entities": BANNER_ROWS})
    db.commit()

    banner = anon.get("/api/banner/lantern-night").json()
    assert banner["currencies"] == [{"kind": "currency", "id": "currency.moon-coin"}]
    assert banner["tables"] == [
        {"table": "starsea-call-pools", "section": "pool-1"},
        {"table": "starsea-call-pools", "section": "exchange-1"},
    ]
    assert banner["featured"] == [{"kind": "furniture", "id": "furniture.moon-lamp"}]
    assert banner["status"] == "permanent"
    assert [e["slug"] for e in anon.get("/api/banner").json()] == ["lantern-night", "first-light"]
    assert anon.get("/api/slugs").json()["slugs"]["starsea-call"] == [
        "lantern-night",
        "first-light",
    ]


def test_a_banner_with_no_facts_is_current_and_empty(anon, db, seeded):
    import_data(db, {"format": 1, "entities": BANNER_ROWS})
    db.commit()

    banner = anon.get("/api/banner/first-light").json()
    assert banner["status"] == "current"
    assert banner["currencies"] == banner["tables"] == banner["featured"] == []


def test_an_item_links_back_to_the_banners_that_feature_it(anon, db, seeded):
    import_data(db, {"format": 1, "entities": BANNER_ROWS})
    db.commit()

    links = relations(anon, "/api/furniture/furniture.moon-lamp/backlinks")
    assert links["featuredIn"] == ["lantern-night"]
    assert "featuredIn" not in relations(anon, "/api/currency/currency.moon-coin/backlinks")


def test_a_currency_links_back_to_the_banners_that_cost_it(anon, db, seeded):
    import_data(db, {"format": 1, "entities": BANNER_ROWS})
    db.commit()

    assert relations(anon, "/api/currency/currency.moon-coin/backlinks") == {
        "spentOn": ["lantern-night"]
    }
    assert "spentOn" not in relations(anon, "/api/furniture/furniture.moon-lamp/backlinks")


SET_ROWS = [
    {
        "key": "clothing.stage-cap",
        "kind": "clothing",
        "visibility": "public",
        "slug": "stage-cap",
        "name": {"eng": "Stage Cap"},
        "description": {"eng": "A cap for the spotlight."},
        "game": {"category": "hat"},
    },
    {
        "key": "furniture-set.moonlit-room",
        "kind": "furniture-set",
        "visibility": "public",
        "slug": "moonlit-room",
        "name": {"eng": "Moonlit Room"},
        "description": {"eng": "Lamps and seats for a quiet night."},
        "game": {
            "pieces": [
                {"kind": "furniture", "id": "furniture.moon-lamp"},
                {"kind": "furniture", "id": "furniture.nebula-throne"},
            ],
        },
    },
    {
        "key": "furniture-set.empty-room",
        "kind": "furniture-set",
        "visibility": "public",
        "slug": "empty-room",
        "name": {"eng": "Empty Room"},
        "description": {"eng": "Nothing in it yet."},
        "game": {},
    },
    {
        "key": "furniture-set.unannounced-room",
        "kind": "furniture-set",
        "visibility": "held",
        "slug": "unannounced-room",
        "name": {"eng": "Unannounced Room"},
        "description": {"eng": "Not confirmed yet."},
        "game": {"pieces": [{"kind": "furniture", "id": "furniture.moon-lamp"}]},
    },
    {
        "key": "outfit-set.stage-night",
        "kind": "outfit-set",
        "visibility": "public",
        "slug": "stage-night",
        "name": {"eng": "Stage Night"},
        "description": {"eng": "An outfit for the spotlight."},
        "game": {"pieces": [{"kind": "clothing", "id": "clothing.stage-cap"}]},
    },
]


def test_a_set_carries_its_public_pieces_in_order(anon, db, seeded):
    import_data(db, {"format": 1, "entities": SET_ROWS})
    db.commit()

    room = anon.get("/api/furniture-set/moonlit-room").json()
    assert room["id"] == "furniture-set.moonlit-room"
    assert room["kind"] == "furniture-set"
    assert room["pieces"] == [{"kind": "furniture", "id": "furniture.moon-lamp"}]
    assert anon.get("/api/furniture-set/empty-room").json()["pieces"] == []
    outfit = anon.get("/api/outfit-set/stage-night").json()
    assert outfit["pieces"] == [{"kind": "clothing", "id": "clothing.stage-cap"}]
    assert [e["slug"] for e in anon.get("/api/furniture-set").json()] == [
        "moonlit-room",
        "empty-room",
    ]
    assert [e["slug"] for e in anon.get("/api/outfit-set").json()] == ["stage-night"]
    slugs = anon.get("/api/slugs").json()["slugs"]
    assert slugs["furniture-sets"] == ["moonlit-room", "empty-room"]
    assert slugs["outfit-sets"] == ["stage-night"]
    assert anon.get("/api/furniture-set/unannounced-room").status_code == 404


def test_sets_resolve_by_their_hyphenated_keys(anon, db, seeded):
    import_data(db, {"format": 1, "entities": SET_ROWS})
    db.commit()

    found = anon.get("/api/entities?ids=outfit-set.stage-night,furniture-set.moonlit-room").json()
    assert [(e["kind"], e["slug"]) for e in found] == [
        ("outfit-set", "stage-night"),
        ("furniture-set", "moonlit-room"),
    ]
    assert anon.get("/api/furniture-set/furniture-set.moonlit-room/backlinks").json() == []


def test_a_piece_links_back_to_the_sets_it_is_part_of(anon, db, seeded):
    import_data(db, {"format": 1, "entities": SET_ROWS})
    db.commit()

    assert relations(anon, "/api/furniture/furniture.moon-lamp/backlinks")["partOf"] == [
        "moonlit-room"
    ]
    assert relations(anon, "/api/clothing/clothing.stage-cap/backlinks") == {
        "partOf": ["stage-night"]
    }
    assert "partOf" not in relations(anon, "/api/neighbor/neighbor.mochi/backlinks")


def test_a_set_cannot_list_something_that_is_not_an_entry(db, seeded):
    row = {**SET_ROWS[4], "game": {"pieces": [{"kind": "wardrobe", "id": "clothing.stage-cap"}]}}
    with pytest.raises(ImportError_, match="pieces"):
        import_data(db, {"format": 1, "entities": [row]})


ITEM_ROWS = [
    {
        "key": "item.tin-shovel",
        "kind": "item",
        "visibility": "public",
        "slug": "tin-shovel",
        "name": {"eng": "Tin Shovel"},
        "description": {"eng": "A light shovel for soft ground."},
        "game": {"category": "tool", "sellPrice": 120, "buyPrice": 480},
    },
    {
        "key": "item.lamp-crate",
        "kind": "item",
        "visibility": "public",
        "slug": "lamp-crate",
        "name": {"eng": "Lamp Crate"},
        "description": {"eng": "A crate with a lamp and something to dig with."},
        "game": {
            "category": "gift-box",
            "contents": [
                {"item": {"kind": "furniture", "id": "furniture.moon-lamp"}, "qty": 1},
                {"item": {"kind": "item", "id": "item.tin-shovel"}, "qty": 2},
            ],
            "related": [{"kind": "item", "id": "item.tin-shovel"}],
        },
    },
    {
        "key": "item.sealed-crate",
        "kind": "item",
        "visibility": "held",
        "slug": "sealed-crate",
        "name": {"eng": "Sealed Crate"},
        "description": {"eng": "Not confirmed yet."},
        "game": {
            "contents": [{"item": {"kind": "furniture", "id": "furniture.moon-lamp"}, "qty": 1}]
        },
    },
    {
        "key": "recipe.tin-shovel-recipe",
        "kind": "recipe",
        "visibility": "public",
        "slug": "tin-shovel-recipe",
        "name": {"eng": "Tin Shovel Recipe"},
        "description": {"eng": "How to make a tin shovel."},
        "game": {"output": {"kind": "item", "id": "item.tin-shovel"}},
    },
    {
        "key": "recipe.crate-lantern-recipe",
        "kind": "recipe",
        "visibility": "public",
        "slug": "crate-lantern-recipe",
        "name": {"eng": "Crate Lantern Recipe"},
        "description": {"eng": "A lantern made from a crate."},
        "game": {
            "output": {"kind": "furniture", "id": "furniture.moon-lamp"},
            "materials": [{"item": {"kind": "item", "id": "item.lamp-crate"}, "qty": 1}],
        },
    },
]


def test_an_item_carries_its_category_prices_contents_and_related(anon, db, seeded):
    import_data(db, {"format": 1, "entities": ITEM_ROWS})
    db.commit()

    shovel = anon.get("/api/item/tin-shovel").json()
    assert shovel["id"] == "item.tin-shovel"
    assert shovel["kind"] == "item"
    assert shovel["category"] == "tool"
    assert shovel["sellPrice"] == {"game": 120, "value": 120}
    assert shovel["buyPrice"] == {"game": 480, "value": 480}
    assert shovel["contents"] == shovel["related"] == []
    crate = anon.get("/api/item/lamp-crate").json()
    assert crate["category"] == "gift-box"
    assert crate["sellPrice"] == {"value": None}
    assert crate["contents"] == [
        {"item": {"kind": "furniture", "id": "furniture.moon-lamp"}, "qty": 1},
        {"item": {"kind": "item", "id": "item.tin-shovel"}, "qty": 2},
    ]
    assert crate["related"] == [{"kind": "item", "id": "item.tin-shovel"}]
    assert [e["slug"] for e in anon.get("/api/item").json()] == ["tin-shovel", "lamp-crate"]
    assert [e["slug"] for e in anon.get("/api/item?category=gift-box").json()] == ["lamp-crate"]
    assert anon.get("/api/slugs").json()["slugs"]["items"] == ["tin-shovel", "lamp-crate"]
    assert anon.get("/api/item/sealed-crate").status_code == 404


def test_an_entry_links_back_to_the_items_that_contain_it(anon, db, seeded):
    import_data(db, {"format": 1, "entities": ITEM_ROWS})
    db.commit()

    assert relations(anon, "/api/furniture/furniture.moon-lamp/backlinks")["containedIn"] == [
        "lamp-crate"
    ]
    assert relations(anon, "/api/item/item.tin-shovel/backlinks") == {
        "craftedFrom": ["tin-shovel-recipe"],
        "containedIn": ["lamp-crate"],
    }
    assert "containedIn" not in relations(anon, "/api/furniture/furniture.nebula-throne/backlinks")


def test_an_item_links_back_to_the_recipes_that_use_it(anon, db, seeded):
    import_data(db, {"format": 1, "entities": ITEM_ROWS})
    db.commit()

    assert relations(anon, "/api/item/item.lamp-crate/backlinks") == {
        "usedIn": ["crate-lantern-recipe"]
    }


def test_an_item_cannot_have_an_unknown_category_or_malformed_contents(db, seeded):
    odd = {**ITEM_ROWS[0], "game": {"category": "weapon"}}
    with pytest.raises(ImportError_, match="category"):
        import_data(db, {"format": 1, "entities": [odd]})
    loose = {**ITEM_ROWS[1], "game": {"contents": [{"kind": "item", "id": "item.tin-shovel"}]}}
    with pytest.raises(ImportError_, match="contents"):
        import_data(db, {"format": 1, "entities": [loose]})


ISLET_ROWS = [
    {
        "key": "islet.ember-reef",
        "kind": "islet",
        "visibility": "public",
        "slug": "ember-reef",
        "name": {"eng": "Ember Reef"},
        "description": {"eng": "A warm reef where koi gather."},
        "game": {
            "zone": {"table": "islets", "section": "zone-1"},
            "galaxy": "hexia",
            "type": "saltwater-fish",
            "unlock": {"eng": "Sail past the first lighthouse."},
            "tiers": {"eng": "Tier 1: 80%, Tier 2: 20%"},
            "creatures": [
                {"kind": "critter", "id": "critter.starlit-koi"},
                {"kind": "critter", "id": "critter.void-ray"},
            ],
            "specialties": [{"kind": "crop", "id": "crop.moon-melon"}],
        },
    },
    {
        "key": "islet.melon-key",
        "kind": "islet",
        "visibility": "public",
        "slug": "melon-key",
        "name": {"eng": "Melon Key"},
        "description": {"eng": "A sandbar with a melon patch."},
        "game": {"type": "crop", "specialties": [{"kind": "crop", "id": "crop.moon-melon"}]},
    },
    {
        "key": "islet.mochi-landing",
        "kind": "islet",
        "visibility": "public",
        "slug": "mochi-landing",
        "name": {"eng": "Mochi Landing"},
        "description": {"eng": "Somebody is waiting on the pier."},
        "game": {"type": "encounter", "neighbor": {"kind": "neighbor", "id": "neighbor.mochi"}},
    },
    {
        "key": "islet.drifting-rock",
        "kind": "islet",
        "visibility": "public",
        "slug": "drifting-rock",
        "name": {"eng": "Drifting Rock"},
        "description": {"eng": "Nothing is known about it."},
        "game": {},
    },
    {
        "key": "islet.sunken-pier",
        "kind": "islet",
        "visibility": "held",
        "slug": "sunken-pier",
        "name": {"eng": "Sunken Pier"},
        "description": {"eng": "Not confirmed yet."},
        "game": {
            "type": "encounter",
            "creatures": [{"kind": "critter", "id": "critter.starlit-koi"}],
            "neighbor": {"kind": "neighbor", "id": "neighbor.mochi"},
        },
    },
]


def test_an_islet_carries_its_zone_type_unlock_and_what_lives_there(anon, db, seeded):
    import_data(db, {"format": 1, "entities": ISLET_ROWS})
    db.commit()

    reef = anon.get("/api/islet/ember-reef").json()
    assert reef["id"] == "islet.ember-reef"
    assert reef["kind"] == "islet"
    assert reef["zone"] == {"table": "islets", "section": "zone-1"}
    assert reef["galaxy"] == "hexia"
    assert reef["type"] == "saltwater-fish"
    assert reef["unlock"]["value"] == {"eng": "Sail past the first lighthouse."}
    assert reef["tiers"] == {"eng": "Tier 1: 80%, Tier 2: 20%"}
    assert reef["creatures"] == [{"kind": "critter", "id": "critter.starlit-koi"}]
    assert reef["specialties"] == [{"kind": "crop", "id": "crop.moon-melon"}]
    assert "neighbor" not in reef
    landing = anon.get("/api/islet/mochi-landing").json()
    assert landing["type"] == "encounter"
    assert landing["neighbor"] == {"kind": "neighbor", "id": "neighbor.mochi"}
    assert [e["slug"] for e in anon.get("/api/islet").json()] == [
        "ember-reef",
        "melon-key",
        "mochi-landing",
        "drifting-rock",
    ]
    assert anon.get("/api/slugs").json()["slugs"]["islets"] == [
        "ember-reef",
        "melon-key",
        "mochi-landing",
        "drifting-rock",
    ]
    assert anon.get("/api/islet/sunken-pier").status_code == 404


def test_an_islet_with_no_facts_is_of_no_particular_type_and_empty(anon, db, seeded):
    import_data(db, {"format": 1, "entities": ISLET_ROWS})
    db.commit()

    rock = anon.get("/api/islet/drifting-rock").json()
    assert rock["type"] == "other"
    assert rock["creatures"] == rock["specialties"] == []
    assert rock["unlock"] == {"value": None}
    assert "zone" not in rock
    assert "galaxy" not in rock
    assert "tiers" not in rock


def test_an_entry_links_back_to_the_islets_it_is_found_on(anon, db, seeded):
    import_data(db, {"format": 1, "entities": ISLET_ROWS})
    db.commit()

    assert relations(anon, "/api/critter/critter.starlit-koi/backlinks")["onIslets"] == [
        "ember-reef"
    ]
    assert relations(anon, "/api/crop/crop.moon-melon/backlinks") == {
        "onIslets": ["ember-reef", "melon-key"]
    }
    assert "onIslets" not in relations(anon, "/api/critter/critter.ember-firefly/backlinks")
    assert "onIslets" not in relations(anon, "/api/neighbor/neighbor.mochi/backlinks")


def test_a_neighbor_links_back_to_the_islet_they_are_met_on(anon, db, seeded):
    import_data(db, {"format": 1, "entities": ISLET_ROWS})
    db.commit()

    assert relations(anon, "/api/neighbor/neighbor.mochi/backlinks")["encounterAt"] == [
        "mochi-landing"
    ]
    assert "encounterAt" not in relations(anon, "/api/critter/critter.starlit-koi/backlinks")


def test_an_islet_cannot_have_an_unknown_type_or_meet_something_that_is_no_neighbor(db, seeded):
    odd = {**ISLET_ROWS[1], "game": {"type": "volcano"}}
    with pytest.raises(ImportError_, match="type"):
        import_data(db, {"format": 1, "entities": [odd]})
    crowd = {
        **ISLET_ROWS[2],
        "game": {"neighbor": {"kind": "critter", "id": "critter.starlit-koi"}},
    }
    with pytest.raises(ImportError_, match="neighbor"):
        import_data(db, {"format": 1, "entities": [crowd]})


def test_entity_shape_and_value_merge(anon, seeded):
    firefly = anon.get("/api/critter/ember-firefly").json()
    assert firefly["sellPrice"] == {"game": 300, "override": 280, "value": 280}
    assert firefly["rarity"] == {"value": None}
    koi = anon.get("/api/critter/starlit-koi").json()
    assert koi["sellPrice"] == {"game": 450, "value": 450}
    assert koi == {
        "id": "critter.starlit-koi",
        "slug": "starlit-koi",
        "kind": "critter",
        "catalogNo": koi["catalogNo"],
        "name": {"eng": "Starlit Koi", "jpn": "ほしあかりゴイ"},
        "description": {"eng": "A graceful koi whose scales shimmer."},
        "visibility": "public",
        "addedInPatch": "0.1",
        "category": "fish",
        "rarity": {"game": 3, "value": 3},
        "sellPrice": {"game": 450, "value": 450},
        "spawn": koi["spawn"],
        "cooksInto": [],
        "extra": [],
    }
    melon = anon.get("/api/crop/moon-melon").json()
    assert melon["regrows"] == {"game": False, "value": False}
    assert melon["seedPrice"] == {"value": None}
    lamp = anon.get("/api/furniture/moon-lamp").json()
    assert lamp["recipe"] == {"kind": "recipe", "id": "recipe.moon-lamp-recipe"}
    assert lamp["size"]["value"] == {"w": 1, "h": 1}


def test_list_filters_sort_and_paging(anon, seeded):
    assert [e["slug"] for e in anon.get("/api/critter").json()] == ["starlit-koi", "ember-firefly"]
    assert [e["slug"] for e in anon.get("/api/critter?category=bug").json()] == ["ember-firefly"]
    assert [e["slug"] for e in anon.get("/api/critter?q=KOI").json()] == ["starlit-koi"]
    assert [e["slug"] for e in anon.get("/api/critter?q=ほし&locale=jpn").json()] == ["starlit-koi"]
    by_name = anon.get("/api/critter?sort=name").json()
    assert [e["slug"] for e in by_name] == ["ember-firefly", "starlit-koi"]
    assert [e["slug"] for e in anon.get("/api/critter?limit=1&offset=1").json()] == [
        "ember-firefly"
    ]
    assert anon.get("/api/critter?q=100%25").json() == []
    assert anon.get("/api/nonsense").status_code == 404


def test_entities_by_ids_keeps_order(anon, seeded):
    ids = "crop.moon-melon,critter.void-ray,critter.starlit-koi,crop.nope"
    assert [e["id"] for e in anon.get(f"/api/entities?ids={ids}").json()] == [
        "crop.moon-melon",
        "critter.starlit-koi",
    ]


CONTROL_ONLY = ["\x00", "\x00\x00", "\x01\x1f", "\x7f\x9f", " \x00 ", "\t\r\n"]


@pytest.mark.parametrize("typed", ["", *CONTROL_ONLY])
def test_search_for_nothing_readable_finds_nothing(anon, seeded, typed):
    for base in ("/api", "/v1"):
        found = anon.get(f"{base}/search", params={"q": typed})
        assert found.status_code == 200
        assert found.json()["total"] == 0
        assert found.json()["groups"] == []
        assert found.json()["data"] == []
        passages = anon.get(f"{base}/retrieve", params={"q": typed})
        assert passages.status_code == 200
        assert passages.json()["chunks"] == []


def test_control_characters_do_not_change_what_a_search_finds(anon, seeded):
    plain = anon.get("/api/search", params={"q": "moon lamp"}).json()
    assert plain["total"] > 0
    for typed in ("moon\x00 lamp", "\x00moon lamp\x01", "moon\tlamp", "moon\r\nlamp"):
        found = anon.get("/api/search", params={"q": typed}).json()
        assert found["groups"] == plain["groups"]
        assert found["query"] == "moon lamp"


@pytest.mark.parametrize("typed", CONTROL_ONLY)
def test_every_other_list_with_a_query_survives_control_characters(anon, login, seeded, typed):
    admin = login("admin")
    for path in (
        "/api/critter",
        "/v1/critter",
        "/api/editor/blueprints/list",
        "/api/editor/questions/list",
        "/api/editor/trades/list",
        "/api/editor/ask/log",
        "/api/editor/ask/log.csv",
    ):
        for wanted in (typed, f"zz{typed}zz"):
            assert admin.get(path, params={"q": wanted}).status_code == 200, (path, wanted)


@pytest.mark.parametrize("typed", ["%00", "a%00b", "%01", "%1f", "%7f", "%C2%85"])
@pytest.mark.parametrize("base", ["/api", "/v1"])
def test_control_characters_in_a_path_are_not_found(anon, seeded, base, typed):
    for path in ("critter", "datasets", "datasets/mentions", "page", "news", "nothing-here"):
        answer = anon.get(f"{base}/{path}/{typed}")
        assert answer.status_code == 404, path
        assert answer.json()["detail"]


@pytest.mark.parametrize("typed", ["%00", "a%00b", "%01", "%7f", "%C2%85"])
@pytest.mark.parametrize("base", ["/api", "/v1"])
def test_control_characters_in_a_parameter_are_refused(anon, seeded, base, typed):
    for query in (
        f"critter?category={typed}",
        f"critter?locale={typed}",
        f"entities?ids=critter.koi,{typed}",
        f"news?since={typed}",
        f"icons?group={typed}",
        f"critter?{typed}=1",
        f"critter?q=koi&category={typed}",
    ):
        answer = anon.get(f"{base}/{query}")
        assert answer.status_code == 400, query
        assert "control character" in answer.json()["detail"]


def test_control_characters_are_refused_on_the_editor_routes(anon, seeded):
    for query in ("creator", "piece"):
        assert anon.get(f"/api/editor/blueprints/list?{query}=%00").status_code == 400
    assert anon.get("/api/editor/blueprints/%00").status_code == 404
    assert anon.post("/api/editor/%00", json={}).status_code == 404


def test_a_refused_v1_request_can_be_read_by_any_site(anon, seeded):
    answer = anon.get("/v1/critter?category=%00", headers={"Origin": "https://example.org"})
    assert answer.status_code == 400
    assert answer.headers["access-control-allow-origin"] == "*"
    assert "cache-control" not in answer.headers


def test_readable_requests_are_left_alone(anon, seeded):
    everything = anon.get("/api/critter").json()
    assert anon.get("/api/critter?category=").json() == everything
    assert anon.get("/api/critter?unknown=%E3%83%A2%E3%83%81+%25").json() == everything
    assert anon.get("/api/critter?category=a%0Ab").json() == []
    named = everything[0]["slug"]
    assert anon.get(f"/api/critter/{named}").status_code == 200
    assert anon.get("/api/search", params={"q": "モチ"}).json()["groups"]


def _raw_query(query: bytes) -> tuple[int, dict[str, str]]:
    seen: dict[str, str] = {}
    statuses: list[int] = []

    async def route(scope, receive, send):
        seen.update(Request(scope).query_params)
        await Response()(scope, receive, send)

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        if message["type"] == "http.response.start":
            statuses.append(message["status"])

    scope = {
        "type": "http",
        "method": "GET",
        "path": "/v1/critter",
        "headers": [],
        "query_string": query,
    }
    anyio.run(ReadableRequests(route), scope, receive, send)
    return statuses[0], seen


@pytest.mark.parametrize("typed", ["星", "モチ", "Звезда", "café", "🌟", "👩\u200d🚀"])
def test_text_sent_without_percent_encoding_reaches_the_route_as_typed(typed):
    assert _raw_query(f"name={typed}&q={typed}".encode()) == (200, {"name": typed, "q": typed})


@pytest.mark.parametrize("typed", [b"\xc2\x85", b"a\xc2\x9fb", "星".encode() + b"%C2%80", b"%00"])
def test_control_characters_are_refused_however_they_are_sent(typed):
    assert _raw_query(b"name=" + typed) == (400, {})


def test_bytes_that_are_not_text_are_not_an_error():
    status, seen = _raw_query(b"name=a\xff")
    assert status == 200 and seen == {"name": "a\ufffd"}


def test_search_shape_and_ranking(anon, seeded):
    body = anon.get("/api/search?q=moon&lang=eng").json()
    assert body["query"] == "moon" and body["locale"] == "eng"
    assert body["total"] == sum(len(g["results"]) for g in body["groups"])
    first = body["groups"][0]["results"][0]
    assert first["name"].lower().startswith("moon")
    lamp = next(r for g in body["groups"] for r in g["results"] if r["slug"] == "moon-lamp")
    assert lamp == {
        "ref": {"kind": "furniture", "id": "furniture.moon-lamp"},
        "id": "furniture.moon-lamp",
        "kind": "furniture",
        "slug": "moon-lamp",
        "name": "Moon Lamp",
        "description": "A paper lamp.",
        "href": "/furniture/moon-lamp",
        "catalogNo": lamp["catalogNo"],
        "art": {"id": "furniture.moon-lamp", "kind": "furniture", "category": "functional"},
        "category": "functional",
    }
    japanese = anon.get("/api/search?q=モチ&lang=jpn").json()
    assert japanese["groups"][0]["results"][0]["name"] == "モチ"
    assert (
        anon.get("/api/search?q=mochi&lang=jpn").json()["groups"][0]["results"][0]["name"] == "モチ"
    )
    assert anon.get("/api/search?q=%20%20").json()["groups"] == []
    slugs = [
        r["slug"] for g in anon.get("/api/search?q=bak").json()["groups"] for r in g["results"]
    ]
    assert slugs == ["mochi"]


def test_releasing_the_output_releases_its_recipe(anon, seeded, db):
    throne = db.scalar(select(Entity).where(Entity.key == "furniture.nebula-throne"))
    throne.visibility = "public"
    db.commit()
    assert anon.get("/api/recipe/nebula-throne-recipe").status_code == 200
    assert anon.get("/api/furniture/nebula-throne").json()["recipe"]["id"] == (
        "recipe.nebula-throne-recipe"
    )


def test_v1_mirrors_the_public_api_and_is_open(anon, seeded):
    index = anon.get("/v1").json()
    assert index["kinds"] == list(ENTITY_KINDS)
    listed = anon.get("/v1/critter", headers={"Origin": "https://example.org"})
    assert listed.status_code == 200
    assert listed.json() == anon.get("/api/critter").json()
    assert listed.headers["access-control-allow-origin"] == "*"
    assert "access-control-allow-credentials" not in listed.headers
    assert listed.headers["cache-control"].startswith("public, max-age=")
    assert (
        "access-control-allow-origin"
        not in anon.get("/api/critter", headers={"Origin": "https://example.org"}).headers
    )


def test_v1_export_holds_only_public_entries(anon, seeded):
    body = anon.get("/v1/export").json()
    assert set(body) == set(ENTITY_KINDS)
    for kind in ENTITY_KINDS:
        assert body[kind] == anon.get(f"/api/{kind}").json()
    text = json.dumps(body)
    for marker in HIDDEN_MARKERS:
        assert marker not in text


def test_v1_is_rate_limited(anon, seeded, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "read_rate_limit_per_minute", 3)
    caller = {"X-Real-IP": "203.0.113.9"}
    codes = [anon.get("/v1/health", headers=caller).status_code for _ in range(5)]
    assert codes == [200, 200, 200, 429, 429]
    assert anon.get("/v1/health", headers={"X-Real-IP": "203.0.113.10"}).status_code == 200


def test_docs_list_only_v1(anon):
    paths = anon.get("/openapi.json").json()["paths"]
    assert paths and all(p.startswith("/v1") for p in paths)


def test_metrics_count_by_fixed_labels_only(anon, seeded):
    anon.get("/v1/critter/starlit-koi")
    anon.get("/api/critter/starlit-koi")
    anon.get("/v1/critter/no-such-thing")
    anon.get("/api/search?q=koi&lang=eng")
    anon.get("/api/search?q=zzzzzz&lang=eng")
    text = anon.get("/metrics").text
    assert 'mp_entity_views_total{kind="critter",surface="v1"}' in text
    assert 'mp_entity_views_total{kind="critter",surface="site"}' in text
    assert 'mp_search_queries_total{lang="eng",outcome="hit"}' in text
    assert 'mp_search_queries_total{lang="eng",outcome="empty"}' in text
    assert 'handler="/v1/{kind}/{slug}"' in text
    assert "no-such-thing" not in text and "zzzzzz" not in text and "starlit-koi" not in text


def test_v1_limits_are_counted_per_endpoint(anon, seeded, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "read_rate_limit_per_minute", 2)
    caller = {"X-Real-IP": "203.0.113.20"}
    assert [anon.get("/v1/critter", headers=caller).status_code for _ in range(3)] == [
        200,
        200,
        429,
    ]
    assert anon.get("/v1/furniture", headers=caller).status_code == 200
    assert anon.get("/v1/critter/starlit-koi", headers=caller).status_code == 200
    assert anon.get("/v1/search?q=koi", headers=caller).status_code == 200


def test_v1_export_is_limited_per_hour(anon, seeded, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "export_rate_limit_per_hour", 2)
    caller = {"X-Real-IP": "203.0.113.21"}
    codes = [anon.get("/v1/export", headers=caller).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    refused = anon.get("/v1/export", headers=caller)
    assert int(refused.headers["retry-after"]) > 60
    assert anon.get("/v1/export", headers={"X-Real-IP": "203.0.113.22"}).status_code == 200


def test_rate_limits_endpoint_reports_what_is_in_force(anon):
    body = anon.get("/v1/rate-limits").json()
    assert body["per_endpoint"] is True
    assert [(row["limit"], row["per"]) for row in body["limits"][:3]] == [
        (300, "minute"),
        (10, "hour"),
        (3, "minute"),
    ]
    assert body["limits"][3]["per"] == "minute" and body["limits"][3]["counted_by"] == "account"


def test_data_tables_are_listed_and_served(db, anon):
    table = {
        "title": {"eng": "Achievements"},
        "intro": {"eng": "Every achievement."},
        "sections": [{"id": "all", "title": {"eng": "All"}, "columns": [], "rows": [{}, {}]}],
    }
    import_data(db, {"format": 1, "entities": [], "datasets": {"achievements": table, "raw": [1]}})
    db.commit()
    listed = anon.get("/api/datasets").json()
    assert [(row["key"], row["rows"]) for row in listed] == [("achievements", 2)]
    assert listed[0]["title"] == {"eng": "Achievements"}
    assert anon.get("/api/datasets/achievements").json() == table


def test_starsea_call_pools_serve_the_odds_fields(db, anon):
    seed = json.loads(
        (Path(__file__).parent.parent / "seed" / "starsea-call-odds.json").read_text("utf8")
    )
    galactic = seed["pools"]["pool-10001"]
    rows = [
        {
            "item": [{"ref": row["ref"], "name": {"eng": row["name"]}}],
            "quality": {"eng": row["quality"]},
            "duplicate": row["duplicateValue"],
            "dropRate": row["dropRate"],
            "duplicateValue": row["duplicateValue"],
            "rateStatus": row["rateStatus"],
        }
        for row in galactic["rows"]
    ]
    table = {
        "title": {"eng": "Starsea Call pools"},
        "sections": [
            {
                "id": "pool-10001",
                "title": {"eng": "Galactic Dreamseeker"},
                "columns": [],
                "ratesSource": galactic["ratesSource"],
                "rules": galactic["rules"],
                "rows": rows,
            }
        ],
    }
    import_data(db, {"format": 1, "entities": [], "datasets": {"starsea-call-pools": table}})
    db.commit()

    served = anon.get("/v1/datasets/starsea-call-pools").json()
    pool = served["sections"][0]
    assert pool["ratesSource"] == "In-game Curio List and Rules screens, checked 2026-12-21"
    assert pool["rules"]["guarantee"] == {"window": 10, "unit": "call", "tiers": ["set"]}
    assert [tier["baseRate"] for tier in pool["rules"]["tiers"]] == [7.0, 93.0]
    assert pool["rules"]["duplicateCurrency"] == {"name": "Curio Cloth", "expires": False}
    staff = next(
        row for row in pool["rows"] if row["item"][0]["name"]["eng"] == "Dreamseeker's Staff"
    )
    assert (staff["dropRate"], staff["duplicateValue"], staff["rateStatus"]) == (
        0.6825,
        15,
        "confirmed",
    )
    assert abs(sum(row["dropRate"] for row in pool["rows"]) - 100) < 0.01
    assert anon.get("/api/datasets/starsea-call-pools").json() == served


def test_clothing_imports_lists_and_has_a_page(db, anon):
    row = {
        "key": "clothing.60372",
        "gameId": "clothing:60372",
        "kind": "clothing",
        "visibility": "public",
        "name": {"eng": "Leaf Tee", "jpn": "リーフT"},
        "game": {"itemId": 60372, "category": "top", "sellPrice": 120},
    }
    held = {**row, "key": "clothing.1", "gameId": "clothing:1", "visibility": "held"}
    held["name"] = {"eng": "Hidden Hat"}
    import_data(db, {"format": 1, "entities": [row, held]})
    db.commit()
    listed = anon.get("/api/clothing").json()
    assert [(e["id"], e["category"], e["sellPrice"]["value"]) for e in listed] == [
        ("clothing.60372", "top", 120)
    ]
    assert anon.get("/api/clothing/leaf-tee").json()["name"]["jpn"] == "リーフT"
    assert anon.get("/api/clothing/hidden-hat").status_code == 404
    assert anon.get("/api/slugs").json()["slugs"]["clothing"] == ["leaf-tee"]
    found = anon.get("/api/search?q=leaf&lang=eng").json()
    assert found["total"] == 1
    assert found["groups"][0]["results"][0]["href"] == "/clothing/leaf-tee"
    assert anon.get("/api/clothing?category=top").json()[0]["id"] == "clothing.60372"


def test_data_tables_are_searchable_and_linked_from_entries(db, anon, seeded):
    table = {
        "title": {"eng": "Market stalls"},
        "sections": [
            {
                "id": "general",
                "title": {"eng": "General store"},
                "columns": [
                    {"key": "item", "label": {"eng": "Item"}, "type": "items"},
                    {"key": "price", "label": {"eng": "Price"}, "type": "number"},
                ],
                "rows": [
                    {"item": [{"name": {"eng": "Koi"}, "ref": "critter.starlit-koi"}], "price": 5},
                    {"item": [{"name": {"eng": "Glow Lamp"}}], "price": 90},
                ],
            }
        ],
    }
    import_data(db, {"format": 1, "entities": [], "datasets": {"market-stalls": table}})
    db.commit()
    found = anon.get("/api/datasets/mentions/critter.starlit-koi").json()
    assert [(g["key"], g["section"]["id"], len(g["rows"])) for g in found] == [
        ("market-stalls", "general", 1)
    ]
    assert anon.get("/api/datasets/mentions/critter.nope").json() == []
    hits = anon.get("/api/search", params={"q": "glow"}).json()["data"]
    assert hits == [
        {
            "key": "market-stalls",
            "href": "/systems",
            "name": "Glow Lamp",
            "description": "Market stalls · General store",
        }
    ]
    assert anon.get("/api/search", params={"q": "stalls"}).json()["data"][0]["href"] == "/systems"
    assert anon.get("/api/search", params={"q": "“glow lamp”"}).json()["data"] == hits


def test_an_item_page_gets_the_rows_that_name_it_exactly(db, anon, seeded):
    clash = {
        "key": "critter.lamp-crate",
        "kind": "critter",
        "visibility": "public",
        "slug": "lamp-crate-bug",
        "name": {"eng": "Lamp Crate"},
        "description": {"eng": "A bug that shares a name."},
        "game": {"category": "bug"},
    }
    table = {
        "title": {"eng": "Shelves"},
        "sections": [
            {
                "id": "stock",
                "title": {"eng": "Stock"},
                "columns": [
                    {"key": "item", "label": {"eng": "Item"}, "type": "items"},
                    {"key": "price", "label": {"eng": "Price"}, "type": "number"},
                ],
                "rows": [
                    {"item": [{"name": {"eng": " tin SHOVEL "}}], "price": 1},
                    {
                        "item": [{"name": {"eng": "Tin Shovel"}, "ref": "item.tin-shovel"}],
                        "price": 2,
                    },
                    {"item": [{"name": {"eng": "Sealed Crate"}}], "price": 3},
                    {"item": [{"name": {"eng": "Lamp Crate"}}], "price": 4},
                    {"item": [{"name": {"eng": "Tin Shovels"}}], "price": 5},
                ],
            }
        ],
    }
    import_data(
        db,
        {"format": 1, "entities": [*ITEM_ROWS, clash], "datasets": {"shelves": table}},
    )
    db.commit()
    shovel = anon.get("/api/datasets/mentions/item.tin-shovel").json()
    assert [row["price"] for group in shovel for row in group["rows"]] == [1, 2]
    assert anon.get("/api/datasets/mentions/item.lamp-crate").json() == []
    assert anon.get("/api/datasets/mentions/item.sealed-crate").json() == []
    assert anon.get("/api/datasets/mentions/critter.lamp-crate").json() == []


def test_retired_tables_point_search_hits_at_their_new_home():
    assert datatables.table_path("outfit-sets", "sets") == "/outfit-sets"
    assert datatables.table_path("greenmarket-crops") == "/greennote#gn-selling"
    assert datatables.table_path("vignettes", "story") == "/vignettes"
    assert datatables.table_path("daily-tasks", "mingle") == "/dailies#footprints"
    assert datatables.table_path("titles") == "/achievements#titles"
    ranks = "ranks-and-collectibles"
    assert datatables.table_path(ranks, "tool-skins") == "/items"
    assert datatables.table_path(ranks, "minicorner-level") == "/minicorner#ranks"
    assert datatables.table_path("shops", "glenn-offers") == "/shops/glenns-goods#glenn-offers"
    assert (
        datatables.table_path("shops", "prize-kiosk-84")
        == "/shops/galactic-bazaar-prize-kiosk#prize-kiosk-84"
    )
    assert datatables.table_path("shops") == "/shops"
    assert datatables.table_path("currencies") == "/currencies"
    assert datatables.table_path("item-sources", "labels") == "/items"
    assert datatables.table_path("rhythm-game", "ranks") == "/beat-boogie#ranks"
    assert datatables.table_path("neighbor-services", "giftarium") == "/neighbors#services"
    assert datatables.table_path("traffic-quiz") == "/neighbors/harpeno#data-traffic-quiz"
    assert datatables.table_path("quests", "planet-memos") == "/memos"


GAME_LOCALES = [
    "eng",
    "chs",
    "cht",
    "fra",
    "deu",
    "spa",
    "por",
    "rus",
    "jpn",
    "kor",
    "tha",
    "vie",
    "ind",
    "tur",
    "ita",
]


def test_every_game_language_is_a_locale(anon, monkeypatch):
    assert anon.get("/v1").json()["locales"] == GAME_LOCALES
    monkeypatch.delenv("MP_LOCALES")
    assert Settings().locale_list == GAME_LOCALES
    monkeypatch.setenv("MP_LOCALES", "eng, jpn")
    assert Settings().locale_list == ["eng", "jpn"]


def test_names_are_found_in_any_locale_and_text_falls_back_to_english(anon, seeded, db):
    koi = db.scalar(select(Entity).where(Entity.key == "critter.starlit-koi"))
    koi.name = {**koi.name, "fra": "Carpe étoilée", "kor": "별빛 잉어"}
    db.commit()

    def first(query: str, lang: str) -> dict:
        return anon.get(f"/api/search?q={query}&lang={lang}").json()["groups"][0]["results"][0]

    assert first("carpe", "fra")["name"] == "Carpe étoilée"
    assert first("carpe", "eng")["name"] == "Starlit Koi"
    assert first("별빛", "jpn")["name"] == "ほしあかりゴイ"
    assert first("ほしあかり", "kor")["name"] == "별빛 잉어"
    german = first("starlit", "deu")
    assert (german["name"], german["slug"]) == ("Starlit Koi", "starlit-koi")
    assert anon.get("/api/search?q=starlit&lang=deu").json()["locale"] == "deu"
    assert anon.get("/api/search?q=starlit&lang=xyz").json()["locale"] == "eng"
    assert [e["slug"] for e in anon.get("/api/critter?q=étoilée").json()] == ["starlit-koi"]
    assert [e["slug"] for e in anon.get("/api/critter?q=잉어&locale=tha").json()] == ["starlit-koi"]
    by_name = anon.get("/api/critter?sort=name&locale=fra").json()
    assert [e["slug"] for e in by_name] == ["starlit-koi", "ember-firefly"]
    assert anon.get("/v1/export").json()["critter"][0]["name"]["fra"] == "Carpe étoilée"


def test_langs_keeps_only_the_asked_locales_and_english(anon, seeded):
    full = anon.get("/api/critter").json()
    named = next(row for row in full if len(row["name"]) > 1)
    other = next(code for code in named["name"] if code != "eng")
    lean = anon.get(f"/api/critter?langs={other}").json()
    assert [row["id"] for row in lean] == [row["id"] for row in full]
    for row in lean:
        assert set(row["name"]) <= {"eng", other}
    kept = next(row for row in lean if row["id"] == named["id"])
    assert kept["name"][other] == named["name"][other]
    english = anon.get("/api/critter?langs=eng").json()
    assert all(set(row["name"]) <= {"eng"} or len(row["name"]) == 1 for row in english)
    assert anon.get("/api/critter?langs=nope").json() == english


def test_search_index_lists_public_entries_in_one_language(anon, seeded):
    entries = anon.get("/api/search-index?lang=eng").json()
    slugs = {entry["slug"] for entry in entries}
    assert "starlit-koi" in slugs
    assert not {"hidden-moon", "void-ray"} & slugs
    koi = next(entry for entry in entries if entry["slug"] == "starlit-koi")
    assert koi["kind"] == "critter" and isinstance(koi["name"], str)
    assert set(koi) <= {
        "id",
        "kind",
        "slug",
        "name",
        "catalogNo",
        "alt",
        "description",
        "icon",
        "category",
        "biome",
        "output",
    }


def index_of(anon, lang="eng"):
    response = anon.get(f"/v1/search-index?lang={lang}")
    assert response.status_code == 200 and response.headers["content-type"] == "application/json"
    return response.json()


def test_search_index_is_built_once_and_reused(anon, seeded, monkeypatch):
    builds = []
    build = public_service._index_rows
    monkeypatch.setattr(
        public_service, "_index_rows", lambda session: builds.append(1) or build(session)
    )
    first = index_of(anon)
    assert index_of(anon) == first and index_of(anon) == first
    japanese = index_of(anon, "jpn")
    assert index_of(anon, "jpn") == japanese
    assert [entry["id"] for entry in japanese] == [entry["id"] for entry in first]
    assert len(builds) == 1
    assert anon.get("/api/search-index?lang=eng").json() == first
    assert anon.get("/v1/icons").status_code == 200
    assert len(builds) == 1


def test_search_index_keeps_each_language_apart(anon, db, seeded):
    koi = db.scalars(select(Entity).where(Entity.slug == "starlit-koi")).one()
    koi.name = {**koi.name, "jpn": "ほしあかりのコイ"}
    db.commit()
    english = {entry["slug"]: entry for entry in index_of(anon)}
    japanese = {entry["slug"]: entry for entry in index_of(anon, "jpn")}
    assert japanese["starlit-koi"]["name"] == "ほしあかりのコイ"
    assert japanese["starlit-koi"]["alt"] == english["starlit-koi"]["name"]
    assert "alt" not in english["starlit-koi"]
    assert {entry["slug"]: entry for entry in index_of(anon)} == english


def name_rows(anon):
    response = anon.get("/v1/name-index")
    assert response.status_code == 200 and response.headers["content-type"] == "application/json"
    return {(kind, slug): names for kind, slug, names in response.json()}


def test_name_index_gives_every_language_for_each_public_entry(anon, db, seeded):
    koi = db.scalars(select(Entity).where(Entity.slug == "starlit-koi")).one()
    koi.name = {**koi.name, "chs": "星光锦鲤"}
    db.commit()
    rows = name_rows(anon)
    assert rows[("critter", "starlit-koi")]["chs"] == "星光锦鲤"
    assert rows[("critter", "starlit-koi")]["eng"] == koi.name["eng"]
    assert anon.get("/api/name-index").json() == anon.get("/v1/name-index").json()


def test_name_index_leaves_out_names_that_repeat_the_english_one(anon, db, seeded):
    koi = db.scalars(select(Entity).where(Entity.slug == "starlit-koi")).one()
    koi.name = {**koi.name, "fra": koi.name["eng"], "jpn": "ほしあかりのコイ"}
    db.commit()
    names = name_rows(anon)[("critter", "starlit-koi")]
    assert "fra" not in names
    assert names["jpn"] == "ほしあかりのコイ" and names["eng"] == koi.name["eng"]


def test_name_index_never_lists_held_or_unnamed_entries(anon, db, seeded):
    slugs = {slug for _, slug in name_rows(anon)}
    assert "starlit-koi" in slugs and not {"hidden-moon", "void-ray"} & slugs
    koi = db.scalars(select(Entity).where(Entity.slug == "starlit-koi")).one()
    koi.visibility = "held"
    db.commit()
    assert "starlit-koi" not in {slug for _, slug in name_rows(anon)}
    body = anon.get("/v1/name-index").text
    for marker in HIDDEN_MARKERS:
        assert marker not in body


def test_search_index_drops_an_entry_as_soon_as_it_is_held(anon, db, seeded):
    assert "starlit-koi" in {entry["slug"] for entry in index_of(anon)}
    assert "starlit-koi" in {entry["slug"] for entry in index_of(anon, "jpn")}
    koi = db.scalars(select(Entity).where(Entity.slug == "starlit-koi")).one()
    koi.visibility = "held"
    db.commit()
    for lang in ("eng", "jpn"):
        slugs = {entry["slug"] for entry in index_of(anon, lang)}
        assert "starlit-koi" not in slugs and not {"hidden-moon", "void-ray"} & slugs
    koi.visibility = "public"
    db.commit()
    assert "starlit-koi" in {entry["slug"] for entry in index_of(anon)}


def test_search_index_picks_up_edits_and_removals(anon, db, seeded):
    before = index_of(anon)
    koi = db.scalars(select(Entity).where(Entity.slug == "starlit-koi")).one()
    koi.name = {**koi.name, "eng": "Moonlit Koi"}
    db.commit()
    renamed = {entry["slug"]: entry["name"] for entry in index_of(anon)}
    assert renamed["starlit-koi"] == "Moonlit Koi"
    db.delete(koi)
    db.commit()
    after = index_of(anon)
    assert len(after) == len(before) - 1 and "starlit-koi" not in {entry["slug"] for entry in after}


def test_search_index_version_changes_with_any_row(db, seeded):
    first = public_service._index_version(db)
    assert public_service._index_version(db) == first
    oldest = db.scalars(select(Entity).order_by(Entity.updated_at, Entity.key).limit(1)).one()
    db.execute(
        update(Entity)
        .where(Entity.id == oldest.id)
        .values(updated_at=oldest.updated_at - timedelta(seconds=5))
    )
    db.commit()
    changed = public_service._index_version(db)
    assert changed != first and changed[:2] == first[:2]


def test_search_finds_entries_by_item_id_and_catalog_number(db, anon, seeded):
    def furniture(key, slug, name, visibility="public"):
        return {
            "key": key,
            "kind": "furniture",
            "visibility": visibility,
            "slug": slug,
            "name": {"eng": name},
            "description": {"eng": "A test piece."},
            "game": {"category": "functional"},
        }

    import_data(
        db,
        {
            "format": 1,
            "entities": [
                furniture("furniture.60377", "sun-lamp", "Sun Lamp"),
                furniture("furniture.603770", "long-lamp", "Long Lamp"),
                furniture("furniture.60399", "secret-lamp", "Secret Lamp", "held"),
                furniture("furniture.8", "edition-lamp", "Lamp 60377 Edition"),
            ],
        },
    )
    db.commit()

    def results(query):
        groups = anon.get("/api/search", params={"q": query}).json()["groups"]
        return [r for g in groups for r in g["results"]]

    by_id = results("60377")
    assert [r["slug"] for r in by_id] == ["sun-lamp", "edition-lamp", "long-lamp"]
    assert [r.get("matchedBy") for r in by_id] == ["id", None, "id"]
    assert results("60399") == []
    assert [r["slug"] for r in results("0060377")] == ["sun-lamp", "long-lamp"]
    prefix = results("6037")
    assert prefix[0]["slug"] == "edition-lamp"
    assert {r["slug"]: r.get("matchedBy") for r in prefix} == {
        "edition-lamp": None,
        "sun-lamp": "id",
        "long-lamp": "id",
    }
    assert results("603771") == []

    number = results("60377")[0]["catalogNo"]
    by_number = results(f"#{number}")
    assert by_number and all(r["catalogNo"] == number for r in by_number)
    assert all(r["matchedBy"] == "catalog" for r in by_number)
    assert "secret-lamp" not in [r["slug"] for r in results("#1")]


def _search_names(anon, query, lang="eng"):
    body = anon.get(f"/api/search?q={query}&lang={lang}").json()
    return [r["name"] for g in body["groups"] for r in g["results"]]


@pytest.fixture
def named(db):
    def add(kind, number, name, description=""):
        db.add(
            Entity(
                id=uuid.uuid4(),
                key=f"{kind}.{number}",
                kind=kind,
                section=KIND_SECTION[kind],
                slug=slugify(name),
                catalog_no=number,
                name={"eng": name},
                description={"eng": description} if description else {},
                game={},
                visibility="public",
            )
        )

    add("critter", 41006, "Mosquitofish")
    add("recipe", 52001, "Veggie Stir-Fry")
    add("recipe", 52002, "Granny's Veggie Fried Rice")
    add("critter", 41007, "Channel Catfish")
    add("recipe", 52003, "Crème Brûlée")
    add("furniture", 63001, "Mosquito Net", "Keeps the mosquito fish away.")
    db.commit()


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("mosquito fish", "Mosquitofish"),
        ("mosquito-fish", "Mosquitofish"),
        ("mosquitofish", "Mosquitofish"),
        ("stirfry", "Veggie Stir-Fry"),
        ("stir fry", "Veggie Stir-Fry"),
        ("grannys", "Granny's Veggie Fried Rice"),
        ("granny s", "Granny's Veggie Fried Rice"),
        ("rice veggie", "Granny's Veggie Fried Rice"),
        ("cat fish", "Channel Catfish"),
        ("creme brulee", "Crème Brûlée"),
        ("crème-brûlée", "Crème Brûlée"),
    ],
)
def test_names_match_whatever_the_spaces_hyphens_apostrophes_and_accents(
    anon, seeded, named, query, expected
):
    assert expected in _search_names(anon, query)


def test_a_name_match_ranks_before_a_description_match(anon, seeded, named):
    names = _search_names(anon, "mosquito fish")
    assert names.index("Mosquitofish") < names.index("Mosquito Net")


def test_exact_and_prefix_matches_still_come_first(anon, seeded, named):
    kinds = anon.get("/api/search?q=mosquitofish&lang=eng").json()["groups"]
    assert kinds[0]["results"][0]["name"] == "Mosquitofish"


def test_the_list_filter_uses_the_same_matching(anon, seeded, named):
    found = anon.get("/api/critter?q=mosquito%20fish").json()
    assert [entry["name"]["eng"] for entry in found] == ["Mosquitofish"]


def test_short_and_wildcard_queries_do_not_match_everything(anon, seeded, named):
    assert _search_names(anon, "%25") == []
    assert _search_names(anon, "_") == []
    assert "Mosquitofish" not in _search_names(anon, "qz")


def test_japanese_voicing_marks_are_not_folded_away(anon, seeded, db):
    for number, name in ((71001, "ぼうし"), (71002, "ほうし")):
        db.add(
            Entity(
                id=uuid.uuid4(),
                key=f"furniture.{number}",
                kind="furniture",
                section=KIND_SECTION["furniture"],
                slug=f"hat-{number}",
                catalog_no=number,
                name={"eng": f"Hat {number}", "jpn": name},
                description={},
                game={},
                visibility="public",
            )
        )
    db.commit()
    assert _search_names(anon, "ぼうし", "jpn") == ["ぼうし"]
    assert _search_names(anon, "ほうし", "jpn") == ["ほうし"]


def _add_entity(db, kind, number, name, description="", visibility="public"):
    entity = Entity(
        id=uuid.uuid4(),
        key=f"{kind}.{number}",
        kind=kind,
        section=KIND_SECTION[kind],
        slug=slugify(name) if visibility == "public" else None,
        catalog_no=number,
        name={"eng": name},
        description={"eng": description} if description else {},
        game={},
        visibility=visibility,
    )
    db.add(entity)
    db.commit()
    return entity


def test_the_name_cache_holds_public_rows_only(db, seeded, named):
    hidden = _add_entity(db, "critter", 41900, "Mosquito Phantom", visibility="unnamed")
    snapshot = public_service.name_cache.current(db)
    assert hidden.id not in snapshot.by_id
    assert all(row.entity_id != hidden.id for row in snapshot.rows)
    assert any("mosquitofish" in row.names for row in snapshot.rows)
    assert public_service._compact_matches(db, ["mosquito", "phantom"], "mosquito phantom") == []


def test_the_match_cap_keeps_name_matches_over_description_matches_in_catalog_order(
    db, seeded, monkeypatch
):
    for number in (61001, 61002, 61003):
        _add_entity(db, "furniture", number, f"Plain Lamp {number}", "A sea shell glows here.")
    wanted = [
        _add_entity(db, "furniture", 62002, "Seashell Small").id,
        _add_entity(db, "furniture", 62001, "Seashell Big").id,
    ]
    monkeypatch.setattr(public_service, "COMPACT_MATCH_LIMIT", 2)
    found = public_service._compact_matches(db, ["sea", "shell"], "sea shell")
    assert found == [wanted[1], wanted[0]]
    assert found == public_service._compact_matches(db, ["sea", "shell"], "sea shell")


def test_rows_the_plain_match_already_finds_take_no_cap_slot(db, seeded, named):
    found = public_service._compact_matches(db, ["mosquito"], "mosquito")
    assert found == []


def test_a_rebuild_runs_beside_requests_and_serves_the_old_rows(db, seeded, named, monkeypatch):
    monkeypatch.setattr(public_service, "SIGNATURE_CHECK_SECONDS", 0)
    builds = []
    started = threading.Event()
    release = threading.Event()
    real = public_service._build_snapshot

    def gated(session, signature):
        builds.append(signature)
        if len(builds) > 1:
            started.set()
            release.wait(10)
        return real(session, signature)

    monkeypatch.setattr(public_service, "_build_snapshot", gated)
    cache = public_service.name_cache
    first = cache.current(db)
    assert len(builds) == 1
    assert cache.current(db) is first
    assert len(builds) == 1

    entity = db.scalar(select(Entity).where(Entity.key == "critter.41006"))
    entity.name = {"eng": "Moonfish Prime"}
    db.commit()

    begun = time.monotonic()
    assert cache.current(db) is first
    assert cache.current(db) is first
    assert time.monotonic() - begun < 2
    assert started.wait(5)
    assert len(builds) == 2
    assert public_service._compact_matches(db, ["moon", "fish", "prime"], "moon fish prime") == []
    assert public_service._compact_matches(db, ["mosquito", "fish"], "mosquito fish") != []

    release.set()
    cache.worker.join(10)
    assert public_service._compact_matches(db, ["moon", "fish", "prime"], "moon fish prime") == [
        entity.id
    ]
    assert len(builds) == 2


def test_an_unchanged_table_is_never_rebuilt(db, seeded, named, monkeypatch):
    monkeypatch.setattr(public_service, "SIGNATURE_CHECK_SECONDS", 0)
    builds = []
    real = public_service._build_snapshot
    monkeypatch.setattr(
        public_service,
        "_build_snapshot",
        lambda session, signature: builds.append(1) or real(session, signature),
    )
    for _ in range(5):
        public_service.name_cache.current(db)
    assert builds == [1]


def test_requests_do_not_wait_for_the_first_build(db, seeded, named):
    cache = public_service.name_cache
    assert cache.rebuild_lock.acquire(blocking=False)
    try:
        begun = time.monotonic()
        snapshot = cache.current(db)
        assert time.monotonic() - begun < 1
        assert snapshot.rows == ()
        assert "mosquitofish" in _search_names_for(db, "mosquitofish")
    finally:
        cache.rebuild_lock.release()


def _search_names_for(db, query):
    found = public_service.search(db, query, "eng")
    return [result["name"].lower() for group in found["groups"] for result in group["results"]]


def _reference_compact(text):
    import re as _re
    import unicodedata as _ud

    kept = []
    for char in _ud.normalize("NFKD", text):
        if _ud.combining(char) and kept and ord(kept[-1]) <= 0x24F:
            continue
        kept.append(char)
    folded = "".join(kept).lower().translate(public_service._ACCENT_TABLE)
    return _re.sub(f"[{public_service.PUNCTUATION}]+", "", folded)


@pytest.mark.parametrize(
    "text",
    [
        "Mosquito Fish",
        "Granny's Veggie Fried Rice",
        "Crème Brûlée",
        "Cre\u0301me",
        "ぼうし",
        "が゛",
        "月亮灯",
        "달램프",
        "โคมไฟดวงจันทร์",
        "Straße Œuvre",
        "",
    ],
)
def test_compacting_text_is_unchanged_by_the_fast_paths(text):
    assert public_service._compact(text) == _reference_compact(text)
