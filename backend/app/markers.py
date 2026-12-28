import re
from typing import Any

from app.kinds import SPOTS_MAX, FieldError, spot

MAP_DIRECTION = "mapUp"
EDITOR_SPOT_ID = re.compile(r"m[0-9a-f]{10}")
REMOVED = {"removed": True}
RELEASED = "released"
KEPT_FROM_IMPORT = ("picture", "spoiler", "held")
KEPT_WHEN_RELEASED = ("spoiler",)

Marks = dict[str, dict[str, Any]]


class MapError(ValueError):
    pass


def map_change(path: str) -> bool:
    return path.startswith("markers.") or path == f"override.{MAP_DIRECTION}"


def touches_only_the_map(patch: dict[str, Any]) -> bool:
    rest = {key: value for key, value in patch.items() if key != "markers"}
    return rest in ({}, {"override": {MAP_DIRECTION: patch.get("override", {}).get(MAP_DIRECTION)}})


def merged_spots(islet_map: dict[str, Any], markers: Marks) -> Marks:
    imported: Marks = islet_map.get("spots") or {}
    merged = {}
    for spot_id in sorted({*imported, *markers}):
        found, marker = imported.get(spot_id), markers.get(spot_id)
        if marker is None:
            merged[spot_id] = found
        elif not marker.get("removed"):
            merged[spot_id] = _marked_spot(found or {}, marker)
    return merged


def _marked_spot(found: dict[str, Any], marker: dict[str, Any]) -> dict[str, Any]:
    released = found.get("held") and marker.get(RELEASED)
    kept = KEPT_WHEN_RELEASED if released else KEPT_FROM_IMPORT
    edited = {key: value for key, value in marker.items() if key != RELEASED}
    return {**{key: found[key] for key in kept if found.get(key)}, **edited}


def _held_ids(islet_map: dict[str, Any] | None) -> set[str]:
    spots = (islet_map or {}).get("spots") or {}
    return {spot_id for spot_id, found in spots.items() if found.get("held")}


def marks_after_import(
    markers: Marks, before: dict[str, Any] | None, after: dict[str, Any] | None
) -> Marks:
    newly_held = _held_ids(after) - _held_ids(before)
    return {
        spot_id: {key: value for key, value in marker.items() if key != RELEASED}
        if spot_id in newly_held
        else marker
        for spot_id, marker in markers.items()
    }


def marked_counts(islet_map: dict[str, Any], markers: Marks | None) -> dict[str, int]:
    types = [found["type"] for found in merged_spots(islet_map, markers or {}).values()]
    return {"stars": types.count("star"), "chests": types.count("chest")}


def islet_map_payload(payload: dict[str, Any], markers: Marks, show_held: bool) -> dict[str, Any]:
    islet_map = payload.get("map")
    if not islet_map:
        return {key: value for key, value in payload.items() if key not in ("map", MAP_DIRECTION)}
    spots = [
        {"id": spot_id, **found}
        for spot_id, found in merged_spots(islet_map, markers).items()
        if show_held or not found.get("held")
    ]
    shown = {key: value for key, value in islet_map.items() if key != "spots"}
    return {**payload, "map": shown, "spots": spots}


def clean_markers(islet_map: dict[str, Any], markers: Marks, raw: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(raw, dict) or len(raw) > SPOTS_MAX:
        raise FieldError(f"expected an object of at most {SPOTS_MAX} spots")
    imported = islet_map.get("spots") or {}
    return {
        spot_id: _clean_marker(islet_map, spot_id, value, imported.get(spot_id), spot_id in markers)
        for spot_id, value in raw.items()
    }


def _clean_marker(
    islet_map: dict[str, Any],
    spot_id: str,
    value: Any,
    imported: dict[str, Any] | None,
    marked: bool,
) -> dict[str, Any] | None:
    if not (imported or marked or EDITOR_SPOT_ID.fullmatch(spot_id)):
        raise FieldError(f"{spot_id[:40]}: expected an id of m and 10 hex characters")
    if value is None or value == REMOVED:
        return dict(REMOVED) if imported else None
    try:
        marker = spot(value, islet_map["world"])
    except FieldError as exc:
        raise FieldError(f"{spot_id}: {exc}") from None
    return {**marker, RELEASED: True} if imported and imported.get("held") else marker


def refuse_overflow(islet_map: dict[str, Any], before: Marks, after: Marks) -> None:
    count = len(merged_spots(islet_map, after))
    if count > SPOTS_MAX and count > len(merged_spots(islet_map, before)):
        raise MapError(f"This map is full: it already has {SPOTS_MAX} spots.")
