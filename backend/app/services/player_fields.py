from typing import Any

from app.config import GAME_LOCALES
from app.services.editing import Invalid

LANGUAGES = tuple(GAME_LOCALES.split(","))
LANGUAGES_MAX = 3
LOOKING_FOR = ("trade", "visit", "shop", "water", "quiet", "chat", "collect", "quests", "together")
LOOKING_MAX = 4
PLAY_TIMES = ("mornings", "afternoons", "evenings", "nights", "varies")


def pick_many(value: Any, allowed: tuple[str, ...], most: int, label: str) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, list) or not all(isinstance(each, str) for each in value):
        raise Invalid(f"The {label} must be a list.")
    unique = list(dict.fromkeys(value))
    if bad := [each for each in unique if each not in allowed]:
        raise Invalid(f"Unknown {label}: {bad[0][:20]}.")
    if len(unique) > most:
        raise Invalid(f"Pick up to {most} for {label}.")
    return unique


def languages(value: Any) -> list[str]:
    return pick_many(value, LANGUAGES, LANGUAGES_MAX, "languages")


def looking_for(value: Any) -> list[str]:
    return pick_many(value, LOOKING_FOR, LOOKING_MAX, "looking-for tags")


def play_time(value: Any) -> str:
    text = value or ""
    if text and text not in PLAY_TIMES:
        raise Invalid("Pick a usual play time from the list.")
    return text
