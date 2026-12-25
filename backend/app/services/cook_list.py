import re
import unicodedata
from typing import Any

from sqlalchemy.orm import Session

from app.models import User
from app.services.editing import Invalid

PLANET_KEY = "cookList"
MAX_PICKS = 1_000
MAX_CHANGES = 2_000
MAX_SERVINGS = 99
MAX_KEY = 40
MAX_NAME = 80
MAX_NAME_SENT = 400
RECIPE_KEY = re.compile(r"[0-9]+|[a-z0-9]+(?:-[a-z0-9]+)+")
HIDDEN_CATEGORIES = frozenset({"Cc", "Cf", "Cs", "Zl", "Zp"})


def is_recipe_key(key: str) -> bool:
    return len(key) <= MAX_KEY and RECIPE_KEY.fullmatch(key) is not None


def clean_name(name: str) -> str:
    shown = "".join(char for char in name if unicodedata.category(char) not in HIDDEN_CATEGORIES)
    return shown[:MAX_NAME]


def stored(planet: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    return dict((planet or {}).get(PLANET_KEY) or {})


def carried(planet: dict[str, Any]) -> dict[str, Any]:
    picks = stored(planet)
    return {PLANET_KEY: picks} if picks else {}


def change(
    session: Session, user: User, put: dict[str, dict[str, Any]], remove: list[str]
) -> dict[str, dict[str, Any]]:
    session.refresh(user, with_for_update=True)
    picks = stored(user.planet)
    for key in remove:
        picks.pop(key, None)
    picks.update(put)
    if len(picks) > MAX_PICKS:
        raise Invalid(f"A cooking list can hold up to {MAX_PICKS} recipes.")
    user.planet = {**(user.planet or {}), PLANET_KEY: picks}
    return picks
