import re
import threading
import uuid
from dataclasses import dataclass, field, replace
from typing import Any
from urllib.parse import urlencode

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Entity
from app.serialize import public_condition
from app.services import datatables

DEFAULT_LOCALE = "eng"
GROWTH_TABLE = "growth-stages"
DROPS_TABLE = "drops"
ISLETS_TABLE = "islets"
ENCOUNTERS = "encounters"
UNNAMED_ISLETS = "planetoid.starsea"
PLACE_KINDS = ("forage", "crop", "islet", "planetoid")
NAMED_TREES = 3
MAP_PATH = "/starsea"
PERCENT = re.compile(r"(\d+(?:\.\d+)?)\s*%")


@dataclass(frozen=True)
class Entry:
    key: str
    kind: str
    slug: str
    name: dict[str, str]
    locations: tuple[str, ...] = ()
    row_id: uuid.UUID | None = None

    @property
    def ref(self) -> dict[str, str]:
        return {"kind": self.kind, "id": self.key, "slug": self.slug}


@dataclass(frozen=True)
class Place:
    islet: Entry | None
    name: dict[str, str]
    zone: str
    zone_title: dict[str, str]
    unlock: dict[str, str] | None
    order: int


@dataclass(frozen=True)
class Drop:
    source: str | None
    item: str | None
    source_name: dict[str, str]
    item_name: dict[str, str]
    chance: float | None
    times: int | None = None


@dataclass
class Index:
    entries: dict[str, Entry] = field(default_factory=dict)
    dropped_by: dict[str, list[Drop]] = field(default_factory=dict)
    drops: dict[str, list[Drop]] = field(default_factory=dict)
    places: dict[str, list[Place]] = field(default_factory=dict)
    main_wood: dict[str, str] = field(default_factory=dict)
    snapshot: datatables.Snapshot | None = None


_index: Index | None = None
_building = threading.Lock()


def _text(cell: Any) -> dict[str, str]:
    return cell if isinstance(cell, dict) else {}


def _items(cell: Any) -> list[dict[str, Any]]:
    return [item for item in cell if isinstance(item, dict)] if isinstance(cell, list) else []


def _refs(cell: Any) -> list[str]:
    return [item["ref"] for item in _items(cell) if item.get("ref")]


def _chance(cell: Any) -> float | None:
    if isinstance(cell, dict):
        found = PERCENT.search(str(cell.get(DEFAULT_LOCALE) or ""))
        value = float(found.group(1)) if found else 0.0
    else:
        value = float(cell) if isinstance(cell, int | float) else 0.0
    return value if value > 0 else None


def _sections(tables: dict[str, dict[str, Any]], key: str) -> dict[str, dict[str, Any]]:
    return {section.get("id"): section for section in (tables.get(key) or {}).get("sections", [])}


def _rows(section: dict[str, Any] | None) -> list[dict[str, Any]]:
    return (section or {}).get("rows", [])


def _add(index: Index, drop: Drop) -> None:
    if drop.item is None:
        return
    held = index.dropped_by.setdefault(drop.item, [])
    if drop.source is not None and any(each.source == drop.source for each in held):
        return
    held.append(drop)
    if drop.source is not None:
        index.drops.setdefault(drop.source, []).append(drop)


def _add_trees(index: Index, tables: dict[str, dict[str, Any]]) -> None:
    sections = _sections(tables, GROWTH_TABLE)
    trees = _rows(sections.get("trees"))
    pairs = [
        (plant, item, _chance(row.get("chance")))
        for row in _rows(sections.get("chopping"))
        for plant in _refs(row.get("plant"))
        for item in _refs(row.get("drop"))
    ]
    for row in trees:
        for plant in _refs(row.get("plant")):
            for wood in _refs(row.get("wood")):
                index.main_wood.setdefault(plant, wood)
                pairs.append((plant, wood, None))
    for plant, item, chance in pairs:
        source, target = index.entries.get(plant), index.entries.get(item)
        if source and target:
            _add(index, Drop(plant, item, source.name, target.name, chance))
    for plant, found in index.drops.items():
        found.sort(key=lambda drop: drop.item != index.main_wood.get(plant))


def _add_deposits(index: Index, tables: dict[str, dict[str, Any]]) -> None:
    for row in _rows(_sections(tables, DROPS_TABLE).get("stone-deposits")):
        times = row.get("times")
        for item in _refs(row.get("item")):
            target = index.entries.get(item)
            if target:
                drop = Drop(
                    None,
                    item,
                    _text(row.get("deposit")),
                    target.name,
                    _chance(row.get("chance")),
                    times if isinstance(times, int) else None,
                )
                _add(index, drop)


def _plain_name(name: dict[str, str]) -> str:
    return str(name.get(DEFAULT_LOCALE) or "").strip().lower()


def _add_places(index: Index, tables: dict[str, dict[str, Any]]) -> None:
    islets = {_plain_name(e.name): e for e in index.entries.values() if e.kind == "islet"}
    order = 0
    for zone, section in _sections(tables, ISLETS_TABLE).items():
        if zone == ENCOUNTERS:
            continue
        for row in _rows(section):
            order += 1
            name = _text(row.get("islet"))
            islet = islets.get(_plain_name(name))
            place = Place(
                islet,
                islet.name if islet else name,
                str(zone),
                _text(section.get("title")),
                _text(row.get("unlock")) or None,
                order,
            )
            for key in dict.fromkeys(_refs(row.get("specialties"))):
                index.places.setdefault(key, []).append(place)


def build(tables: dict[str, dict[str, Any]], entries: list[Entry]) -> Index:
    index = Index({entry.key: entry for entry in entries})
    _add_trees(index, tables)
    _add_deposits(index, tables)
    _add_places(index, tables)
    return index


def _locations(value: Any) -> tuple[str, ...]:
    return tuple(item["id"] for item in _items(value) if isinstance(item.get("id"), str))


def _entries(session: Session, tables: dict[str, dict[str, Any]]) -> list[Entry]:
    chopping = _sections(tables, GROWTH_TABLE).get("chopping")
    named = {key for row in _rows(chopping) for key in _refs(row.get("drop"))}
    rows = session.execute(
        select(
            Entity.id,
            Entity.key,
            Entity.kind,
            Entity.slug,
            Entity.name,
            Entity.game["locations"],
        )
        .where(or_(Entity.kind.in_(PLACE_KINDS), Entity.key.in_(named)), public_condition())
        .order_by(Entity.kind, Entity.catalog_no)
    )
    return [
        Entry(key, kind, slug, name or {}, _locations(locations), row_id)
        for row_id, key, kind, slug, name, locations in rows
    ]


def index(session: Session) -> Index:
    global _index
    snapshot = datatables.snapshot(session)
    current = _index
    if current is not None and current.snapshot is snapshot:
        return current
    with _building:
        current = _index
        if current is None or current.snapshot is not snapshot:
            tables = {table.key: table.data for table in snapshot.tables}
            current = _index = replace(build(tables, _entries(session, tables)), snapshot=snapshot)
    return current


def _map_path(place: Place, item: str) -> str:
    asked = {"zone": place.zone}
    if place.islet:
        asked["islet"] = place.islet.slug
    return f"{MAP_PATH}?{urlencode({**asked, 'item': item})}"


def _place_payload(place: Place, item: str) -> dict[str, Any]:
    return {
        "ref": place.islet.ref if place.islet else None,
        "name": place.name,
        "zone": {"id": place.zone, "title": place.zone_title},
        "unlock": place.unlock,
        "mapPath": _map_path(place, item),
    }


def tree_keys(found: Index, key: str) -> list[str]:
    return [drop.source for drop in found.dropped_by.get(key, []) if drop.source]


def places_of(found: Index, key: str) -> list[Place]:
    keys = {key, *tree_keys(found, key)}
    found_on = {place.order: place for each in keys for place in found.places.get(each, [])}
    return [found_on[order] for order in sorted(found_on)]


def planets_of(found: Index, key: str) -> list[Entry]:
    keys = dict.fromkeys(
        location
        for each in (key, *tree_keys(found, key))
        if each in found.entries
        for location in found.entries[each].locations
        if location != UNNAMED_ISLETS
    )
    return [found.entries[each] for each in keys if each in found.entries]


def on_unnamed_islets(found: Index, key: str) -> bool:
    return any(
        UNNAMED_ISLETS in found.entries[each].locations and not found.places.get(each)
        for each in (key, *tree_keys(found, key))
        if each in found.entries
    )


def status_of(found: Index, key: str) -> str:
    if places_of(found, key):
        return "islets"
    if planets_of(found, key):
        return "planet"
    return "islets-unnamed" if on_unnamed_islets(found, key) else "unknown"


def _whereabouts(found: Index, key: str, item: str) -> dict[str, Any]:
    return {
        "places": [_place_payload(place, item) for place in places_of(found, key)],
        "planets": [{"ref": planet.ref, "name": planet.name} for planet in planets_of(found, key)],
        "status": status_of(found, key),
    }


def _source_payload(found: Index, drop: Drop) -> dict[str, Any]:
    source = found.entries.get(drop.source) if drop.source else None
    out = {
        "ref": source.ref if source else None,
        "name": drop.source_name,
        "chance": drop.chance,
        "method": "chop" if source else "mine",
        "times": drop.times,
    }
    if source is None:
        return {**out, "places": [], "planets": [], "status": "unknown"}
    return {**out, **_whereabouts(found, source.key, source.slug)}


def _drop_payload(found: Index, drop: Drop) -> dict[str, Any]:
    item = found.entries.get(drop.item) if drop.item else None
    return {"ref": item.ref if item else None, "name": drop.item_name, "chance": drop.chance}


def payload(found: Index, key: str) -> dict[str, Any]:
    trees = tree_keys(found, key)
    asked = found.entries.get(trees[0] if len(trees) == 1 else key)
    whereabouts = _whereabouts(found, key, asked.slug if asked else "")
    places = whereabouts["places"]
    return {
        "droppedBy": [_source_payload(found, drop) for drop in found.dropped_by.get(key, [])],
        "drops": [_drop_payload(found, drop) for drop in found.drops.get(key, [])],
        **whereabouts,
        "mapPath": places[0]["mapPath"] if places else None,
    }


def details(session: Session, kind: str, key_or_slug: str) -> dict[str, Any] | None:
    key = session.scalar(
        select(Entity.key).where(
            or_(Entity.key == key_or_slug, Entity.slug == key_or_slug),
            Entity.kind == kind,
            public_condition(),
        )
    )
    return payload(index(session), key) if key else None


def named_trees(found: Index, key: str) -> list[Entry]:
    trees = [found.entries[each] for each in tree_keys(found, key)]
    return trees if len(trees) <= NAMED_TREES else []


def search_line(found: Index, key: str) -> dict[str, Any]:
    entry = found.entries.get(key)
    if entry is None or entry.kind != "forage":
        return {}
    wood = found.entries.get(found.main_wood.get(key, ""))
    if wood:
        return {"drops": [wood.name]}
    trees = tree_keys(found, key)
    if not trees:
        return {}
    named = named_trees(found, key)
    return {"from": [tree.name for tree in named]} if named else {"fromKinds": len(trees)}
