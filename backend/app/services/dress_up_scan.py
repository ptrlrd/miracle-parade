import base64
import difflib
import io
import json
import logging
import re
import threading
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any

import httpx
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Entity
from app.serialize import public_condition
from app.services import blueprint_scan, icon_match
from app.services.blueprint_scan import ScanUnavailable, enabled, plain
from app.services.editing import Actor, Forbidden, Invalid
from app.services.uploads import FORMATS, MAX_BYTES, MAX_SIDE

logger = logging.getLogger("miracleparade.studio")

PICTURES_MAX = 6
VISUAL_READS_MAX = 2
MODEL_CALLS_MAX = 16
WORKERS = 3
REPLY_TOKENS = 700
CALL_TIMEOUT = 90.0
TEMPERATURE = 0.0
QUALITY = 85
HEADER_WIDTH = 1400
CHARACTER_HEIGHT = 900
PANEL_WIDTH = 700
FULL_WIDTH = 1600

REFERENCE_SIZE = (2000, 837)
CHARACTER_BOX = (0.35, 0.14, 0.69, 0.91)
CHARACTER_SHIFT = 0.049
HEADER_HEIGHT = 0.20
PANEL_BOX = (0.70, 0.14, 1.0, 0.91)
CORNER_MASK = (0.75, 0.93)

ICON_TABS = ("sets", "dress", "top", "bottom", "socks", "shoes", "accessories", "appearance")
APPEARANCE_TABS = {"hairstyle": "hair", "hair": "hair", "eyes": "eyes", "brows": "eyebrows"}
TAB_CATEGORIES: dict[str, tuple[str, ...]] = {
    "dress": ("dress",),
    "top": ("top",),
    "bottom": ("bottom",),
    "socks": ("socks",),
    "shoes": ("shoes",),
    "accessories": ("hat", "accessory", "bag"),
    "hair": ("hair",),
    "eyes": ("face",),
    "eyebrows": ("face",),
}
VISUAL_SLOTS: dict[str, tuple[str, ...]] = {
    "hat": ("hat",),
    "hair": ("hair",),
    "top": ("top",),
    "dress": ("dress",),
    "bottom": ("bottom",),
    "socks": ("socks",),
    "shoes": ("shoes",),
    "held": ("accessory", "bag"),
}
SHORTLIST = 14
HOW_RANK = {"visual": 0, "icon": 1, "name": 2}
VISUAL_TABS = ("sets", "dress", "top", "bottom", "socks", "shoes", "accessories")
CONFIDENCE_NAME = 0.95
CONFIDENCE_NAME_CLOSE = 0.7
CONFIDENCE_ICON = 0.6
CONFIDENCE_ICON_MAX = 0.95
CONFIDENCE_VISUAL = 0.35
CLOSE_ENOUGH = 0.88
CLOSE_MARGIN = 0.03
CLOSE_MIN_LENGTH = 4
NAME_MAX = 60
UID_DIGITS = re.compile(r"\d{6,}")
SKIN_NAME = re.compile(r"#\s*(\d{1,3})")
HEX = re.compile(r"#[0-9a-fA-F]{6}")
JSON_BLOCK = re.compile(r"\{.*\}", re.DOTALL)
WORDS = re.compile(r"[a-z0-9]+")

HEADER_PROMPT = (
    "You read the top strip of a screenshot from the game Petit Planet. Answer JSON only: "
    '{"dressUp": true, "icon": 1, "tab": "", "name": ""}. '
    '"dressUp" is true only when the strip belongs to the Dress Up screen: a two-line title in the '
    "top-left (the screen name over the current tab name, in any language), a rounded bar of 8 "
    "icons along the top center, and sometimes an item name in the top-right. "
    '"icon" is the position from 1 to 8, counting from the left, of the highlighted yellow icon in '
    'that bar, or 0 if none is highlighted. "tab" is only for icon 8 (appearance): read the second '
    'title line and answer "hairstyle", "eyes", "brows" or "skin", otherwise "". "name" is the '
    "item name in the top-right, copied exactly as written in its own language, or an empty "
    'string when there is none. A skin tone is written like "#7". Never copy a user id.'
)

DESCRIBE_PROMPT = (
    "This picture shows one chibi character from the game Petit Planet, front-facing, on a plain "
    "background. Describe what the character wears, slot by slot. Answer JSON only: "
    '{"hat": null, "hair": {"type": "...", "colors": ["..."], "features": ["..."]}, "top": null, '
    '"dress": null, "bottom": null, "socks": null, "shoes": null, "held": null}. '
    'Use null for a slot that is empty or not visible. "dress" is a one-piece outfit or a full '
    'suit. "held" is an object in the hand, on the back or another accessory. "type" is the '
    'plain garment word (for example "beret", "shorts", "jacket", "boots"). "colors" are the main '
    'colors in simple words. "features" are up to three distinctive details such as patterns, '
    "ribbons, stars or animals. Do not guess hidden parts."
)

CHOOSE_PROMPT = (
    "This picture shows one chibi character from the game Petit Planet. For each slot below there "
    "is a list of candidate pieces. Choose the one name from that slot's list that best matches "
    "what the character wears in that slot, or null when none of them fits or the slot is empty. "
    "Answer JSON only, with the slot names as keys and the chosen name copied exactly from the "
    "list as values."
)

COLOR_PROMPT = (
    "This picture is the right-hand panel of the Dress Up screen of the game Petit Planet. It "
    "shows a grid of color swatches and one of them has a check mark. Answer JSON only: "
    '{"hex": "#rrggbb"} with your best estimate of the color of the swatch that has the check '
    'mark, or {"hex": ""} if you cannot tell.'
)


@dataclass
class Header:
    dress_up: bool
    tab: str | None
    name: str | None


@dataclass
class Candidate:
    key: str
    names: dict[str, str]
    description: str = ""
    category: str = ""
    icon: str = ""
    pieces: list[str] = field(default_factory=list)


@dataclass
class Catalog:
    sets: list[Candidate]
    clothing: list[Candidate]


class Budget:
    def __init__(self, calls: int = MODEL_CALLS_MAX, visual: int = VISUAL_READS_MAX):
        self.calls = calls
        self.visual = visual
        self.lock = threading.Lock()

    def call(self) -> bool:
        with self.lock:
            if self.calls <= 0:
                return False
            self.calls -= 1
            return True

    def visual_read(self) -> bool:
        with self.lock:
            if self.visual <= 0:
                return False
            self.visual -= 1
            return True


def open_picture(raw: bytes) -> Image.Image:
    if len(raw) > MAX_BYTES:
        raise Invalid("The picture can be up to 8 MB.")
    try:
        picture = Image.open(io.BytesIO(raw))
        if picture.format not in FORMATS:
            raise Invalid("The picture has to be a PNG, JPEG or WebP.")
        if max(picture.size) > MAX_SIDE:
            raise Invalid("The picture is too large.")
        picture.load()
    except (UnidentifiedImageError, OSError) as broken:
        raise Invalid("That file is not a picture.") from broken
    return ImageOps.exif_transpose(picture).convert("RGB")


def character_box(width: int, height: int) -> tuple[int, int, int, int]:
    _left, top, _right, bottom = CHARACTER_BOX
    reference_width, reference_height = REFERENCE_SIZE
    box_width = (CHARACTER_BOX[2] - CHARACTER_BOX[0]) * reference_width / reference_height * height
    box_width = min(box_width, width)
    center = width / 2 + CHARACTER_SHIFT * height
    left = round(min(max(center - box_width / 2, 0), width - box_width))
    return left, round(top * height), round(left + box_width), round(bottom * height)


def header_box(width: int, height: int) -> tuple[int, int, int, int]:
    return 0, 0, width, round(HEADER_HEIGHT * height)


def panel_box(width: int, height: int) -> tuple[int, int, int, int]:
    left, top, right, bottom = PANEL_BOX
    return round(left * width), round(top * height), round(right * width), round(bottom * height)


def mask_corner(picture: Image.Image) -> Image.Image:
    width, height = picture.size
    masked = picture.copy()
    left, top = CORNER_MASK
    masked.paste((128, 128, 128), (round(left * width), round(top * height), width, height))
    return masked


def encode(picture: Image.Image, longest: int, by: str = "width") -> str:
    shown = picture.copy()
    scale = longest / (shown.width if by == "width" else shown.height)
    if scale < 1:
        shown = shown.resize(
            (max(1, round(shown.width * scale)), max(1, round(shown.height * scale)))
        )
    out = io.BytesIO()
    shown.save(out, "JPEG", quality=QUALITY)
    return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode()


def ask_model(system: str, user: str, image_url: str, budget: Budget) -> str:
    if not budget.call():
        return ""
    settings = get_settings()
    headers = {"content-type": "application/json"}
    if settings.ask_key:
        headers["authorization"] = f"Bearer {settings.ask_key}"
    body = {
        "model": settings.ask_model,
        "messages": [
            {"role": "system", "content": system},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": user},
                    {"type": "image_url", "image_url": {"url": image_url}},
                ],
            },
        ],
        "temperature": TEMPERATURE,
        "max_tokens": REPLY_TOKENS,
        "stream": False,
    }
    try:
        response = httpx.post(settings.ask_url, json=body, headers=headers, timeout=CALL_TIMEOUT)
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as wrong:
        logger.warning("dress up scan failed: %s", wrong.__class__.__name__)
        raise ScanUnavailable(wrong.__class__.__name__) from wrong
    return content if isinstance(content, str) else ""


def json_object(text: str) -> dict[str, Any]:
    found = JSON_BLOCK.search(text or "")
    if not found:
        return {}
    try:
        data = json.loads(found.group(0))
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def clean_name(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    text = unicodedata.normalize("NFKC", value).strip()
    if not text or len(text) > NAME_MAX:
        return None
    if UID_DIGITS.search(text) or "uid" in text.casefold():
        return None
    return text


def read_header(text: str) -> Header:
    data = json_object(text)
    if data.get("dressUp") is not True:
        return Header(False, None, None)
    icon = data.get("icon")
    tab = None
    if isinstance(icon, int) and not isinstance(icon, bool) and 1 <= icon <= len(ICON_TABS):
        tab = ICON_TABS[icon - 1]
    sub = data.get("tab")
    sub = sub.strip().casefold() if isinstance(sub, str) else ""
    name = clean_name(data.get("name"))
    if tab in (None, "appearance"):
        if sub == "skin" or (name and SKIN_NAME.fullmatch(name)):
            tab = "skin"
        elif sub in APPEARANCE_TABS:
            tab = APPEARANCE_TABS[sub]
        elif tab is None and sub in ("outfits", "outfit"):
            tab = "sets"
        else:
            tab = None
    return Header(True, tab, name)


def skin_number(name: str | None) -> int | None:
    found = SKIN_NAME.fullmatch(unicodedata.normalize("NFKC", name or "").strip())
    return int(found.group(1)) if found else None


def read_color(text: str) -> str | None:
    value = json_object(text).get("hex")
    return value.lower() if isinstance(value, str) and HEX.fullmatch(value.strip()) else None


def _text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _piece_keys(value: Any) -> list[str]:
    keys: list[str] = []
    for entry in value if isinstance(value, list) else []:
        key = entry.get("id") if isinstance(entry, dict) else entry
        if isinstance(key, str):
            keys.append(key)
    return keys


def load_catalog(session: Session) -> Catalog:
    rows = session.execute(
        select(
            Entity.key,
            Entity.kind,
            Entity.name,
            Entity.description,
            Entity.icon,
            Entity.game,
            Entity.override,
        ).where(Entity.kind.in_(("clothing", "outfit-set")), public_condition())
    ).all()
    catalog = Catalog([], [])
    for key, kind, name, description, icon, game, override in rows:
        game, override = game or {}, override or {}
        if kind == "outfit-set":
            pieces = _piece_keys(override.get("pieces", game.get("pieces")))
            catalog.sets.append(Candidate(key, name or {}, pieces=pieces))
        else:
            category = override.get("category", game.get("category"))
            catalog.clothing.append(
                Candidate(
                    key,
                    name or {},
                    (description or {}).get("eng", ""),
                    category if isinstance(category, str) else "other",
                    icon or "",
                )
            )
    return catalog


def _close(
    wanted: str, spelled: dict[str, list[Candidate]]
) -> tuple[list[Candidate], float] | None:
    scored = sorted(
        (
            (difflib.SequenceMatcher(None, wanted, spelling).ratio(), spelling)
            for spelling in spelled
        ),
        reverse=True,
    )
    if not scored or scored[0][0] < CLOSE_ENOUGH:
        return None
    best_keys = {candidate.key for candidate in spelled[scored[0][1]]}
    for ratio, spelling in scored[1:]:
        if scored[0][0] - ratio >= CLOSE_MARGIN:
            break
        if {candidate.key for candidate in spelled[spelling]} - best_keys:
            return None
    return spelled[scored[0][1]], scored[0][0]


def match_name(pool: list[Candidate], name: str) -> tuple[list[Candidate], bool] | None:
    wanted = plain(name)
    if not wanted:
        return None
    spelled: dict[str, list[Candidate]] = {}
    for candidate in pool:
        for text in candidate.names.values():
            if isinstance(text, str) and plain(text):
                found = spelled.setdefault(plain(text), [])
                if candidate not in found:
                    found.append(candidate)
    if wanted in spelled:
        return spelled[wanted], True
    if len(wanted) < CLOSE_MIN_LENGTH:
        return None
    nearby = _close(wanted, spelled)
    return (nearby[0], False) if nearby else None


def pool_for(catalog: Catalog, tab: str | None) -> list[Candidate]:
    if tab == "sets":
        return catalog.sets
    if tab in TAB_CATEGORIES:
        return [piece for piece in catalog.clothing if piece.category in TAB_CATEGORIES[tab]]
    return catalog.clothing


def label_of(candidate: Candidate, locale: str) -> str:
    return candidate.names.get(locale) or candidate.names.get("eng") or candidate.key


def named_item(catalog: Catalog, tab: str, name: str, locale: str) -> dict[str, Any] | None:
    found = match_name(pool_for(catalog, tab), name)
    if found is None:
        return None
    matches, sure = found
    first = matches[0]
    return {
        "how": "name",
        "tab": tab,
        "slot": slot_of(tab, first),
        "name": name,
        "label": label_of(first, locale),
        "sure": sure,
        "confidence": CONFIDENCE_NAME if sure else CONFIDENCE_NAME_CLOSE,
        "refs": [match.key for match in matches[:4]],
        "setPieces": first.pieces if tab == "sets" else None,
    }


def slot_of(tab: str, piece: Candidate) -> str:
    if tab in ("sets", "hair", "eyes", "eyebrows"):
        return tab
    return piece.category


def icon_item(
    picture: Image.Image,
    catalog: Catalog,
    tab: str,
    locale: str,
    fetch: Any = None,
) -> dict[str, Any] | None:
    badge = icon_match.find_badge(picture)
    if badge is None:
        return None
    pool = [piece for piece in pool_for(catalog, tab) if piece.icon]
    by_key = {piece.key: piece for piece in pool}
    candidates = icon_match.signatures_for(
        [(piece.key, piece.icon) for piece in pool], fetch or icon_match.fetch_icon
    )
    crop, allowed = icon_match.thumbnail(picture, badge)
    found = icon_match.best_match(crop, allowed, candidates)
    if found is None:
        return None
    key, _distance, ratio = found
    piece = by_key[key]
    margin = min(1.0, (ratio - icon_match.ACCEPT_RATIO) / (2 - icon_match.ACCEPT_RATIO))
    return {
        "how": "icon",
        "tab": tab,
        "slot": slot_of(tab, piece),
        "name": "",
        "label": label_of(piece, locale),
        "sure": True,
        "confidence": round(CONFIDENCE_ICON + (CONFIDENCE_ICON_MAX - CONFIDENCE_ICON) * margin, 2),
        "refs": [key],
        "setPieces": None,
    }


def _stem(word: str) -> str:
    for ending in ("ies", "es", "s"):
        if word.endswith(ending) and len(word) - len(ending) >= 3:
            return word[: -len(ending)] + ("y" if ending == "ies" else "")
    return word


def tokens(text: str) -> set[str]:
    return {_stem(word) for word in WORDS.findall(text.casefold())}


def description_words(entry: Any) -> tuple[set[str], set[str]]:
    if not isinstance(entry, dict):
        return set(), set()
    kind = entry.get("type")
    others: list[str] = []
    for part in ("colors", "features"):
        values = entry.get(part)
        if isinstance(values, list):
            others.extend(value for value in values if isinstance(value, str))
    return tokens(kind if isinstance(kind, str) else ""), tokens(" ".join(others))


def shortlist(catalog: Catalog, slot: str, entry: Any, size: int = SHORTLIST) -> list[Candidate]:
    kind_words, other_words = description_words(entry)
    pool = [piece for piece in catalog.clothing if piece.category in VISUAL_SLOTS[slot]]
    scored = []
    for piece in pool:
        in_name = tokens(piece.names.get("eng", ""))
        in_text = tokens(piece.description)
        score = 3 * len(kind_words & in_name) + len(kind_words & in_text)
        score += 2 * len(other_words & in_name) + len(other_words & in_text)
        if score > 0:
            scored.append((-score, piece.names.get("eng", ""), piece))
    scored.sort(key=lambda row: row[:2])
    return [piece for _score, _name, piece in scored[:size]]


def read_description(text: str) -> dict[str, dict[str, Any]]:
    data = json_object(text)
    return {slot: data[slot] for slot in VISUAL_SLOTS if isinstance(data.get(slot), dict)}


def read_choices(text: str, lists: dict[str, list[Candidate]]) -> dict[str, Candidate]:
    data = json_object(text)
    chosen: dict[str, Candidate] = {}
    for slot, candidates in lists.items():
        name = data.get(slot)
        if not isinstance(name, str):
            continue
        for candidate in candidates:
            if plain(candidate.names.get("eng", "")) == plain(name):
                chosen[slot] = candidate
                break
    return chosen


def describe_slot(slot: str, entry: dict[str, Any]) -> str:
    kind = _text(entry.get("type"))
    colors = [value for value in entry.get("colors", []) if isinstance(value, str)][:3]
    return " ".join([*colors, kind or slot]).strip()[:NAME_MAX]


def visual_items(
    catalog: Catalog, character_url: str, locale: str, budget: Budget
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    described = read_description(
        ask_model(DESCRIBE_PROMPT, "Describe the outfit.", character_url, budget)
    )
    lists = {slot: shortlist(catalog, slot, entry) for slot, entry in described.items()}
    lists = {slot: pieces for slot, pieces in lists.items() if pieces}
    chosen: dict[str, Candidate] = {}
    if lists:
        menu = "\n\n".join(
            f"{slot}:\n" + "\n".join(f"- {piece.names.get('eng', piece.key)}" for piece in pieces)
            for slot, pieces in lists.items()
        )
        chosen = read_choices(ask_model(CHOOSE_PROMPT, menu, character_url, budget), lists)
    items = [
        {
            "how": "visual",
            "tab": slot,
            "slot": piece.category,
            "name": describe_slot(slot, described[slot]),
            "label": label_of(piece, locale),
            "sure": False,
            "confidence": CONFIDENCE_VISUAL,
            "refs": [piece.key],
            "setPieces": None,
        }
        for slot, piece in chosen.items()
    ]
    missing = [
        {"tab": slot, "name": describe_slot(slot, entry)}
        for slot, entry in described.items()
        if slot not in chosen
    ]
    return items, missing


@dataclass
class PictureResult:
    kind: str
    tab: str | None = None
    name: str | None = None
    items: list[dict[str, Any]] = field(default_factory=list)
    unmatched: list[dict[str, Any]] = field(default_factory=list)
    skin: int | None = None
    colors: list[dict[str, str]] = field(default_factory=list)


def read_picture(raw: bytes, catalog: Catalog, locale: str, budget: Budget) -> PictureResult:
    picture = open_picture(raw)
    width, height = picture.size
    header = read_header(
        ask_model(
            HEADER_PROMPT,
            "Read the strip.",
            encode(picture.crop(header_box(width, height)), HEADER_WIDTH),
            budget,
        )
    )
    if not header.dress_up:
        return PictureResult("other")
    result = PictureResult("dressUp", header.tab, header.name)
    tab, name = header.tab, header.name
    if tab == "skin":
        result.skin = skin_number(name)
        if name and result.skin is None:
            result.unmatched.append({"tab": "skin", "name": name})
        return result
    item = None
    if name and tab:
        item = named_item(catalog, tab, name, locale)
        if item is None:
            result.unmatched.append({"tab": tab, "name": name})
    if item is None and tab in TAB_CATEGORIES:
        item = icon_item(picture, catalog, tab, locale)
    if item:
        result.items.append(item)
        if tab in ("hair", "eyes"):
            panel = picture.crop(panel_box(width, height))
            color = read_color(
                ask_model(
                    COLOR_PROMPT, "Read the checked swatch.", encode(panel, PANEL_WIDTH), budget
                )
            )
            if color:
                result.colors.append({"target": tab, "hex": color})
        return result
    if tab in VISUAL_TABS and budget.visual_read():
        crop = picture.crop(character_box(width, height))
        visual, missing = visual_items(
            catalog, encode(crop, CHARACTER_HEIGHT, "height"), locale, budget
        )
        result.items.extend(visual)
        result.unmatched.extend(missing)
    return result


def read_other(
    session: Session, actor: Actor, raw: bytes, catalog: Catalog, locale: str, budget: Budget
) -> PictureResult:
    if not budget.visual_read() or not budget.call():
        return PictureResult("skipped")
    masked = mask_corner(open_picture(raw))
    out = io.BytesIO()
    masked.save(out, "JPEG", quality=QUALITY)
    found = blueprint_scan.scan(session, actor, out.getvalue(), locale, "outfit")
    labels = {piece.key: piece for piece in catalog.clothing}
    result = PictureResult("other")
    for piece in found["pieces"]:
        match = labels.get(piece["ref"])
        result.items.append(
            {
                "how": "visual",
                "tab": match.category if match else "",
                "slot": match.category if match else "",
                "name": piece["ref"],
                "label": label_of(match, locale) if match else piece["ref"],
                "sure": bool(piece["sure"]),
                "confidence": CONFIDENCE_VISUAL,
                "refs": [piece["ref"]],
                "setPieces": None,
            }
        )
    result.unmatched = [{"tab": "", "name": name} for name in found["unmatched"]]
    return result


def merge(results: list[PictureResult]) -> dict[str, Any]:
    items: dict[str, dict[str, Any]] = {}
    for result in results:
        for item in result.items:
            key = item["slot"] or item["refs"][0]
            old = items.get(key)
            if old is None or HOW_RANK[item["how"]] > HOW_RANK[old["how"]]:
                items[key] = item
    skins = [result.skin for result in results if result.skin is not None]
    colors: dict[str, str] = {}
    for result in results:
        for color in result.colors:
            colors.setdefault(color["target"], color["hex"])
    unmatched: list[dict[str, Any]] = []
    for result in results:
        for miss in result.unmatched:
            if miss not in unmatched:
                unmatched.append(miss)
    return {
        "pictures": [
            {"kind": result.kind, "tab": result.tab, "name": result.name} for result in results
        ],
        "items": sorted(items.values(), key=lambda item: (item["slot"] != "sets", item["slot"])),
        "skin": skins[0] if skins else None,
        "colors": [{"target": target, "hex": hex_} for target, hex_ in colors.items()],
        "unmatched": unmatched,
    }


def scan(session: Session, actor: Actor, pictures: list[bytes], locale: str) -> dict[str, Any]:
    if actor.is_bot:
        raise Forbidden("Scans are for people, not bots.")
    if not enabled():
        raise ScanUnavailable("off")
    if not pictures or len(pictures) > PICTURES_MAX:
        raise Invalid(f"Send between 1 and {PICTURES_MAX} pictures.")
    catalog = load_catalog(session)
    budget = Budget()
    for raw in pictures:
        open_picture(raw)

    def one(raw: bytes) -> PictureResult:
        return read_picture(raw, catalog, locale, budget)

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        results = list(pool.map(one, pictures))
    final: list[PictureResult] = []
    for raw, result in zip(pictures, results, strict=True):
        final.append(
            read_other(session, actor, raw, catalog, locale, budget)
            if result.kind == "other"
            else result
        )
    return merge(final)
