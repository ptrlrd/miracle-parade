import base64
import difflib
import io
import json
import logging
import re
import struct
import unicodedata
from typing import Any

import httpx
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Entity
from app.serialize import public_condition
from app.services.blueprints import OUTFIT_PIECE_KINDS, PIECE_KINDS, QTY_MAX
from app.services.editing import Actor, Forbidden, Invalid
from app.services.uploads import FORMATS, MAX_BYTES, MAX_SIDE

logger = logging.getLogger("miracleparade.blueprints")

SCAN_WIDTH = 1600
SCAN_QUALITY = 85
SCAN_TIMEOUT = 90.0
SCAN_TOKENS = 2000
ITEMS_MAX = 80
OUTFIT_ITEMS_MAX = 20
CLOSE_ENOUGH = 0.82
CATALOG_KINDS = ("furniture", "forage", "crop")
JSON_BLOCK = re.compile(r"\{.*\}", re.DOTALL)
NOT_WORD = re.compile(r"[\W_]+", re.UNICODE)
UID_TOKEN = re.compile(r"\d{6,}|\buid\b", re.IGNORECASE)

SYSTEM_PROMPT = (
    "You read screenshots from the cozy game Petit Planet and list the decorations in them. "
    "Answer with JSON only, in this shape: "
    '{"screen": "list" or "scene", "items": [{"name": "...", "qty": 1}]}. '
    "If the screenshot shows a list of items with names, such as a blueprint's piece list, "
    'set "screen" to "list", copy every item name exactly as written, in its language, '
    "and use the count shown next to it (1 if there is none). "
    'If it shows a decorated room or outdoor area, set "screen" to "scene", name each distinct '
    "decoration you can see using the closest English name from the catalog below, and estimate "
    "how many of each are visible. Leave out characters, creatures, walls, floors, ground and sky. "
    f"List at most {ITEMS_MAX} items. If you are unsure of a name, leave that item out."
)

OUTFIT_PROMPT = (
    "You read screenshots from the cozy game Petit Planet and list the clothing in them. "
    "Answer with JSON only, in this shape: "
    '{"screen": "list" or "scene", "items": [{"name": "...", "qty": 1}]}. '
    "If the screenshot shows a list of clothing with names, such as a wardrobe or an outfit's "
    'piece list, set "screen" to "list" and copy every item name exactly as written, in its '
    'language. If it shows a character, set "screen" to "scene" and name each piece of clothing '
    "the character wears (hat, top, bottom, one-piece, socks, shoes, accessories) using the "
    "closest English name from the catalog below. Use 1 for every count. Leave out furniture, "
    f"scenery and other characters. List at most {OUTFIT_ITEMS_MAX} items. If you are unsure of "
    "a name, leave that item out."
)


class ScanUnavailable(Exception):
    def __init__(self, reason: str = "", transient: bool = False):
        super().__init__(reason)
        self.transient = transient


def strip_uid(text: str) -> str:
    return " ".join(UID_TOKEN.sub(" ", text).split())


def upstream_failure(wrong: Exception) -> bool:
    if isinstance(wrong, httpx.HTTPStatusError):
        code = wrong.response.status_code
        return code == 429 or code >= 500
    return isinstance(wrong, httpx.TransportError)


def enabled() -> bool:
    return bool(get_settings().ask_url.strip())


def picture_url(raw: bytes) -> str:
    if len(raw) > MAX_BYTES:
        raise Invalid("The picture can be up to 8 MB.")
    try:
        picture = Image.open(io.BytesIO(raw))
        if picture.format not in FORMATS:
            raise Invalid("The picture has to be a PNG, JPEG or WebP.")
        if max(picture.size) > MAX_SIDE:
            raise Invalid("The picture is too large.")
        picture.load()
        picture = ImageOps.exif_transpose(picture).convert("RGB")
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        SyntaxError,
        EOFError,
        struct.error,
    ) as broken:
        raise Invalid("That file is not a picture.") from broken
    except Image.DecompressionBombError as bomb:
        raise Invalid("The picture is too large.") from bomb
    picture.thumbnail((SCAN_WIDTH, SCAN_WIDTH))
    out = io.BytesIO()
    picture.save(out, "JPEG", quality=SCAN_QUALITY)
    return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode()


def plain(name: str) -> str:
    return NOT_WORD.sub("", unicodedata.normalize("NFKC", name).casefold())


def catalog(
    session: Session, kinds: tuple[str, ...] = PIECE_KINDS
) -> list[tuple[str, str, dict[str, str]]]:
    found = session.execute(
        select(Entity.key, Entity.kind, Entity.name).where(
            Entity.kind.in_(kinds), public_condition()
        )
    ).all()
    return [(key, kind, name or {}) for key, kind, name in found]


def prompt_catalog(
    pieces: list[tuple[str, str, dict[str, str]]],
    kinds: tuple[str, ...] = CATALOG_KINDS,
    label: str = "decoration",
) -> str:
    names = sorted({name.get("eng", "") for _key, kind, name in pieces if kind in kinds} - {""})
    return f"Catalog of {label} names:\n" + "\n".join(names)


def read_answer(text: str) -> tuple[str, list[tuple[str, int]]]:
    found = JSON_BLOCK.search(text or "")
    if not found:
        return "scene", []
    try:
        data = json.loads(found.group(0))
    except ValueError:
        return "scene", []
    screen = "list" if isinstance(data, dict) and data.get("screen") == "list" else "scene"
    items: list[tuple[str, int]] = []
    for entry in (data.get("items") if isinstance(data, dict) else None) or []:
        if not isinstance(entry, dict):
            continue
        name = entry.get("name")
        qty = entry.get("qty", 1)
        name = strip_uid(name) if isinstance(name, str) else name
        if not isinstance(name, str) or not name:
            continue
        if not isinstance(qty, int) or isinstance(qty, bool):
            qty = 1
        items.append((name.strip()[:80], min(QTY_MAX, max(1, qty))))
    return screen, items[:ITEMS_MAX]


def match(
    pieces: list[tuple[str, str, dict[str, str]]],
    seen: list[tuple[str, int]],
    locale: str,
) -> dict[str, Any]:
    exact: dict[str, str] = {}
    nearby: dict[str, str] = {}
    for key, _kind, names in pieces:
        for lang, name in names.items():
            if not isinstance(name, str) or not name:
                continue
            exact.setdefault(plain(name), key)
            if lang in (locale, "eng"):
                nearby.setdefault(plain(name), key)
    totals: dict[str, int] = {}
    unsure: set[str] = set()
    unmatched: list[str] = []
    for name, qty in seen:
        wanted = plain(name)
        key = exact.get(wanted)
        if key is None and wanted:
            close = difflib.get_close_matches(wanted, nearby, n=1, cutoff=CLOSE_ENOUGH)
            if close:
                key = nearby[close[0]]
                unsure.add(key)
        if key is None:
            unmatched.append(name)
            continue
        totals[key] = min(QTY_MAX, totals.get(key, 0) + qty)
    return {
        "pieces": [
            {"ref": key, "qty": qty, "sure": key not in unsure} for key, qty in totals.items()
        ],
        "unmatched": list(dict.fromkeys(unmatched)),
    }


def call_model(
    image_url: str,
    catalog_text: str,
    prompt: str = SYSTEM_PROMPT,
    ask: str = "List the decorations in this screenshot.",
    timeout: float = SCAN_TIMEOUT,
) -> str:
    settings = get_settings()
    headers = {"content-type": "application/json"}
    if settings.ask_key:
        headers["authorization"] = f"Bearer {settings.ask_key}"
    body = {
        "model": settings.ask_model,
        "messages": [
            {"role": "system", "content": f"{prompt}\n\n{catalog_text}"},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": ask},
                    {"type": "image_url", "image_url": {"url": image_url}},
                ],
            },
        ],
        "temperature": 0.1,
        "max_tokens": SCAN_TOKENS,
        "stream": False,
    }
    try:
        response = httpx.post(settings.ask_url, json=body, headers=headers, timeout=timeout)
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as wrong:
        logger.warning("blueprint scan failed: %s", wrong.__class__.__name__)
        raise ScanUnavailable(wrong.__class__.__name__, upstream_failure(wrong)) from wrong
    return content if isinstance(content, str) else ""


def scan(
    session: Session,
    actor: Actor,
    raw: bytes,
    locale: str,
    kind: str = "blueprint",
    timeout: float = SCAN_TIMEOUT,
) -> dict[str, Any]:
    if actor.is_bot:
        raise Forbidden("Scans are for people, not bots.")
    if not enabled():
        raise ScanUnavailable("off", transient=True)
    image_url = picture_url(raw)
    if kind == "outfit":
        pieces = catalog(session, OUTFIT_PIECE_KINDS)
        session.commit()
        answer = call_model(
            image_url,
            prompt_catalog(pieces, OUTFIT_PIECE_KINDS, "clothing"),
            OUTFIT_PROMPT,
            "List the clothing in this screenshot.",
            timeout,
        )
        screen, seen = read_answer(answer)
        seen = [(name, 1) for name, _qty in seen[:OUTFIT_ITEMS_MAX]]
    else:
        pieces = catalog(session)
        session.commit()
        screen, seen = read_answer(call_model(image_url, prompt_catalog(pieces), timeout=timeout))
    found = match(pieces, seen, locale)
    if kind == "outfit":
        found["pieces"] = [{**piece, "qty": 1} for piece in found["pieces"]]
    return {"screen": screen, **found}
