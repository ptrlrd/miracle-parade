from typing import Any

from sqlalchemy.orm import Session

from app.services import datatables, retrieval

TABLE = "neighbor-planner"
SECTION = "islet-companions"
TOOL = "/tools/neighbor-planner"
WHO = frozenset(
    "who whom bring take companion companions neighbor neighbors neighbour neighbours".split()
)
WANT = frozenset(
    "bring take companion companions good best great top expert experts should help helps "
    "pick choose recommend useful strongest".split()
)
NOT_THIS = frozenset(
    "gift gifts love loves like likes birthday sell sells sold buy buys price cost recipe "
    "unlock unlocks move invite".split()
)
SKILL_WORDS = {
    "Bug-Catching": "bug bugs insect insects bug catching bugcatching",
    "Fishing": "fish fishing angling",
    "Mining": "mine mining ore ores rock rocks",
    "Woodcutting": "wood woodcutting chopping chop logging lumber tree trees",
    "Beachcombing": "beach beachcombing shore shores shell shells",
    "Harvesting": "harvest harvesting forage foraging gather gathering",
}


def _english(cell: Any) -> str:
    if isinstance(cell, list) and cell and isinstance(cell[0], dict):
        cell = cell[0].get("name")
    if isinstance(cell, dict):
        return str(cell.get(retrieval.DEFAULT_LOCALE) or "")
    return str(cell or "")


def _names(cell: Any, locale: str) -> list[str]:
    found = []
    for item in cell if isinstance(cell, list) else []:
        if isinstance(item, dict):
            name = retrieval.localize(item.get("name"), locale)
            if name:
                found.append(name)
    return found


def _label(columns: list[dict[str, Any]], key: str, locale: str) -> str:
    column = next((each for each in columns if each.get("key") == key), {})
    return retrieval.localize(column.get("label"), locale) or key


def _skill_names(row: dict[str, Any]) -> set[str]:
    cell = row.get("skill")
    if isinstance(cell, list) and cell and isinstance(cell[0], dict):
        cell = cell[0].get("name")
    names = cell.values() if isinstance(cell, dict) else []
    return {retrieval.phrase(name) for name in names if isinstance(name, str) and name}


def _picked(spoken: str, rows: list[dict[str, Any]]) -> dict[str, Any] | None:
    words = set(spoken.split())
    for row in rows:
        english = _english(row.get("skill"))
        named = _skill_names(row) | set(SKILL_WORDS.get(english, "").split())
        if any(retrieval.phrase(name) in words or _within(spoken, name) for name in named):
            return row
    return None


def _within(spoken: str, name: str) -> bool:
    name = retrieval.phrase(name)
    return bool(name) and f" {name} " in f" {spoken} "


def answer(session: Session, question: str, locale: str) -> tuple[str, dict[str, str]] | None:
    spoken = retrieval.phrase(question[: retrieval.QUESTION_MAX])
    words = set(spoken.split())
    if not (words & WHO and words & WANT) or words & NOT_THIS:
        return None
    data = datatables.table(session, TABLE)
    section = next(
        (each for each in (data or {}).get("sections") or [] if each.get("id") == SECTION), None
    )
    if section is None:
        return None
    row = _picked(spoken, section.get("rows") or [])
    if row is None:
        return None
    columns = section.get("columns") or []
    skill = retrieval.localize((row.get("skill") or [{}])[0].get("name"), locale)
    experts = _names(row.get("experts"), locale)
    if not experts:
        return None
    lines = [f"{retrieval.hello(locale)} {skill}"]
    lines.append(f"{_label(columns, 'experts', locale)}: {', '.join(experts)}")
    good = _names(row.get("enthusiasts"), locale)
    if good:
        lines.append(f"{_label(columns, 'enthusiasts', locale)}: {', '.join(good)}")
    islets = _names(row.get("islets"), locale)
    if islets:
        lines.append(f"{_label(columns, 'islets', locale)}: {', '.join(islets)}")
    key = _english(row.get("skill")).lower().replace(" ", "-")
    title = retrieval.localize((data or {}).get("title"), locale) or "Neighbor Planner"
    return "\n".join(lines), {"title": title, "href": f"{TOOL}?skill={key}"}
