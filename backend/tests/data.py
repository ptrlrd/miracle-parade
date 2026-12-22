import copy
import re

GUIDE_PICTURE_PREFIX = "https://cdn.miracleparade.com/icons/guides/"
GUIDE_PICTURE_PATH = re.compile(r"[a-z0-9-]+(?:/[a-z0-9-]+)*\.(?:png|webp|jpg|svg)")
GUIDE_PICTURE = re.compile(r"!\[[^\]]*\]\(([^)]*)\)")
GUIDE_LINK_OUTSIDE = re.compile(r"(?<!!)\[[^\]]*\]\((?!/)")


def pictures_are_ours(notes: str) -> bool:
    paths = GUIDE_PICTURE.findall(notes)
    return len(paths) == notes.count("![") and all(
        path.startswith(GUIDE_PICTURE_PREFIX)
        and GUIDE_PICTURE_PATH.fullmatch(path.removeprefix(GUIDE_PICTURE_PREFIX))
        for path in paths
    )


def only_internal_links(notes: str) -> bool:
    return not GUIDE_LINK_OUTSIDE.search(notes) and "http" not in GUIDE_PICTURE.sub("", notes)


def ref(key: str) -> dict:
    return {"kind": key.split(".")[0], "id": key}


HIDDEN_MARKERS = [
    "void-ray",
    "Void Ray",
    "throne",
    "Nebula",
    "hidden-moon",
    "Hidden Moon",
    "30106",
    "Secret recipe",
]

_SAMPLE = {
    "format": 1,
    "entities": [
        {
            "key": "planetoid.pearl-shoal",
            "kind": "planetoid",
            "visibility": "public",
            "slug": "pearl-shoal",
            "name": {"eng": "Pearl Shoal"},
            "description": {"eng": "A string of sandbars."},
            "addedInPatch": "0.1",
            "game": {"biome": "shore", "unlock": {"eng": "Open from the start."}},
        },
        {
            "key": "planetoid.hidden-moon",
            "kind": "planetoid",
            "visibility": "held",
            "slug": "hidden-moon",
            "name": {"eng": "Hidden Moon"},
            "description": {"eng": "Not confirmed yet."},
            "game": {"biome": "cavern"},
        },
        {
            "key": "critter.starlit-koi",
            "kind": "critter",
            "visibility": "public",
            "slug": "starlit-koi",
            "name": {"eng": "Starlit Koi", "jpn": "ほしあかりゴイ"},
            "description": {"eng": "A graceful koi whose scales shimmer."},
            "addedInPatch": "0.1",
            "game": {
                "category": "fish",
                "rarity": 3,
                "sellPrice": 450,
                "spawn": [
                    {"biomes": [ref("planetoid.pearl-shoal")], "hours": [[19, 4]]},
                    {"biomes": [ref("planetoid.hidden-moon")]},
                ],
            },
        },
        {
            "key": "critter.ember-firefly",
            "kind": "critter",
            "visibility": "public",
            "slug": "ember-firefly",
            "name": {"eng": "Ember Firefly"},
            "description": {"eng": "Glows a warm orange."},
            "game": {
                "category": "bug",
                "sellPrice": 300,
                "spawn": [{"biomes": [ref("planetoid.pearl-shoal")]}],
            },
            "override": {"sellPrice": 280},
        },
        {
            "key": "critter.void-ray",
            "kind": "critter",
            "visibility": "dormant",
            "slug": "void-ray",
            "name": {"eng": "Void Ray"},
            "description": {"eng": "Shipped but unreferenced."},
            "game": {
                "category": "fish",
                "spawn": [{"biomes": [ref("planetoid.pearl-shoal")]}],
            },
        },
        {
            "gameId": "30106_item_fish_x",
            "kind": "critter",
            "visibility": "unnamed",
            "addedInPatch": "0.3",
            "game": {"category": "fish", "sellPrice": 77, "internalTag": "fish_x"},
        },
        {
            "key": "furniture.moon-lamp",
            "kind": "furniture",
            "visibility": "public",
            "slug": "moon-lamp",
            "name": {"eng": "Moon Lamp"},
            "description": {"eng": "A paper lamp."},
            "game": {
                "category": "functional",
                "setTheme": "Stargazer",
                "size": {"w": 1, "h": 1},
                "sellPrice": 320,
                "recipe": ref("recipe.moon-lamp-recipe"),
            },
        },
        {
            "key": "furniture.nebula-throne",
            "kind": "furniture",
            "visibility": "held",
            "slug": "nebula-throne",
            "name": {"eng": "Nebula Throne"},
            "description": {"eng": "Rumoured."},
            "game": {"category": "basic", "recipe": ref("recipe.nebula-throne-recipe")},
        },
        {
            "key": "recipe.moon-lamp-recipe",
            "kind": "recipe",
            "visibility": "public",
            "slug": "moon-lamp-recipe",
            "name": {"eng": "Moon Lamp Recipe"},
            "description": {"eng": "Crafting recipe for the Moon Lamp."},
            "game": {
                "output": ref("furniture.moon-lamp"),
                "outputQty": 1,
                "materials": [
                    {"item": ref("critter.starlit-koi"), "qty": 1},
                    {"item": ref("critter.void-ray"), "qty": 2},
                ],
            },
        },
        {
            "key": "recipe.nebula-throne-recipe",
            "kind": "recipe",
            "visibility": "public",
            "slug": "nebula-throne-recipe",
            "name": {"eng": "Secret recipe"},
            "description": {"eng": "Crafting recipe for something unreleased."},
            "game": {
                "output": ref("furniture.nebula-throne"),
                "outputQty": 1,
                "materials": [{"item": ref("critter.starlit-koi"), "qty": 3}],
            },
        },
        {
            "key": "neighbor.mochi",
            "kind": "neighbor",
            "visibility": "public",
            "slug": "mochi",
            "name": {"eng": "Mochi", "jpn": "モチ"},
            "description": {"eng": "Bakes too much."},
            "game": {
                "pronouns": "she",
                "birthday": {"month": 3, "day": 14},
                "lovedGifts": [ref("critter.starlit-koi"), ref("critter.void-ray")],
                "likedGifts": [ref("furniture.nebula-throne"), ref("furniture.moon-lamp")],
            },
        },
        {
            "key": "crop.moon-melon",
            "kind": "crop",
            "visibility": "public",
            "slug": "moon-melon",
            "name": {"eng": "Moon Melon"},
            "description": {"eng": "Ripens at night."},
            "game": {"seasons": ["summer"], "growthDays": 7, "regrows": False},
        },
    ],
    "updates": [
        {
            "key": "upd-001",
            "date": "2026-11-03",
            "patch": "0.2",
            "entity": "critter.starlit-koi",
            "change": "added",
            "summary": {"eng": "added."},
        },
        {
            "key": "upd-002",
            "date": "2026-11-10",
            "patch": "0.2",
            "entity": "critter.void-ray",
            "change": "added",
            "summary": {"eng": "added."},
        },
        {
            "key": "upd-003",
            "date": "2026-11-12",
            "patch": "0.2",
            "entity": "recipe.nebula-throne-recipe",
            "change": "added",
            "summary": {"eng": "added."},
        },
    ],
}

UNNAMED_KEY = "30106_item_fish_x"


def sample() -> dict:
    return copy.deepcopy(_SAMPLE)
