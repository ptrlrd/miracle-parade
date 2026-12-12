import threading
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Dataset, Entity
from app.services import dishes

DEFAULT_LOCALE = "eng"
MAX_HITS = 8


def is_table(data: Any) -> bool:
    return isinstance(data, dict) and isinstance(data.get("sections"), list)


@dataclass(frozen=True)
class Table:
    key: str
    data: dict[str, Any]
    updated_at: datetime


@dataclass(frozen=True)
class Snapshot:
    version: tuple[Any, ...]
    tables: list[Table]
    mentions: dict[str, dict[tuple[int, int], list[dict[str, Any]]]]


_snapshot: Snapshot | None = None
_loading = threading.Lock()


def _refs(cell: Any) -> list[str]:
    if not isinstance(cell, list):
        return []
    return [item["ref"] for item in cell if isinstance(item, dict) and item.get("ref")]


def _version(session: Session) -> tuple[Any, ...]:
    tables = session.execute(select(func.count(Dataset.key), func.max(Dataset.updated_at))).one()
    entities = session.execute(select(func.count(Entity.id), func.max(Entity.updated_at))).one()
    return (*tables, *entities)


def _served(session: Session, key: str, data: dict[str, Any]) -> dict[str, Any]:
    return dishes.priced_table(session, data) if key == dishes.COOKING_TABLE else data


def _build(session: Session, version: tuple[Any, ...]) -> Snapshot:
    rows = session.scalars(select(Dataset).order_by(Dataset.key)).all()
    found = [
        Table(row.key, _served(session, row.key, row.data), row.updated_at)
        for row in rows
        if is_table(row.data)
    ]
    mentions: dict[str, dict[tuple[int, int], list[dict[str, Any]]]] = {}
    for table_at, table in enumerate(found):
        for section_at, section in enumerate(table.data["sections"]):
            for row in section.get("rows", []):
                named = {ref for cell in row.values() for ref in _refs(cell)}
                for ref in named:
                    mentions.setdefault(ref, {}).setdefault((table_at, section_at), []).append(row)
    return Snapshot(version, found, mentions)


def snapshot(session: Session) -> Snapshot:
    global _snapshot
    version = _version(session)
    current = _snapshot
    if current is not None and current.version == version:
        return current
    with _loading:
        current = _snapshot
        if current is None or current.version != version:
            current = _snapshot = _build(session, version)
    return current


def tables(session: Session) -> list[Table]:
    return snapshot(session).tables


def table(session: Session, key: str) -> dict[str, Any] | None:
    return next((each.data for each in tables(session) if each.key == key), None)


def mentions(session: Session, entity_id: str) -> list[dict[str, Any]]:
    current = snapshot(session)
    out = []
    for (table_at, section_at), rows in sorted(current.mentions.get(entity_id, {}).items()):
        table = current.tables[table_at]
        section = table.data["sections"][section_at]
        out.append(
            {
                "key": table.key,
                "title": table.data.get("title", {}),
                "section": {
                    "id": section.get("id"),
                    "title": section.get("title", {}),
                    "columns": section.get("columns", []),
                },
                "rows": rows,
            }
        )
    return out


def _text(value: Any, locale: str) -> str:
    if isinstance(value, dict):
        return str(value.get(locale) or value.get(DEFAULT_LOCALE) or "")
    return ""


def _label(row: dict[str, Any], columns: list[dict[str, Any]], locale: str) -> str:
    for column in columns:
        cell = row.get(column.get("key"))
        if isinstance(cell, list) and cell and isinstance(cell[0], dict):
            return _text(cell[0].get("name"), locale)
        text = _text(cell, locale)
        if text:
            return text
    return ""


def search(
    session: Session, query: str, locale: str, limit: int = MAX_HITS
) -> list[dict[str, Any]]:
    q = " ".join(query.lower().split())
    if len(q) < 2:
        return []
    starts: list[dict[str, Any]] = []
    contains: list[dict[str, Any]] = []
    for table in tables(session):
        title = _text(table.data.get("title"), locale)
        if q in title.lower():
            starts.append(
                {
                    "key": table.key,
                    "href": f"/data/{table.key}",
                    "name": title,
                    "description": _text(table.data.get("intro"), locale),
                }
            )
        seen: set[str] = set()
        for section in table.data["sections"]:
            columns = section.get("columns", [])
            for row in section.get("rows", []):
                label = _label(row, columns, locale)
                lowered = label.lower()
                if not label or q not in lowered or lowered in seen:
                    continue
                seen.add(lowered)
                hit = {
                    "key": table.key,
                    "href": f"/data/{table.key}#{section.get('id')}",
                    "name": label,
                    "description": f"{title} · {_text(section.get('title'), locale)}",
                }
                (starts if lowered.startswith(q) else contains).append(hit)
    return (starts + contains)[:limit]
