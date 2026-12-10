import re
import threading
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.kinds import INGREDIENT_KINDS
from app.models import Dataset, Entity
from app.serialize import public_condition, public_payloads

DEFAULT_LOCALE = "eng"
INGREDIENTS = "Ingredients"
SECRET = "Recipe"
OBTAINED = "Obtained from"
COOKING_TABLE = "cooking"
BOND_TABLE = "bond-levels"
FITS_SHOWN = 6
RELATED_SHOWN = 8
GRADE = re.compile(r"\((Rare|Stellar)\)", re.IGNORECASE)
COUNT = re.compile(r"[×x]\s*(\d+)\s*$")
LOCAL_GRADE = re.compile(r"[(（][^()（）]*[)）]\s*$")
OPTION_SPLIT = re.compile(r"[/／]")
RARITY_OF = {"rare": 2, "stellar": 3}
WIDE_CLASSES = frozenset({"fish", "seafood"})
FITTING_KINDS = ("critter", *INGREDIENT_KINDS)

_held: dict[str, tuple[tuple[Any, ...], dict[str, Any]]] = {}
_building = threading.Lock()
_listed: tuple[tuple[Any, ...], list[tuple[str, int, set[str], dict[str, Any]]]] | None = None
_listing = threading.Lock()


def _plain(text: str) -> str:
    return text.strip().lower()


def _extra(payload: dict[str, Any], label: str) -> dict[str, str] | None:
    for row in payload.get("extra") or []:
        if isinstance(row, dict) and (row.get("label") or {}).get(DEFAULT_LOCALE) == label:
            value = row.get("value")
            return value if isinstance(value, dict) else None
    return None


def is_dish(payload: dict[str, Any]) -> bool:
    return (
        payload.get("kind") == "recipe"
        and not payload.get("materials")
        and bool((_extra(payload, INGREDIENTS) or {}).get(DEFAULT_LOCALE))
    )


def _parts(text: str) -> list[str]:
    return [part.strip() for part in text.split("+") if part.strip()]


def slots(payload: dict[str, Any]) -> list[dict[str, Any]]:
    listed = _extra(payload, INGREDIENTS) or {}
    english = _parts(listed.get(DEFAULT_LOCALE, ""))
    found = []
    for at, part in enumerate(english):
        grade = GRADE.search(part)
        count = COUNT.search(part)
        options = [
            name.strip() for name in COUNT.sub("", GRADE.sub("", part)).split("/") if name.strip()
        ]
        label = {DEFAULT_LOCALE: part}
        names = [{DEFAULT_LOCALE: option} for option in options]
        for locale in get_settings().locale_list:
            local = _parts(listed.get(locale, ""))
            if locale == DEFAULT_LOCALE or len(local) != len(english):
                continue
            label[locale] = local[at]
            shown = [
                name.strip()
                for name in OPTION_SPLIT.split(COUNT.sub("", LOCAL_GRADE.sub("", local[at])))
                if name.strip()
            ]
            if len(shown) == len(options):
                for name, text in zip(names, shown, strict=True):
                    name[locale] = text
        found.append(
            {
                "label": label,
                "grade": grade.group(1).lower() if grade else None,
                "qty": int(count.group(1)) if count else 1,
                "options": options,
                "names": names,
            }
        )
    return found


def _classes(payload: dict[str, Any]) -> list[tuple[str, str]]:
    if payload.get("kind") == "critter":
        name = (payload.get("creatureClass") or {}).get(DEFAULT_LOCALE)
        key = payload.get("classKey")
        return [(key, _plain(name))] if key and name else []
    return [
        (each["key"], _plain((each.get("name") or {}).get(DEFAULT_LOCALE, "")))
        for each in payload.get("countsAs") or []
        if isinstance(each, dict) and each.get("key")
    ]


def _value(field: Any) -> Any:
    return field.get("value") if isinstance(field, dict) else None


def _price(payload: dict[str, Any]) -> int | None:
    price = _value(payload.get("sellPrice"))
    return price if isinstance(price, int) else None


def entry(payload: dict[str, Any]) -> dict[str, Any]:
    out = {
        "kind": payload["kind"],
        "id": payload["id"],
        "slug": payload["slug"],
        "name": payload["name"],
    }
    if payload.get("icon"):
        out["icon"] = payload["icon"]
    if payload.get("category"):
        out["category"] = payload["category"]
    price = _price(payload)
    if price is not None:
        out["sellPrice"] = price
    return out


def _cheapest_first(payloads: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        payloads,
        key=lambda each: (
            _price(each) is None,
            _price(each) or 0,
            each.get("catalogNo") or 0,
        ),
    )


def slot_fits(
    slot: dict[str, Any], every: list[dict[str, Any]], fitting: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    wanted = RARITY_OF.get(slot["grade"] or "")
    found = []
    for option, name in zip(slot["options"], slot["names"], strict=True):
        key = _plain(option)
        classed = [
            (payload, class_key)
            for payload in fitting
            for class_key, class_name in _classes(payload)
            if class_name == key
        ]
        twice = sum(any(_plain(o) == key for o in other["options"]) for other in every) > 1
        fits = [
            payload
            for payload, _class_key in classed
            if wanted is None
            or (
                (not twice or _value(payload.get("rarity")) == wanted)
                if payload["kind"] == "critter"
                else payload.get("cookingGrade") == wanted
            )
        ]
        found.append(
            {
                "name": name,
                "classKey": classed[0][1] if classed else None,
                "expandable": bool(classed),
                "partial": bool(classed) and key in WIDE_CLASSES,
                "count": len(fits),
                "fits": [entry(payload) for payload in _cheapest_first(fits)[:FITS_SHOWN]],
            }
        )
    return found


def _named(
    session: Session, slot: dict[str, Any], options: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    if slot["grade"]:
        return options
    for option, english in zip(options, slot["options"], strict=True):
        if option["expandable"]:
            continue
        same = func.lower(Entity.name[DEFAULT_LOCALE].astext) == _plain(english)
        found = _public(session, same, INGREDIENT_KINDS)
        if len(found) == 1:
            option.update(expandable=True, count=1, fits=[entry(found[0])])
    return options


def _rows(session: Session, table: str, section: str) -> list[dict[str, Any]]:
    held = session.get(Dataset, table)
    data = held.data if held is not None and isinstance(held.data, dict) else {}
    for each in data.get("sections") or []:
        if isinstance(each, dict) and each.get("id") == section:
            return [row for row in each.get("rows") or [] if isinstance(row, dict)]
    return []


def _refs(cell: Any) -> list[str]:
    return [
        item["ref"]
        for item in (cell if isinstance(cell, list) else [])
        if isinstance(item, dict) and isinstance(item.get("ref"), str)
    ]


def _public(session: Session, condition: Any, kinds: tuple[str, ...]) -> list[dict[str, Any]]:
    rows = session.scalars(
        select(Entity)
        .where(Entity.kind.in_(kinds), condition, public_condition())
        .order_by(Entity.catalog_no)
    )
    return public_payloads(session, list(rows))


def _source(session: Session, payload: dict[str, Any], chef: Any) -> dict[str, Any] | None:
    for row in _rows(session, BOND_TABLE, "bff-gifts"):
        if payload["id"] in _refs(row.get("recipe")):
            givers = _refs(row.get("neighbor"))
            found = _public(session, Entity.key.in_(givers), ("neighbor",)) if givers else []
            if found:
                return {"type": "neighbor", "neighbor": entry(found[0])}
    obtained = _extra(payload, OBTAINED)
    if obtained:
        return {"type": "obtained", "text": obtained}
    if _extra(payload, SECRET):
        return {"type": "secret"}
    if isinstance(chef, int):
        return {"type": "chef", "chefLevel": chef}
    return None


def _every_dish(session: Session) -> list[tuple[str, int, set[str], dict[str, Any]]]:
    global _listed
    version = _version(session)
    current = _listed
    if current is not None and current[0] == version:
        return current[1]
    with _listing:
        current = _listed
        if current is None or current[0] != version:
            found = [
                (
                    dish["id"],
                    dish.get("catalogNo") or 0,
                    {_plain(option) for slot in slots(dish) for option in slot["options"]},
                    entry(dish),
                )
                for dish in _public(session, Entity.kind == "recipe", ("recipe",))
                if is_dish(dish)
            ]
            current = _listed = (version, found)
    return current[1]


def _related(session: Session, payload: dict[str, Any], own: list[dict[str, Any]]) -> list[Any]:
    wanted = {_plain(option) for slot in own for option in slot["options"]}
    scored = []
    for key, order, options, shown in _every_dish(session):
        shared = options & wanted
        if shared and key != payload["id"]:
            scored.append((-len(shared), order, shown))
    scored.sort(key=lambda each: each[:2])
    return [shown for _shared, _order, shown in scored[:RELATED_SHOWN]]


def _version(session: Session) -> tuple[Any, ...]:
    entities = session.execute(select(func.count(Entity.id), func.max(Entity.updated_at))).one()
    tables = session.execute(select(func.count(Dataset.key), func.max(Dataset.updated_at))).one()
    return (*entities, *tables)


def details(session: Session, payload: dict[str, Any]) -> dict[str, Any] | None:
    if not is_dish(payload):
        return None
    version = _version(session)
    held = _held.get(payload["id"])
    if held is not None and held[0] == version:
        return held[1]
    if not _building.acquire(blocking=held is None):
        return held[1]
    try:
        held = _held.get(payload["id"])
        if held is None or held[0] != version:
            held = _held[payload["id"]] = (version, _build(session, payload))
    finally:
        _building.release()
    return held[1]


def _build(session: Session, payload: dict[str, Any]) -> dict[str, Any]:
    ref = {"kind": "recipe", "id": payload["id"]}
    own = slots(payload)
    fitting = _public(session, Entity.game["cooksInto"].contains([ref]), FITTING_KINDS)
    row = next(
        (
            each
            for each in _rows(session, COOKING_TABLE, "dishes")
            if payload["id"] in _refs(each.get("dish"))
        ),
        {},
    )
    price = row.get("price") if isinstance(row.get("price"), int) else None
    bonuses = [
        each["price"]
        for each in _rows(session, COOKING_TABLE, "proficiency")
        if isinstance(each.get("price"), int | float)
    ]
    bonus = max(bonuses, default=0)
    out: dict[str, Any] = {
        "slots": [
            {
                "label": slot["label"],
                "grade": slot["grade"],
                "qty": slot["qty"],
                "options": _named(session, slot, slot_fits(slot, own, fitting)),
            }
            for slot in own
        ],
        "related": _related(session, payload, own),
        "lovedBy": [
            entry(neighbor)
            for neighbor in _public(
                session, Entity.game["lovedGifts"].contains([ref]), ("neighbor",)
            )
        ],
    }
    if isinstance(row.get("cookware"), dict):
        out["cookware"] = row["cookware"]
    source = _source(session, payload, row.get("chef"))
    if source:
        out["source"] = source
    if price is not None:
        out["sellPrice"] = price
        if bonus > 0:
            out["sellPriceBonus"] = bonus
            top = price * (100 + bonus)
            if top % 100 == 0:
                out["topSellPrice"] = int(top // 100)
    return out
