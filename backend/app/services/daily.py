from datetime import UTC, date, datetime, timedelta
from typing import Any

from app.services.editing import Invalid
from app.services.push import RESET_HOURS_UTC

MAX_DONE = 80
MAX_CUSTOM = 20
MAX_DAYS = 4
CUSTOM_PREFIX = "custom:"

Days = list[dict[str, Any]]


def now() -> datetime:
    return datetime.now(UTC)


def running_days() -> list[str]:
    at = now()
    return sorted({(at - timedelta(hours=hour)).date().isoformat() for hour in RESET_HOURS_UTC})


def _latest_day() -> str:
    return running_days()[-1]


def _is_over(day: str) -> bool:
    yesterday = date.fromisoformat(running_days()[0]) - timedelta(days=1)
    return day < yesterday.isoformat()


def keeps(day: str) -> bool:
    return day <= _latest_day() and not _is_over(day)


def _checked_day(day: str) -> str:
    try:
        checked = date.fromisoformat(day).isoformat()
    except ValueError as wrong:
        raise Invalid("A day looks like 2026-12-24.") from wrong
    if checked > _latest_day():
        raise Invalid("That day has not started on any server.")
    return checked


def _days(daily: dict[str, Any]) -> Days:
    kept = [daily, *(daily.get("otherDays") or [])]
    return [
        {"day": each["day"], "done": each.get("done") or []}
        for each in kept
        if each.get("day") and each["day"] <= _latest_day()
    ]


def _shaped(days: Days, custom: list[str]) -> dict[str, Any]:
    newest = sorted(each["day"] for each in days)[-MAX_DAYS:]
    kept = [each for each in days if each["day"] in newest]
    first, *others = kept or [{"day": "", "done": []}]
    return {**first, "custom": custom, **({"otherDays": others} if others else {})}


def _with_day(days: Days, day: str, done: list[str]) -> Days:
    if len(done) > MAX_DONE:
        raise Invalid("Too many finished tasks.")
    others = [each for each in days if each["day"] != day]
    written = {"day": day, "done": done}
    if others and day < others[0]["day"] and day < running_days()[0]:
        return [others[0], written, *others[1:]]
    return [written, *others]


def stored(planet: dict[str, Any] | None) -> dict[str, Any]:
    daily = (planet or {}).get("daily") or {}
    return _shaped(_days(daily), daily.get("custom") or [])


def _changed(current: list[str], add: list[str], remove: list[str]) -> list[str]:
    dropped = set(remove)
    kept = [item for item in current if item not in dropped]
    return list(dict.fromkeys([*kept, *add]))


def replaced(
    current: dict[str, Any], *, day: str, done: list[str], custom: list[str]
) -> dict[str, Any]:
    days = _days(current)
    if day and not _is_over(_checked_day(day)):
        days = _with_day(days, day, done)
    return _shaped(days, custom)


def changed(
    current: dict[str, Any],
    *,
    day: str | None,
    add: list[str],
    remove: list[str],
    add_custom: list[str],
    remove_custom: list[str],
) -> dict[str, Any]:
    custom = _changed(current["custom"], add_custom, remove_custom)
    if len(custom) > MAX_CUSTOM:
        raise Invalid(f"You can keep up to {MAX_CUSTOM} tasks of your own.")
    days = _days(current)
    if day is not None and not _is_over(_checked_day(day)):
        before = next((each["done"] for each in days if each["day"] == day), [])
        done = _changed(before, add, remove)
        if done != before:
            days = _with_day(days, day, done)
    gone = {f"{CUSTOM_PREFIX}{task}" for task in remove_custom if task not in custom}
    kept = [{**each, "done": [task for task in each["done"] if task not in gone]} for each in days]
    return _shaped(kept, custom)
