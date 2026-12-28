import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from app import plaintext
from app.config import get_settings

ENTITY_KINDS = (
    "neighbor",
    "critter",
    "crop",
    "forage",
    "furniture",
    "clothing",
    "recipe",
    "planetoid",
    "currency",
    "shop",
    "banner",
    "furniture-set",
    "outfit-set",
    "item",
    "islet",
    "guide",
    "page",
)
WRITTEN_KINDS = ("guide", "page")
COMMUNITY_PAGE = "page"
COMMUNITY_ROOT = "wiki"

KIND_SECTION = {
    "neighbor": "neighbors",
    "critter": "gallery",
    "crop": "gallery",
    "forage": "gallery",
    "furniture": "furniture",
    "clothing": "clothing",
    "recipe": "recipes",
    "planetoid": "starsea",
    "currency": "currencies",
    "shop": "shops",
    "banner": "starsea-call",
    "furniture-set": "furniture-sets",
    "outfit-set": "outfit-sets",
    "item": "items",
    "islet": "islets",
    "guide": "guides",
    COMMUNITY_PAGE: COMMUNITY_ROOT,
}
SECTIONS = (
    "neighbors",
    "gallery",
    "furniture",
    "clothing",
    "recipes",
    "starsea",
    "currencies",
    "shops",
    "starsea-call",
    "furniture-sets",
    "outfit-sets",
    "items",
    "islets",
    "guides",
    COMMUNITY_ROOT,
)

SEASONS = ("spring", "summer", "autumn", "winter")
WEATHERS = ("clear", "rain", "snow")
BIOMES = ("meadow", "forest", "shore", "desert", "tundra", "cavern", "unknown")
PRONOUNS = ("he", "she", "they")
TASTES = ("sweet", "savory")
GALAXIES = ("hexia", "taffeh")
NEIGHBOR_ROLES = ("neighbor", "npc")
CRITTER_CATEGORIES = ("fish", "bug", "critter")
FORAGE_SUB_CATEGORIES = ("flowers", "wild", "forageables", "materials")
FURNITURE_CATEGORIES = (
    "basic",
    "functional",
    "fixtures",
    "decor",
    "greenery",
    "outdoor",
    "facilities",
    "plants",
    "other",
)
CLOTHING_CATEGORIES = (
    "top",
    "bottom",
    "dress",
    "shoes",
    "socks",
    "hat",
    "accessory",
    "bag",
    "hair",
    "face",
    "other",
)
ITEM_CATEGORIES = ("tool", "consumable", "farming", "gift-box", "blueprint", "story", "other")
ISLET_TYPES = (
    "ore",
    "crop",
    "specialty",
    "saltwater-fish",
    "freshwater-fish",
    "mixed-fish",
    "insect",
    "shore",
    "gameplay",
    "encounter",
    "other",
)

MAP_SURFACES = ("ground", "water", "sand", "shallow", "sea")
MAP_FLOORS = ("path", "pool", "field")
MAP_FEATURES = ("waterfall", "rim")
LANDMARK_TYPES = (
    "building",
    "stall",
    "waterwheel",
    "shells",
    "aquarium",
    "game-piece",
    "sentinel",
    "crop",
)
SPOT_TYPES = ("star", "chest", "puzzle", "neighbor")
SPOT_NOTE_MAX = 200
SPOTS_MAX = 60
PACIFIC = ZoneInfo("America/Los_Angeles")
WORLD_LIMIT = 200
PICTURE_SIDE_MAX = 2000
LANDMARKS_MAX = 40
TILT_LIMIT = 5
GROUND_SIDE_MAX = 200
GROUND_HEIGHT_LIMIT = 10
GROUND_HEIGHTS_MAX = 26

GUIDE_CATEGORIES = (
    "basics",
    "collecting",
    "money",
    "neighbors",
    "decorating",
    "events",
    "other",
)

MAX_TEXT = 4000
MAX_LINK = 300
MAX_BODY = 100_000
SECTION_NAME_MIN = 2
SECTION_NAME_MAX = 40

Validator = Callable[[Any], Any]


class FieldError(ValueError):
    pass


def slugify(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")


SITE_SEGMENT: dict[str, str] = {}


def site_section(kind: str) -> str:
    section = KIND_SECTION[kind]
    return SITE_SEGMENT.get(section, section)


SITE_OWN_PATHS = {("guide", "redeem-codes"): "/redeemable-codes"}


def site_path(kind: str, slug: str, game: dict[str, Any] | None = None) -> str:
    own = SITE_OWN_PATHS.get((kind, slug))
    if own:
        return own
    path = entity_path(kind, slug, game)
    if kind == COMMUNITY_PAGE:
        return path
    _, section, rest = path.split("/", 2)
    return f"/{SITE_SEGMENT.get(section, section)}/{rest}"


def entity_path(kind: str, slug: str, game: dict[str, Any] | None = None) -> str:
    if kind == COMMUNITY_PAGE:
        return f"/{COMMUNITY_ROOT}/{slugify((game or {}).get('section') or '')}/{slug}"
    return f"/{KIND_SECTION[kind]}/{slug}"


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def integer(minimum: int = 0, maximum: int = 1_000_000_000) -> Validator:
    def check(value: Any) -> int:
        if not _is_int(value) or not minimum <= value <= maximum:
            raise FieldError(f"expected a whole number from {minimum} to {maximum}")
        return value

    return check


def number(minimum: float = 0, maximum: float = 1000) -> Validator:
    def check(value: Any) -> int | float:
        if (
            isinstance(value, bool)
            or not isinstance(value, int | float)
            or not minimum <= value <= maximum
        ):
            raise FieldError(f"expected a number from {minimum} to {maximum}")
        return value

    return check


def boolean(value: Any) -> bool:
    if not isinstance(value, bool):
        raise FieldError("expected true or false")
    return value


def string(value: Any) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > MAX_TEXT:
        raise FieldError(f"expected non-empty text of at most {MAX_TEXT} characters")
    return value.strip()


def section_name(value: Any) -> str:
    if not isinstance(value, str):
        raise FieldError("expected text")
    name = plaintext.tidy(value)
    if not SECTION_NAME_MIN <= len(name) <= SECTION_NAME_MAX:
        raise FieldError(f"expected a name of {SECTION_NAME_MIN} to {SECTION_NAME_MAX} characters")
    if plaintext.has_unusable_characters(name):
        raise FieldError("has characters that cannot be used")
    if objection := plaintext.contact_objection(name):
        raise FieldError(objection)
    if not slugify(name):
        raise FieldError("needs at least one English letter or digit")
    return name


def https_link(value: Any) -> str:
    if (
        not isinstance(value, str)
        or not value.startswith("https://")
        or len(value) > MAX_LINK
        or any(ch.isspace() for ch in value)
    ):
        raise FieldError(f"expected an https:// link of at most {MAX_LINK} characters")
    return value


def one_of(*allowed: Any) -> Validator:
    def check(value: Any) -> Any:
        if isinstance(value, bool) or value not in allowed:
            raise FieldError(f"expected one of {', '.join(map(str, allowed))}")
        return value

    return check


def list_of(item: Validator, maximum: int | None = None) -> Validator:
    def check(value: Any) -> list[Any]:
        if not isinstance(value, list):
            raise FieldError("expected a list")
        if maximum is not None and len(value) > maximum:
            raise FieldError(f"expected a list of at most {maximum}")
        return [item(x) for x in value]

    return check


def _record(value: Any, required: dict[str, Validator], optional: dict[str, Validator]) -> dict:
    if not isinstance(value, dict):
        raise FieldError("expected an object")
    unknown = set(value) - set(required) - set(optional)
    if unknown:
        raise FieldError(f"unexpected keys: {', '.join(sorted(unknown))}")
    out: dict[str, Any] = {}
    for key, check in required.items():
        if key not in value:
            raise FieldError(f"missing '{key}'")
        out[key] = _nested(key, check, value[key])
    for key, check in optional.items():
        if value.get(key) is not None:
            out[key] = _nested(key, check, value[key])
    return out


def _nested(key: str, check: Validator, value: Any) -> Any:
    try:
        return check(value)
    except FieldError as exc:
        raise FieldError(f"{key}: {exc}") from None


def record(required: dict[str, Validator], optional: dict[str, Validator] | None = None):
    return lambda value: _record(value, required, optional or {})


def localized(value: Any) -> dict[str, str]:
    locales = get_settings().locale_list
    if not isinstance(value, dict) or not value:
        raise FieldError("expected an object of locale -> text")
    out = {}
    for locale, text in value.items():
        if locale not in locales:
            raise FieldError(f"unknown locale '{locale}'")
        out[locale] = string(text)
    return out


def ref(*kinds: str) -> Validator:
    allowed = kinds or ENTITY_KINDS

    def check(value: Any) -> dict[str, str]:
        if (
            not isinstance(value, dict)
            or set(value) != {"kind", "id"}
            or value["kind"] not in allowed
            or not isinstance(value["id"], str)
            or not value["id"]
        ):
            raise FieldError(f"expected a ref {{kind, id}} to: {', '.join(allowed)}")
        return {"kind": value["kind"], "id": value["id"]}

    return check


def hour_range(value: Any) -> list[int]:
    if (
        not isinstance(value, list)
        or len(value) != 2
        or not all(_is_int(x) and 0 <= x <= 24 for x in value)
    ):
        raise FieldError("expected [startHour, endHour] on a 24h clock")
    return value


def birthday(value: Any) -> dict[str, int]:
    out = _record(value, {"month": integer(1, 12), "day": integer(1, 31)}, {})
    if out["day"] > (29 if out["month"] == 2 else 30 if out["month"] in (4, 6, 9, 11) else 31):
        raise FieldError("no such day in that month")
    return out


TAG_ID = re.compile(r"^[a-z]+:[a-z0-9][a-z0-9.\-]{0,79}$")


def tag_id(value: Any) -> str:
    if not isinstance(value, str) or not TAG_ID.match(value):
        raise FieldError("expected a tag id such as color:white")
    return value


tag_ids = list_of(tag_id)
source_line = record(
    {"type": string, "label": localized},
    {"price": integer(0), "currency": localized},
)
sources = list_of(source_line)
footprint = record({"w": number(0.5, 100), "h": number(0.5, 100)})
GIFT_PROFILES = ("known", "none")
house_request = record(
    {
        "questName": localized,
        "buy": record({"entity": ref("furniture"), "price": integer(0)}),
        "craft": record({"entity": ref("furniture")}),
        "category": record(
            {
                "kind": one_of("potted", "table"),
                "prepare": localized,
                "qualifying": list_of(ref("furniture")),
            }
        ),
        "confidence": one_of("data", "conflict"),
    },
    {"note": string},
)
used_line = record({"label": localized}, {"entity": ref()})
season_end = record(
    {
        "convertsTo": ref("currency"),
        "warningDays": integer(0, 366),
        "warning": localized,
        "message": localized,
    }
)
seasons = list_of(one_of(*SEASONS))
spawn_rule = record(
    {"biomes": list_of(ref("planetoid"))},
    {
        "seasons": seasons,
        "hours": list_of(hour_range),
        "weather": list_of(one_of(*WEATHERS)),
    },
)
material = record({"item": ref(), "qty": integer(1, 9999)})

ingredient_class = record({"key": string, "name": localized})


@dataclass(frozen=True)
class FieldSpec:
    validate: Validator
    provenance: bool = False
    default: Any = None
    is_localized: bool = False


def fact(validate: Validator, *, text: bool = False) -> FieldSpec:
    return FieldSpec(validate, provenance=True, is_localized=text)


def plain(validate: Validator, default: Any = None) -> FieldSpec:
    return FieldSpec(validate, default=default)


def matching(pattern: str, expected: str) -> Validator:
    compiled = re.compile(pattern)

    def check(value: Any) -> str:
        if not isinstance(value, str) or not compiled.fullmatch(value):
            raise FieldError(f"expected {expected}")
        return value

    return check


def spot_note(value: Any) -> dict[str, str]:
    if not isinstance(value, dict):
        raise FieldError("expected an object of locale -> text")
    locales = get_settings().locale_list
    out = {}
    for locale, text in value.items():
        if locale not in locales:
            raise FieldError(f"unknown locale '{locale}'")
        if text is None:
            continue
        line = " ".join(text.split()) if isinstance(text, str) else None
        if line is None or len(line) > SPOT_NOTE_MAX:
            raise FieldError(f"expected text of at most {SPOT_NOTE_MAX} characters")
        if plaintext.has_unusable_characters(line):
            raise FieldError("has characters that cannot be used")
        if line:
            out[locale] = line
    return out


def spot_tiers(value: Any) -> list[int]:
    return sorted(set(list_of(one_of(1, 2, 3))(value)))


def seen_on(value: Any) -> str:
    try:
        day = date.fromisoformat(value)
    except (TypeError, ValueError):
        raise FieldError("expected a date such as 2026-12-26") from None
    if day > datetime.now(PACIFIC).date():
        raise FieldError("cannot be in the future")
    return day.isoformat()


def coordinate(value: Any) -> int | float:
    return round(number(-WORLD_LIMIT, WORLD_LIMIT)(value), 2)


CDN_PICTURE_PATH = r"[a-z0-9][a-z0-9_-]*(?:/[A-Za-z0-9_-]+)+\.(?:webp|png|jpg)"
CDN_PICTURE = matching(CDN_PICTURE_PATH, "a CDN path to a picture")
CDN_PICTURE_LINK = matching(
    rf"https://cdn\.miracleparade\.com/{CDN_PICTURE_PATH}",
    "a link to a picture on https://cdn.miracleparade.com/",
)
SPOT_REQUIRED: dict[str, Validator] = {
    "type": one_of(*SPOT_TYPES),
    "x": coordinate,
    "z": coordinate,
    "sure": boolean,
}
SPOT_OPTIONAL: dict[str, Validator] = {
    "note": spot_note,
    "tiers": spot_tiers,
    "seenOn": seen_on,
    "spoiler": boolean,
}
IMPORT_SPOT_ID = matching(r"(?:star|chest|puzzle|neighbor)-[1-9][0-9]?", "an id such as puzzle-1")


def within_world(world: dict[str, float], place: dict[str, Any]) -> None:
    if not (
        world["minX"] <= place["x"] <= world["maxX"]
        and world["minZ"] <= place["z"] <= world["maxZ"]
    ):
        raise FieldError("is outside the map")


def spot(value: Any, world: dict[str, float], extra: dict[str, Validator] | None = None) -> dict:
    out = _record(value, SPOT_REQUIRED, {**SPOT_OPTIONAL, **(extra or {})})
    within_world(world, out)
    return {key: item for key, item in out.items() if item not in ({}, [])}


def map_art(theme: str) -> Validator:
    return matching(
        rf"islet-maps/v[1-9][0-9]*/{theme}/[a-z0-9-]+\.svg",
        f"a path such as islet-maps/v1/{theme}/orchard-islet.svg",
    )


def tilted_map_art(theme: str) -> Validator:
    return matching(
        rf"islet-maps/v[1-9][0-9]*-tilted/{theme}/[a-z0-9-]+\.webp",
        f"a path such as islet-maps/v2-tilted/{theme}/orchard-islet.webp",
    )


GROUND_RUN = re.compile(r"([1-9][0-9]{0,2})?[a-z.]")
_ground_row_text = matching(rf"(?:{GROUND_RUN.pattern})+", "a row such as 3.12a")


def ground_row(value: Any) -> str:
    if isinstance(value, str) and len(value) > GROUND_SIDE_MAX:
        raise FieldError(f"expected a row of at most {GROUND_SIDE_MAX} characters")
    row = _ground_row_text(value)
    if sum(int(count or 1) for count in GROUND_RUN.findall(row)) > GROUND_SIDE_MAX:
        raise FieldError(f"expected a row of at most {GROUND_SIDE_MAX} squares")
    return row


_tilted_pictures = record({"light": tilted_map_art("light"), "dark": tilted_map_art("dark")})
_picture_size = record({"w": integer(1, PICTURE_SIDE_MAX), "h": integer(1, PICTURE_SIDE_MAX)})
_world_side = number(-WORLD_LIMIT, WORLD_LIMIT)
_factor = number(-TILT_LIMIT, TILT_LIMIT)
_tilted_record = record(
    {
        "art": _tilted_pictures,
        "art2x": _tilted_pictures,
        "size": _picture_size,
        "left": record({"x": _factor, "z": _factor, "at": _factor}),
        "top": record({"x": _factor, "y": _factor, "z": _factor, "at": _factor}),
        "sight": record({"x": _factor, "z": _factor}),
        "ground": record(
            {
                "cell": number(0.1, 10),
                "minX": _world_side,
                "minZ": _world_side,
                "heights": list_of(
                    number(-GROUND_HEIGHT_LIMIT, GROUND_HEIGHT_LIMIT), GROUND_HEIGHTS_MAX
                ),
                "rows": list_of(ground_row, GROUND_SIDE_MAX),
            }
        ),
    }
)


def tilted_map(value: Any) -> dict[str, Any]:
    out = _tilted_record(value)
    heights, rows = out["ground"]["heights"], out["ground"]["rows"]
    if any(ord(mark) - ord("a") >= len(heights) for row in rows for mark in row if mark.isalpha()):
        raise FieldError("ground: a row names a height that is not listed")
    return out


_map_record = record(
    {
        "version": integer(1, 9999),
        "art": record({"light": map_art("light"), "dark": map_art("dark")}),
        "size": _picture_size,
        "world": record({side: _world_side for side in ("minX", "maxX", "minZ", "maxZ")}),
        "pixelsPerUnit": number(1, 100),
        "surfaces": list_of(one_of(*MAP_SURFACES), len(MAP_SURFACES)),
        "floors": list_of(one_of(*MAP_FLOORS), len(MAP_FLOORS)),
        "levels": integer(1, 30),
        "features": list_of(one_of(*MAP_FEATURES), len(MAP_FEATURES)),
        "landmarks": list_of(
            record(
                {"type": one_of(*LANDMARK_TYPES), "x": coordinate, "z": coordinate},
                {"entity": ref("crop")},
            ),
            LANDMARKS_MAX,
        ),
        "spots": lambda value: value,
    },
    {"puzzleHelp": localized, "tilted": tilted_map},
)


def islet_map(value: Any) -> dict[str, Any]:
    out = _map_record(value)
    world, spots = out["world"], out["spots"]
    if world["minX"] >= world["maxX"] or world["minZ"] >= world["maxZ"]:
        raise FieldError("world: the smallest side must come before the largest")
    for landmark in out["landmarks"]:
        _nested("landmarks", lambda place: within_world(world, place), landmark)
    if not isinstance(spots, dict) or len(spots) > SPOTS_MAX:
        raise FieldError(f"spots: expected an object of at most {SPOTS_MAX} spots")
    extra = {"picture": CDN_PICTURE, "held": boolean}
    out["spots"] = {
        _nested("spots", IMPORT_SPOT_ID, spot_id): _nested(
            f"spots.{spot_id}", lambda item: spot(item, world, extra), item
        )
        for spot_id, item in spots.items()
    }
    return out


map_up = record({"degrees": integer(0, 359), "confirmed": boolean})

INGREDIENT_KINDS = ("crop", "forage", "item")
INGREDIENT_FIELDS: dict[str, FieldSpec] = {
    "countsAs": plain(list_of(ingredient_class), default=[]),
    "cookingGrade": plain(one_of(2, 3)),
    "cooksInto": plain(list_of(ref("recipe")), default=[]),
}

KIND_FIELDS: dict[str, dict[str, FieldSpec]] = {
    "neighbor": {
        "pronouns": fact(one_of(*PRONOUNS)),
        "galaxy": fact(one_of(*GALAXIES)),
        "birthday": fact(birthday),
        "lovedGifts": plain(list_of(ref()), default=[]),
        "likedGifts": plain(list_of(ref()), default=[]),
        "dislikedGifts": plain(list_of(ref()), default=[]),
        "unlock": fact(localized, text=True),
        "partner": plain(ref("neighbor")),
        "role": plain(one_of(*NEIGHBOR_ROLES), default="neighbor"),
        "likedTags": fact(tag_ids),
        "dislikedTags": fact(tag_ids),
        "giftProfile": fact(one_of(*GIFT_PROFILES)),
        "houseRequest": fact(house_request),
    },
    "critter": {
        "category": plain(one_of(*CRITTER_CATEGORIES)),
        "rarity": fact(one_of(1, 2, 3, 4, 5)),
        "sellPrice": fact(integer()),
        "spawn": plain(list_of(spawn_rule), default=[]),
        "creatureClass": plain(localized),
        "habitat": plain(string),
        "classKey": plain(string),
        "cooksInto": plain(list_of(ref("recipe")), default=[]),
    },
    "crop": {
        "seasons": plain(seasons, default=[]),
        "growthDays": fact(integer(0, 10_000)),
        "regrows": fact(boolean),
        "seedPrice": fact(integer()),
        "sellPrice": fact(integer()),
        **INGREDIENT_FIELDS,
    },
    "forage": {
        "locations": plain(list_of(ref("planetoid")), default=[]),
        "seasons": plain(seasons),
        "sellPrice": fact(integer()),
        "shopPrice": plain(integer()),
        "subCategory": plain(one_of(*FORAGE_SUB_CATEGORIES)),
        **INGREDIENT_FIELDS,
    },
    "furniture": {
        "setTheme": fact(string),
        "category": plain(one_of(*FURNITURE_CATEGORIES), default="other"),
        "size": fact(record({"w": integer(1, 100), "h": integer(1, 100)})),
        "buyPrice": fact(integer()),
        "sellPrice": fact(integer()),
        "recipe": plain(ref("recipe")),
        "subCategory": plain(string),
        "slot": fact(tag_id),
        "subType": fact(tag_id),
        "leafType": fact(tag_id),
        "colors": fact(tag_ids),
        "materials": fact(tag_ids),
        "sizeTag": fact(string),
        "footprint": fact(footprint),
        "flavor": fact(localized, text=True),
        "sources": fact(sources),
    },
    "clothing": {
        "category": plain(one_of(*CLOTHING_CATEGORIES), default="other"),
        "sellPrice": fact(integer()),
        "slot": fact(tag_id),
        "subType": fact(tag_id),
        "colors": fact(tag_ids),
        "materials": fact(tag_ids),
        "styles": fact(tag_ids),
        "flavor": fact(localized, text=True),
        "sources": fact(sources),
    },
    "recipe": {
        "output": plain(ref()),
        "outputQty": plain(integer(1, 9999), default=1),
        "materials": plain(list_of(material), default=[]),
        "unlock": fact(localized, text=True),
        "taste": plain(list_of(one_of(*TASTES))),
    },
    "planetoid": {
        "biome": plain(one_of(*BIOMES), default="unknown"),
        "unlock": fact(localized, text=True),
    },
    "currency": {
        "gameDescription": fact(localized, text=True),
        "gameHelp": fact(list_of(localized)),
        "sources": fact(sources),
        "usedFor": fact(list_of(used_line)),
        "seasonEnd": fact(season_end),
    },
    "shop": {
        "keeper": plain(ref("neighbor")),
        "currencies": plain(list_of(ref("currency")), default=[]),
        "stock": plain(record({"table": string, "prefix": string})),
    },
    "banner": {
        "currencies": plain(list_of(ref("currency")), default=[]),
        "tables": plain(list_of(record({"table": string, "section": string})), default=[]),
        "featured": plain(list_of(ref()), default=[]),
        "status": plain(one_of("current", "past", "permanent"), default="current"),
    },
    "furniture-set": {
        "pieces": plain(list_of(ref()), default=[]),
        "scene": plain(record({"card": CDN_PICTURE_LINK, "full": CDN_PICTURE_LINK})),
        "sources": fact(sources),
    },
    "outfit-set": {
        "pieces": plain(list_of(ref()), default=[]),
    },
    "item": {
        "category": plain(one_of(*ITEM_CATEGORIES), default="other"),
        "sellPrice": fact(integer()),
        "buyPrice": fact(integer()),
        "contents": plain(list_of(material), default=[]),
        "related": plain(list_of(ref()), default=[]),
        **INGREDIENT_FIELDS,
    },
    "islet": {
        "zone": plain(record({"table": string, "section": string})),
        "galaxy": plain(one_of(*GALAXIES)),
        "type": plain(one_of(*ISLET_TYPES), default="other"),
        "unlock": fact(localized, text=True),
        "tiers": plain(localized),
        "creatures": plain(list_of(ref()), default=[]),
        "specialties": plain(list_of(ref()), default=[]),
        "neighbor": plain(ref("neighbor")),
        "map": plain(islet_map),
        "mapUp": fact(map_up),
    },
    "guide": {
        "category": fact(one_of(*GUIDE_CATEGORIES)),
    },
    COMMUNITY_PAGE: {
        "section": plain(section_name),
    },
}

INFO_FIELDS: dict[str, tuple[str, ...]] = {
    "neighbor": (
        "lovedGifts",
        "likedGifts",
        "dislikedGifts",
        "likedTags",
        "dislikedTags",
        "giftProfile",
        "houseRequest",
    ),
    "furniture": (
        "slot",
        "subType",
        "leafType",
        "colors",
        "materials",
        "sizeTag",
        "footprint",
        "flavor",
        "sources",
    ),
    "clothing": ("slot", "subType", "colors", "materials", "styles", "flavor", "sources"),
    "furniture-set": ("sources", "scene"),
    "currency": ("gameDescription", "gameHelp", "sources", "usedFor", "seasonEnd"),
}

KEPT_WHEN_ABSENT: dict[str, tuple[str, ...]] = {"islet": ("map", "mapUp")}

EXTRA = plain(
    list_of(record({"label": localized, "value": localized}, {"href": https_link})),
    default=[],
)
for _fields in KIND_FIELDS.values():
    _fields["extra"] = EXTRA

HAND_MADE_FACTS: dict[str, tuple[str, ...]] = {
    "critter": ("category",),
    "furniture": ("category",),
    "clothing": ("category",),
    "item": ("category",),
    COMMUNITY_PAGE: ("section",),
}
HAND_MADE_REQUIRED: dict[str, tuple[str, ...]] = {
    "critter": ("category",),
    COMMUNITY_PAGE: ("section",),
}
COMMUNITY_MARK = "community-"


def is_community_key(kind: str, key: str) -> bool:
    return key.startswith(f"{kind}.{COMMUNITY_MARK}")


TEXT_FIELDS = ("name", "description", "notes")


def validate_value(kind: str, field: str, value: Any) -> Any:
    spec = KIND_FIELDS[kind].get(field)
    if spec is None:
        raise FieldError(f"'{field}' is not a field of {kind}")
    return _nested(field, spec.validate, value)


def validate_override(kind: str, field: str, value: Any) -> Any:
    spec = KIND_FIELDS[kind].get(field)
    if spec is None:
        raise FieldError(f"'{field}' is not a field of {kind}")
    if not spec.provenance:
        raise FieldError(f"'{field}' cannot be overridden: it comes from the game data only")
    return _nested(field, spec.validate, value)


def validate_game(kind: str, game: dict[str, Any]) -> dict[str, Any]:
    out = dict(game)
    for field, value in game.items():
        if field in KIND_FIELDS[kind] and value is not None:
            out[field] = validate_value(kind, field, value)
    return out
