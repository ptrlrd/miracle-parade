from typing import Any

MAX_STARS = 3
MAX_STAR_ENTRIES = 3_000
MAX_STAR_CHANGES = 2_000


def clean(entry: Any) -> dict[str, Any] | None:
    if not isinstance(entry, dict):
        return None
    level = entry.get("level")
    radiant = entry.get("radiant")
    if isinstance(level, bool) or not isinstance(level, int) or not 0 <= level <= MAX_STARS:
        return None
    if not isinstance(radiant, bool):
        return None
    if level == 0 and not radiant:
        return {}
    return {"level": level, "radiant": radiant}


def stored(planet: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for entry, value in ((planet or {}).get("stars") or {}).items():
        kept = clean(value)
        if kept:
            out[entry] = kept
    return out


def higher(left: dict[str, Any] | None, right: dict[str, Any]) -> dict[str, Any]:
    if not left:
        return right
    return {
        "level": max(left["level"], right["level"]),
        "radiant": left["radiant"] or right["radiant"],
    }


def changed(
    current: dict[str, dict[str, Any]],
    replace: dict[str, dict[str, Any]],
    merge: dict[str, dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    stars = dict(current)
    for entry, value in merge.items():
        if value:
            stars[entry] = higher(stars.get(entry), value)
    for entry, value in replace.items():
        if value:
            stars[entry] = value
        else:
            stars.pop(entry, None)
    return stars
