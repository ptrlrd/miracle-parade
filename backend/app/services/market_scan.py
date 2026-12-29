import base64
import binascii
import difflib
import json
import logging
import re
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.services import market
from app.services.blueprint_scan import (
    ScanUnavailable,
    enabled,
    picture_url,
    strip_uid,
    upstream_failure,
)
from app.services.editing import Invalid

logger = logging.getLogger("miracleparade.market")

ROWS = 3
SCAN_TIMEOUT = 60.0
SCAN_TOKENS = 400
CLOSE_ENOUGH = 0.8
PRICE_TEXT_MAX = 12
JSON_BLOCK = re.compile(r"\{.*\}", re.DOTALL)
WORDS = re.compile(r"[a-z0-9]+")

PROMPT = (
    "This is a photo from the game Petit Planet. Somewhere in it is a dark market board with "
    "exactly three rows. Each row has a crop icon, an arrow pointing up or down, a coin, and a "
    "price. Read all three rows from top to bottom. Answer JSON only: "
    '{"rows":[{"icon":"two or three words for what the icon shows","arrow":"up or down",'
    '"price":0}]}. Always return three rows.'
)


def decode(data: str) -> bytes:
    text = data.split(",", 1)[1] if data.startswith("data:") else data
    try:
        return base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError) as wrong:
        raise Invalid("The picture could not be read.") from wrong


def call_model(image_url: str) -> str:
    settings = get_settings()
    headers = {"content-type": "application/json"}
    if settings.ask_key:
        headers["authorization"] = f"Bearer {settings.ask_key}"
    body = {
        "model": settings.ask_model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": PROMPT},
                    {"type": "image_url", "image_url": {"url": image_url}},
                ],
            }
        ],
        "temperature": 0,
        "max_tokens": SCAN_TOKENS,
        "stream": False,
    }
    try:
        response = httpx.post(settings.ask_url, json=body, headers=headers, timeout=SCAN_TIMEOUT)
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as wrong:
        logger.warning("market scan failed: %s", wrong.__class__.__name__)
        raise ScanUnavailable(wrong.__class__.__name__, upstream_failure(wrong)) from wrong
    return content if isinstance(content, str) else ""


def _whole_price(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if isinstance(value, str):
        digits = re.sub(r"[\s,.']", "", value)
        value = int(digits) if digits.isdigit() and len(digits) <= PRICE_TEXT_MAX else None
    if not isinstance(value, int) or value < 0:
        return None
    return value


def read_answer(text: str) -> list[tuple[str, str, int]]:
    found = JSON_BLOCK.search(text or "")
    if not found:
        return []
    try:
        data = json.loads(found.group(0))
    except ValueError:
        return []
    entries = data.get("rows") if isinstance(data, dict) else None
    rows: list[tuple[str, str, int]] = []
    for entry in entries if isinstance(entries, list) else []:
        if not isinstance(entry, dict):
            continue
        price = _whole_price(entry.get("price"))
        if price is None:
            continue
        icon = entry.get("icon")
        arrow = entry.get("arrow")
        rows.append(
            (
                strip_uid(icon)[:60] if isinstance(icon, str) else "",
                "down"
                if isinstance(arrow, str) and arrow.strip().lower().startswith("d")
                else "up",
                price,
            )
        )
    return rows[:ROWS]


def _stem(word: str) -> str:
    for ending in ("ies", "es", "s"):
        if word.endswith(ending) and len(word) - len(ending) >= 3:
            return word[: -len(ending)] + ("y" if ending == "ies" else "")
    return word


def _tokens(text: str) -> list[str]:
    return [_stem(word) for word in WORDS.findall(text.casefold())]


def _contains(phrase: list[str], name: list[str]) -> bool:
    size = len(name)
    return bool(name) and any(
        phrase[at : at + size] == name for at in range(len(phrase) - size + 1)
    )


def match_crop(phrase: str, candidates: list[market.Crop]) -> market.Crop | None:
    words = _tokens(phrase)
    if not words:
        return None
    named = [(crop, _tokens(crop.name.get("eng", ""))) for crop in candidates]
    exact = [(crop, name) for crop, name in named if _contains(words, name)]
    if exact:
        return max(exact, key=lambda pair: len(pair[1]))[0]
    spelled = {" ".join(name): crop for crop, name in named if name}
    joined = " ".join(words)
    close = difflib.get_close_matches(joined, spelled, n=1, cutoff=CLOSE_ENOUGH)
    for word in words:
        if close:
            break
        close = difflib.get_close_matches(word, spelled, n=1, cutoff=CLOSE_ENOUGH)
    return spelled[close[0]] if close else None


def match_rows(
    session: Session, seen: list[tuple[str, str, int]], server: str | None
) -> list[dict[str, Any]]:
    data = market.public_market(session)
    everyone = list(data.crops.values())
    wanted_keys = (
        {key for group in market.wanted_groups(data, server) for key in group} if server else set()
    )
    wanted = [crop for crop in everyone if crop.key in wanted_keys]
    taken: set[str] = set()
    found: list[tuple[str, str, int, market.Crop | None]] = []
    for icon, trend, price in seen:
        pool = [crop for crop in wanted if crop.key not in taken]
        crop = match_crop(icon, pool) if pool else None
        if crop is None:
            crop = match_crop(icon, [crop for crop in everyone if crop.key not in taken])
        if crop is not None:
            taken.add(crop.key)
        found.append((icon, trend, price, crop))
    entities = market._crop_entities(session, [crop for *_rest, crop in found if crop])
    rows = []
    for icon, trend, price, crop in found:
        if crop is None:
            rows.append(
                {"crop": None, "name": icon or "?", "price": price, "trend": trend, "check": False}
            )
            continue
        payload = market._crop_payload(entities, crop)
        rows.append(
            {
                "crop": {"id": payload["id"], "icon": payload["icon"]},
                "name": crop.name.get("eng", crop.key),
                "price": price,
                "trend": trend,
                "check": not crop.low <= price <= crop.high,
            }
        )
    return rows


def scan(session: Session, data: str, server: str | None) -> dict[str, Any]:
    if not enabled():
        raise ScanUnavailable("off", transient=True)
    image_url = picture_url(decode(data))
    seen = read_answer(call_model(image_url))
    if not seen:
        return {"rows": [], "readable": False}
    return {"rows": match_rows(session, seen, server), "readable": True}
