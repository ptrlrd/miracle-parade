import json
import re
import threading
from dataclasses import dataclass
from pathlib import Path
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
DISHES_SECTION = "dishes"
FEASTS_SECTION = "miracle-feasts"
PRICE = "price"
LOW_PRICE = "priceLow"
HIGH_PRICE = "priceHigh"
CLOSE_SCRIPTS = frozenset({"chs", "cht", "jpn"})
BOND_TABLE = "bond-levels"
FITS_SHOWN = 6
RELATED_SHOWN = 8
GRADE = re.compile(r"\((Rare|Stellar)\)", re.IGNORECASE)
COUNT = re.compile(r"[×x]\s*(\d+)\s*$")
LOCAL_GRADE = re.compile(r"[(（][^()（）]*[)）]\s*$")
OPTION_SPLIT = re.compile(r"[/／]")
RARITY_OF = {"rare": 2, "stellar": 3}
WIDE_CLASSES = frozenset({"seafood"})
FISH_CLASSES = frozenset({"saltwater fish", "freshwater fish"})
SEAFOOD_CLASSES = frozenset({"shrimp", "lobster", "crab", "shellfish", "sea urchin"})
FISH = "fish"
SEAFOOD = "seafood"
PLUMP = "Plump "
STUNTED = "Stunted "
FITTING_KINDS = ("critter", *INGREDIENT_KINDS)
PHRASES: dict[str, dict[str, str]] = json.loads(
    (Path(__file__).parent.parent / "ask_labels.json").read_text(encoding="utf-8")
)["phrases"]

_held: dict[str, tuple[tuple[Any, ...], dict[str, Any]]] = {}
_building = threading.Lock()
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
        if not key or not name:
            return []
        found = [(key, _plain(name))]
        if _plain(name) in FISH_CLASSES:
            found.append((key, FISH))
        if _plain(name) in SEAFOOD_CLASSES:
            found.append((key, SEAFOOD))
        return found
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
    slot: dict[str, Any],
    every: list[dict[str, Any]],
    fitting: list[dict[str, Any]],
    singles: dict[str, dict[str, Any]],
    anything: list[dict[str, Any]] | None = None,
) -> list[tuple[dict[str, Any], list[dict[str, Any]]]]:
    wanted = RARITY_OF.get(slot["grade"] or "")
    found = []
    for option, name in zip(slot["options"], slot["names"], strict=True):
        key = _plain(option)
        pool = fitting
        if key == SEAFOOD and anything:
            known = {payload["id"] for payload in fitting}
            pool = [
                *fitting,
                *(
                    payload
                    for payload in anything
                    if payload["id"] not in known
                    and any(name == SEAFOOD for _key, name in _classes(payload))
                    and _plain((payload.get("creatureClass") or {}).get(DEFAULT_LOCALE, ""))
                    in SEAFOOD_CLASSES
                ),
            ]
        classed = [
            (payload, class_key)
            for payload in pool
            for class_key, class_name in _classes(payload)
            if class_name == key
        ]
        if not classed and anything:
            classed = [
                (payload, class_key)
                for payload in anything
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
        single = None if classed or slot["grade"] else singles.get(key)
        if single is not None:
            fits = [single]
        found.append(
            (
                {
                    "name": name,
                    "classKey": classed[0][1] if classed else None,
                    "expandable": bool(classed) or single is not None,
                    "partial": bool(classed) and key in WIDE_CLASSES,
                    "count": len(fits),
                },
                _cheapest_first(fits),
            )
        )
    return found


def _shown(option: dict[str, Any], fits: list[dict[str, Any]]) -> dict[str, Any]:
    return {**option, "fits": [entry(payload) for payload in fits[:FITS_SHOWN]]}


def _english(payload: dict[str, Any]) -> str:
    return (payload.get("name") or {}).get(DEFAULT_LOCALE, "")


def _normal(payload: dict[str, Any]) -> bool:
    return payload.get("kind") == "critter" or (
        payload.get("cookingGrade") is None and not _english(payload).startswith(STUNTED)
    )


def _plump(payload: dict[str, Any]) -> bool:
    return _normal(payload) or (
        payload.get("cookingGrade") == RARITY_OF["rare"] and _english(payload).startswith(PLUMP)
    )


def _bounds(
    slot: dict[str, Any], fits: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    priced = [fit for fit in fits if _price(fit) is not None]
    if slot["grade"]:
        return priced, priced
    return [fit for fit in priced if _normal(fit)], [fit for fit in priced if _plump(fit)]


def _pick(slot: dict[str, Any], fit: dict[str, Any]) -> dict[str, Any]:
    return {"entry": entry(fit), "qty": slot["qty"]}


def price_range(
    slotted: list[tuple[dict[str, Any], list[tuple[dict[str, Any], list[dict[str, Any]]]]]],
) -> dict[str, Any]:
    low = high = 0
    cheapest: list[dict[str, Any]] = []
    dearest: list[dict[str, Any]] = []
    every_slot = bool(slotted)
    some_slot = cheaper = dearer = False
    complete = bool(slotted)
    for slot, options in slotted:
        lows: list[dict[str, Any]] = []
        highs: list[dict[str, Any]] = []
        for _option, fits in options:
            cheap, dear = _bounds(slot, fits)
            lows += cheap
            highs += dear
        if not lows or not highs:
            every_slot = complete = False
            continue
        some_slot = True
        if any(
            option["partial"]
            or not option["expandable"]
            or any(_price(fit) is None for fit in fits)
            for option, fits in options
        ):
            complete = False
        lowest = min(lows, key=lambda fit: (_price(fit), fit.get("catalogNo") or 0))
        highest = min(highs, key=lambda fit: (-_price(fit), fit.get("catalogNo") or 0))
        priced = [
            _price(fit) for _option, fits in options for fit in fits if _price(fit) is not None
        ]
        cheaper = cheaper or min(priced) < _price(lowest)
        dearer = dearer or max(priced) > _price(highest)
        low += _price(lowest) * slot["qty"]
        high += _price(highest) * slot["qty"]
        cheapest.append(_pick(slot, lowest))
        dearest.append(_pick(slot, highest))
    return {
        "min": low if some_slot else None,
        "max": high if every_slot else None,
        "complete": complete,
        "cheapest": cheapest if every_slot else [],
        "dearest": dearest if every_slot else [],
        "leavesOut": {"cheaper": cheaper, "dearer": dearer},
    }


def _singles(session: Session, names: set[str]) -> dict[str, dict[str, Any]]:
    if not names:
        return {}
    lowered = func.lower(Entity.name[DEFAULT_LOCALE].astext)
    grouped: dict[str, list[dict[str, Any]]] = {}
    for payload in _public(session, lowered.in_(sorted(names)), INGREDIENT_KINDS):
        name = _plain((payload.get("name") or {}).get(DEFAULT_LOCALE, ""))
        grouped.setdefault(name, []).append(payload)
    return {name: found[0] for name, found in grouped.items() if len(found) == 1}


def _fitting(session: Session) -> dict[str, list[dict[str, Any]]]:
    found: dict[str, list[dict[str, Any]]] = {}
    for payload in _public(session, Entity.game.has_key("cooksInto"), FITTING_KINDS):
        for dish in payload.get("cooksInto") or []:
            if isinstance(dish, dict) and isinstance(dish.get("id"), str):
                found.setdefault(dish["id"], []).append(payload)
    return found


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


@dataclass(frozen=True)
class Catalog:
    dishes: list[tuple[str, int, set[str], dict[str, Any]]]
    fitting: dict[str, list[dict[str, Any]]]
    singles: dict[str, dict[str, Any]]
    ranges: dict[str, dict[str, Any]]
    anything: list[dict[str, Any]]
    naming: dict[str, list[tuple[int | None, str]]]


_listed: tuple[tuple[Any, ...], Catalog] | None = None


def _slotted(
    catalog_fitting: dict[str, list[dict[str, Any]]],
    singles: dict[str, dict[str, Any]],
    payload: dict[str, Any],
    anything: list[dict[str, Any]] | None = None,
) -> list[tuple[dict[str, Any], list[tuple[dict[str, Any], list[dict[str, Any]]]]]]:
    own = slots(payload)
    fitting = catalog_fitting.get(payload["id"], [])
    return [(slot, slot_fits(slot, own, fitting, singles, anything)) for slot in own]


def _naming(every: list[dict[str, Any]]) -> dict[str, list[tuple[int | None, str]]]:
    found: dict[str, list[tuple[int | None, str]]] = {}
    for dish in every:
        for slot in slots(dish):
            for option in slot["options"]:
                wanted = RARITY_OF.get(slot["grade"] or "")
                found.setdefault(_plain(option), []).append((wanted, dish["id"]))
    return found


def _gather(session: Session) -> Catalog:
    every = [
        dish for dish in _public(session, Entity.kind == "recipe", ("recipe",)) if is_dish(dish)
    ]
    fitting = _fitting(session)
    anything = _public(session, Entity.kind.in_(FITTING_KINDS), FITTING_KINDS)
    singles = _singles(
        session,
        {
            _plain(option)
            for dish in every
            for slot in slots(dish)
            if not slot["grade"]
            for option in slot["options"]
        },
    )
    return Catalog(
        dishes=[
            (
                dish["id"],
                dish.get("catalogNo") or 0,
                {_plain(option) for slot in slots(dish) for option in slot["options"]},
                entry(dish),
            )
            for dish in every
        ],
        fitting=fitting,
        singles=singles,
        ranges={
            dish["id"]: price_range(_slotted(fitting, singles, dish, anything)) for dish in every
        },
        anything=anything,
        naming=_naming(every),
    )


def catalog(session: Session) -> Catalog:
    global _listed
    version = _version(session)
    current = _listed
    if current is not None and current[0] == version:
        return current[1]
    with _listing:
        current = _listed
        if current is None or current[0] != version:
            current = _listed = (version, _gather(session))
    return current[1]


def _related(session: Session, payload: dict[str, Any], own: list[dict[str, Any]]) -> list[Any]:
    wanted = {_plain(option) for slot in own for option in slot["options"]}
    scored = []
    for key, order, options, shown in catalog(session).dishes:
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


def seafood_dishes(session: Session) -> list[dict[str, Any]]:
    return [
        {"kind": "recipe", "id": dish_id}
        for dish_id, _order, options, _shown in catalog(session).dishes
        if SEAFOOD in options
    ]


def _dishes_naming(session: Session, payload: dict[str, Any]) -> list[dict[str, Any]]:
    grade = payload.get("cookingGrade")
    return [
        {"kind": "recipe", "id": dish_id}
        for wanted, dish_id in catalog(session).naming.get(_plain(_english(payload)), [])
        if wanted is None or wanted == grade
    ]


def _derived_cooks(session: Session, payload: dict[str, Any]) -> list[dict[str, Any]]:
    if payload.get("kind") in INGREDIENT_KINDS:
        return _dishes_naming(session, payload)
    name = _plain((payload.get("creatureClass") or {}).get(DEFAULT_LOCALE, ""))
    return seafood_dishes(session) if name in SEAFOOD_CLASSES else []


def with_derived_cooks(session: Session, payload: dict[str, Any]) -> dict[str, Any]:
    own = payload.get("cooksInto") or []
    known = {each.get("id") for each in own if isinstance(each, dict)}
    derived = {ref["id"]: ref for ref in _derived_cooks(session, payload)}
    more = [ref for key, ref in derived.items() if key not in known]
    return {**payload, "cooksInto": [*own, *more]} if more else payload


def proficiency_bonus(session: Session) -> float:
    bonuses = [
        each["price"]
        for each in _rows(session, COOKING_TABLE, "proficiency")
        if isinstance(each.get("price"), int | float)
    ]
    return max(bonuses, default=0)


def _build(session: Session, payload: dict[str, Any]) -> dict[str, Any]:
    ref = {"kind": "recipe", "id": payload["id"]}
    held = catalog(session)
    slotted = _slotted(held.fitting, held.singles, payload, held.anything)
    row = next(
        (
            each
            for each in _rows(session, COOKING_TABLE, "dishes")
            if payload["id"] in _refs(each.get("dish"))
        ),
        {},
    )
    bonus = proficiency_bonus(session)
    out: dict[str, Any] = {
        "slots": [
            {
                "label": slot["label"],
                "grade": slot["grade"],
                "qty": slot["qty"],
                "options": [_shown(option, fits) for option, fits in options],
            }
            for slot, options in slotted
        ],
        "related": _related(session, payload, [slot for slot, _options in slotted]),
        "lovedBy": [
            entry(neighbor)
            for neighbor in _public(
                session, Entity.game["lovedGifts"].contains([ref]), ("neighbor",)
            )
        ],
        "sellPrice": None,
        "sellPriceRange": price_range(slotted),
        "topSellPrice": None,
    }
    if isinstance(row.get("cookware"), dict):
        out["cookware"] = row["cookware"]
    source = _source(session, payload, row.get("chef"))
    if source:
        out["source"] = source
    if bonus > 0:
        out["sellPriceBonus"] = bonus
    return out


def _with_note(intro: Any) -> Any:
    if not isinstance(intro, dict):
        return intro
    note = PHRASES["dishPrice.note"]
    return {
        locale: (
            text
            if not isinstance(text, str)
            else f"{text}{'' if locale in CLOSE_SCRIPTS else ' '}"
            f"{note.get(locale) or note[DEFAULT_LOCALE]}"
        )
        for locale, text in intro.items()
    }


def _price_columns(columns: list[Any]) -> list[Any]:
    out = []
    for column in columns:
        if isinstance(column, dict) and column.get("key") == PRICE:
            out += [
                {"key": LOW_PRICE, "label": PHRASES["dishPrice.low"], "type": "number"},
                {"key": HIGH_PRICE, "label": PHRASES["dishPrice.high"], "type": "number"},
            ]
        else:
            out.append(column)
    return out


def priced_table(session: Session, data: dict[str, Any]) -> dict[str, Any]:
    sections = [each for each in data.get("sections") or [] if isinstance(each, dict)]
    if not any(each.get("id") == DISHES_SECTION for each in sections):
        return data
    fixed = {
        ref: row[PRICE]
        for each in sections
        if each.get("id") == FEASTS_SECTION
        for row in each.get("rows") or []
        if isinstance(row, dict) and isinstance(row.get(PRICE), int)
        for ref in _refs(row.get("feast"))
    }
    ranges = catalog(session).ranges

    def priced(row: Any) -> Any:
        if not isinstance(row, dict):
            return row
        refs = _refs(row.get("dish"))
        held = next((fixed[ref] for ref in refs if ref in fixed), None)
        found = next((ranges[ref] for ref in refs if ref in ranges), {})
        low, high = (held, held) if held is not None else (found.get("min"), found.get("max"))
        out = {key: value for key, value in row.items() if key != PRICE}
        if low is not None:
            out[LOW_PRICE] = low
        if high is not None:
            out[HIGH_PRICE] = high
        return out

    return {
        **data,
        "intro": _with_note(data.get("intro")),
        "sections": [
            {
                **each,
                "columns": _price_columns(each.get("columns") or []),
                "rows": [priced(row) for row in each.get("rows") or []],
            }
            if each.get("id") == DISHES_SECTION
            else each
            for each in sections
        ],
    }
