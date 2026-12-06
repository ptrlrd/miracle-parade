from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Dataset

DEFAULT_LOCALE = "eng"
MAX_HITS = 8


def is_table(data: Any) -> bool:
    return isinstance(data, dict) and isinstance(data.get("sections"), list)


def tables(session: Session) -> list[Dataset]:
    rows = session.scalars(select(Dataset).order_by(Dataset.key)).all()
    return [row for row in rows if is_table(row.data)]


def _refs(cell: Any) -> list[str]:
    if not isinstance(cell, list):
        return []
    return [item["ref"] for item in cell if isinstance(item, dict) and item.get("ref")]


def mentions(session: Session, entity_id: str) -> list[dict[str, Any]]:
    out = []
    for table in tables(session):
        for section in table.data["sections"]:
            rows = [
                row
                for row in section.get("rows", [])
                if any(entity_id in _refs(cell) for cell in row.values())
            ]
            if rows:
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
