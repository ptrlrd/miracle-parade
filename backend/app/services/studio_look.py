import json
import logging
import threading
import time
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.config import get_settings
from app.services.editing import ServiceError

logger = logging.getLogger("miracleparade.studio_look")

BODY_LOOK_SLOTS = frozenset({"hair", "eyes", "eyebrows", "brows", "face", "blush"})
COVER_SLOTS = ("top", "bottom", "shoes", "socks")
STARTER_PIECE_IDS = (60372, 60386, 60387, 60388, 60536, 60381)
STARTER_SKIN = "1"
LOOK_COLORS = ("skin", "hair_color", "eye_color")
MANIFEST_BYTES_MAX = 4_000_000
MANIFEST_TTL_SECONDS = 600
MANIFEST_FAILURE_SECONDS = 30
MANIFEST_TIMEOUT_SECONDS = 6.0
MANIFEST_DEADLINE_SECONDS = 10.0


class LookUnavailable(ServiceError):
    status = 503


@dataclass
class Piece:
    id: int
    slot: str
    blocks: list[str] = field(default_factory=list)
    game_slots: list[int] = field(default_factory=list)


@dataclass
class Manifest:
    slots: list[tuple[str, bool]]
    pieces: dict[int, Piece]
    skins: set[str]

    def body_look(self, slot_id: str) -> bool:
        return any(found == slot_id and body for found, body in self.slots)


def _object(value: Any) -> dict[str, Any] | None:
    return value if isinstance(value, dict) else None


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _positive(value: Any) -> int | None:
    if isinstance(value, str) and value.isascii() and value.isdigit():
        value = int(value)
    if isinstance(value, int) and not isinstance(value, bool) and 0 < value < 2**53:
        return value
    return None


def _strings(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [
        str(entry)
        for entry in value
        if isinstance(entry, str) or (isinstance(entry, int) and not isinstance(entry, bool))
    ]


def _piece(key: str, raw: Any) -> Piece | None:
    found = _object(raw)
    id_ = _positive(key)
    if id_ is None or found is None:
        return None
    slot = found.get("slot")
    if not isinstance(found.get("file"), str) or not isinstance(slot, str) or not slot:
        return None
    return Piece(
        id=id_,
        slot=slot,
        blocks=[other for other in _strings(found.get("blocks")) if other != slot],
        game_slots=[
            number
            for number in (
                found.get("gameSlots") if isinstance(found.get("gameSlots"), list) else []
            )
            if isinstance(number, int) and not isinstance(number, bool)
        ],
    )


def read_manifest(raw: Any) -> Manifest | None:
    found = _object(raw)
    body = _object(found.get("body")) if found else None
    if found is None or body is None or not isinstance(body.get("file"), str) or not body["file"]:
        return None
    pieces: dict[int, Piece] = {}
    if isinstance(found.get("pieces"), dict):
        for key, value in found["pieces"].items():
            if piece := _piece(key, value):
                pieces[piece.id] = piece
    ordered = dict(sorted(pieces.items()))
    slots: list[tuple[str, bool]] = []
    seen: set[str] = set()

    def add(slot_id: str, flagged: bool) -> None:
        if not slot_id or slot_id in seen:
            return
        seen.add(slot_id)
        slots.append((slot_id, flagged or slot_id in BODY_LOOK_SLOTS))

    if isinstance(found.get("slots"), list):
        for slot in found["slots"]:
            entry = _object(slot)
            if entry is not None and isinstance(entry.get("id"), str):
                add(entry["id"], entry.get("body") is True or entry.get("bodyLook") is True)
    for piece in ordered.values():
        add(piece.slot, False)
    skins = set()
    if isinstance(found.get("skins"), list):
        for swatch in found["skins"]:
            entry = _object(swatch)
            if entry is None or not isinstance(entry.get("color"), str):
                continue
            if isinstance(entry.get("id"), str | int) and not isinstance(entry.get("id"), bool):
                color = entry["color"]
                if len(color) == 7 and color[0] == "#" and _hex(color[1:]):
                    skins.add(str(entry["id"]))
    return Manifest(slots=slots, pieces=ordered, skins=skins)


def _hex(text: str) -> bool:
    return all(char in "0123456789abcdefABCDEF" for char in text)


def _in_slot(manifest: Manifest, slot: str, id_: int | None) -> Piece | None:
    piece = manifest.pieces.get(id_) if id_ is not None else None
    return piece if piece is not None and piece.slot == slot else None


def known_picks(manifest: Manifest, picks: dict[str, int]) -> dict[str, int]:
    chosen: dict[str, Piece] = {}
    for slot, _ in manifest.slots:
        if piece := _in_slot(manifest, slot, picks.get(slot)):
            chosen[slot] = piece
    for piece in list(chosen.values()):
        if chosen.get(piece.slot) is not piece:
            continue
        for blocked in piece.blocks:
            chosen.pop(blocked, None)
    return {slot: piece.id for slot, piece in chosen.items()}


def wear(manifest: Manifest, picks: dict[str, int], id_: int) -> dict[str, int]:
    piece = manifest.pieces.get(id_)
    if piece is None:
        return picks
    after: dict[str, int] = {}
    for slot, worn in picks.items():
        other = manifest.pieces.get(worn)
        if slot == piece.slot or slot in piece.blocks:
            continue
        if other is not None and piece.slot in other.blocks:
            continue
        if other is not None and any(number in piece.game_slots for number in other.game_slots):
            continue
        after[slot] = worn
    after[piece.slot] = piece.id
    return after


def picks_from_ids(manifest: Manifest, ids: list[int]) -> dict[str, int]:
    picks: dict[str, int] = {}
    for id_ in ids:
        picks = wear(manifest, picks, id_)
    return picks


def _starter_picks(manifest: Manifest) -> dict[str, int]:
    picks: dict[str, int] = {}
    for id_ in STARTER_PIECE_IDS:
        piece = manifest.pieces.get(id_)
        if piece is not None and piece.slot not in picks:
            picks[piece.slot] = id_
    return picks


def with_starter(manifest: Manifest, look: dict[str, Any]) -> dict[str, Any]:
    starter = _starter_picks(manifest)
    picks = known_picks(manifest, look["pieces"])
    if not picks:
        kept = {**look, "pieces": known_picks(manifest, starter)}
        if "skin" not in kept and STARTER_SKIN in manifest.skins:
            kept["skin"] = STARTER_SKIN
        return kept
    blocked: set[str] = set()
    for id_ in picks.values():
        blocked.update(manifest.pieces[id_].blocks)
    filled = dict(picks)
    for slot in COVER_SLOTS:
        if slot in filled or slot in blocked or slot not in starter:
            continue
        filled[slot] = starter[slot]
        blocked.update(manifest.pieces[starter[slot]].blocks)
    return {**look, "pieces": filled}


def look_from_ids(
    manifest: Manifest,
    ids: list[int],
    dropped: int,
    current: dict[str, Any] | None,
) -> dict[str, Any] | None:
    known = [id_ for id_ in ids if id_ in manifest.pieces]
    if not known:
        return None
    picks = picks_from_ids(manifest, known)
    look = with_starter(manifest, {"pieces": picks})
    shown = [
        id_
        for id_ in known_picks(manifest, look["pieces"]).values()
        if not manifest.body_look(manifest.pieces[id_].slot)
    ]
    kept = set(known_picks(manifest, picks).values())
    clashed = [
        id_
        for id_ in dict.fromkeys(known)
        if id_ not in kept and not manifest.body_look(manifest.pieces[id_].slot)
    ]
    current = current or {}
    for key in LOOK_COLORS:
        if isinstance(current.get(key), str) and current[key]:
            look[key] = current[key]
    before = current.get("pieces") if isinstance(current.get("pieces"), dict) else {}
    return {
        "look": look,
        "worn": len(shown),
        "left": len(ids) - len(known) + dropped,
        "overlap": len(clashed),
        "replaced": bool(before) and before != look["pieces"],
    }


_cache: dict[str, Any] = {"until": 0.0, "value": None, "refreshing": None}
_cache_lock = threading.Lock()


def reset_cache() -> None:
    with _cache_lock:
        _cache.update(until=0.0, value=None, refreshing=None)


def _download() -> Manifest | None:
    settings = get_settings()
    deadline = time.monotonic() + MANIFEST_DEADLINE_SECONDS
    try:
        with httpx.stream(
            "GET",
            settings.studio_manifest_url,
            headers={"user-agent": settings.uid_import_user_agent, "accept": "application/json"},
            timeout=MANIFEST_TIMEOUT_SECONDS,
            follow_redirects=False,
        ) as response:
            if response.status_code != 200:
                return None
            body = bytearray()
            for chunk in response.iter_bytes():
                body.extend(chunk)
                if len(body) > MANIFEST_BYTES_MAX or time.monotonic() > deadline:
                    return None
        return read_manifest(json.loads(bytes(body)))
    except (httpx.HTTPError, ValueError, RecursionError):
        logger.warning("studio manifest could not be read")
        return None


def _refresh() -> None:
    found = None
    try:
        found = _download()
    finally:
        with _cache_lock:
            previous = _cache["value"]
            kept = found or previous
            wait = MANIFEST_TTL_SECONDS if found else MANIFEST_FAILURE_SECONDS
            refreshing = _cache["refreshing"]
            _cache.update(until=time.monotonic() + wait, value=kept, refreshing=None)
        refreshing.set()


def manifest() -> Manifest:
    if not get_settings().studio_manifest_url:
        raise LookUnavailable("Saving a look is not set up.")
    with _cache_lock:
        fresh = _cache["until"] > time.monotonic()
        found = _cache["value"]
        leading = not fresh and _cache["refreshing"] is None
        pending = _cache["refreshing"]
        if leading:
            pending = _cache["refreshing"] = threading.Event()
    if leading:
        _refresh()
        with _cache_lock:
            found = _cache["value"]
    elif not fresh and found is None and pending is not None:
        pending.wait(MANIFEST_DEADLINE_SECONDS + MANIFEST_TIMEOUT_SECONDS)
        with _cache_lock:
            found = _cache["value"]
    if found is None:
        raise LookUnavailable("The outfit studio is not answering.")
    return found
