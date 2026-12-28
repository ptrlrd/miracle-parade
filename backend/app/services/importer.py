import re
import uuid
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.kinds import (
    COMMUNITY_MARK,
    ENTITY_KINDS,
    INFO_FIELDS,
    KEPT_WHEN_ABSENT,
    KIND_FIELDS,
    KIND_SECTION,
    MAX_BODY,
    FieldError,
    localized,
    validate_game,
    validate_override,
)
from app.markers import marks_after_import, touches_only_the_map
from app.models import CHANGE_TYPES, VISIBILITIES, Dataset, Entity, Revision, Update
from app.services.editing import _unique_slug, apply_changes, slugify

KEY_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:\-]{0,199}$")


class ImportError_(ValueError):
    pass


@dataclass
class ImportReport:
    created: int = 0
    updated: int = 0
    unchanged: int = 0
    visibility_changes: list[str] = field(default_factory=list)
    adopted: list[str] = field(default_factory=list)
    updates_created: int = 0
    updates_updated: int = 0
    datasets: int = 0
    facts_updated: int = 0
    facts_unchanged: int = 0
    facts_missing: int = 0

    def as_dict(self) -> dict[str, Any]:
        return self.__dict__.copy()


def _texts(row: dict[str, Any], name: str, where: str) -> dict[str, str]:
    value = row.get(name)
    if not value:
        return {}
    try:
        return _body(value) if name == "notes" else localized(value)
    except FieldError as exc:
        raise ImportError_(f"{where}: {name}: {exc}") from None


def _body(value: Any) -> dict[str, str]:
    locales = get_settings().locale_list
    if not isinstance(value, dict):
        raise FieldError("expected an object of locale -> text")
    for locale, text in value.items():
        if locale not in locales:
            raise FieldError(f"unknown locale '{locale}'")
        if not isinstance(text, str) or not text.strip() or len(text) > MAX_BODY:
            raise FieldError(f"expected non-empty text of at most {MAX_BODY} characters")
    return {locale: text.strip() for locale, text in value.items()}


def _clean_row(row: Any, index: int) -> dict[str, Any]:
    if not isinstance(row, dict):
        raise ImportError_(f"entities[{index}]: expected an object")
    game_id = row.get("gameId")
    key = row.get("key") or game_id
    where = f"entities[{index}] ({key})"
    if not isinstance(key, str) or not KEY_PATTERN.match(key):
        raise ImportError_(f"{where}: needs a 'key' or 'gameId' made of letters, digits, . _ : -")
    if game_id is not None and not isinstance(game_id, str):
        raise ImportError_(f"{where}: gameId must be text")
    kind = row.get("kind")
    if kind not in ENTITY_KINDS:
        raise ImportError_(f"{where}: unknown kind '{kind}'")
    visibility = row.get("visibility", "unnamed")
    if visibility not in VISIBILITIES:
        raise ImportError_(f"{where}: unknown visibility '{visibility}'")
    game = row.get("game") or {}
    if not isinstance(game, dict):
        raise ImportError_(f"{where}: game must be an object")
    override = row.get("override") or {}
    try:
        game = validate_game(kind, game)
        override = {f: validate_override(kind, f, v) for f, v in override.items()}
    except FieldError as exc:
        raise ImportError_(f"{where}: {exc}") from None
    for name, spec in KIND_FIELDS[kind].items():
        if spec.provenance and isinstance(game.get(name), dict) and "value" in game[name]:
            raise ImportError_(f"{where}: game.{name} must be the raw value, not a Field")
    name = _texts(row, "name", where)
    if visibility == "public" and not name.get("eng"):
        raise ImportError_(f"{where}: a public entity needs an English name")
    if visibility == "unnamed" and name.get("eng"):
        raise ImportError_(f"{where}: an unnamed entity cannot carry an English name")
    catalog_no = row.get("catalogNo")
    if catalog_no is not None and (not isinstance(catalog_no, int) or catalog_no < 1):
        raise ImportError_(f"{where}: catalogNo must be a positive whole number")
    return {
        "key": key,
        "game_id": game_id,
        "kind": kind,
        "visibility": visibility,
        "game": game,
        "override": override,
        "name": name,
        "description": _texts(row, "description", where),
        "notes": _texts(row, "notes", where),
        "slug": row.get("slug"),
        "catalog_no": catalog_no,
        "added_in_patch": row.get("addedInPatch"),
        "icon": row.get("icon"),
    }


def _clean_fact(item: Any, index: int) -> dict[str, Any]:
    where = f"facts[{index}]"
    if not isinstance(item, dict):
        raise ImportError_(f"{where}: expected an object")
    key = item.get("key")
    if not isinstance(key, str) or not KEY_PATTERN.match(key):
        raise ImportError_(f"{where}: needs a 'key'")
    where = f"{where} ({key})"
    kind = item.get("kind")
    if kind not in ENTITY_KINDS:
        raise ImportError_(f"{where}: unknown kind '{kind}'")
    game = item.get("game") or {}
    if not isinstance(game, dict):
        raise ImportError_(f"{where}: game must be an object")
    try:
        game = validate_game(kind, game)
    except FieldError as exc:
        raise ImportError_(f"{where}: {exc}") from None
    unknown = [name for name in game if name not in KIND_FIELDS[kind]]
    if unknown:
        raise ImportError_(f"{where}: not a field of {kind}: {', '.join(sorted(unknown))}")
    return {
        "key": key,
        "kind": kind,
        "game": game,
        "description": _texts(item, "description", where),
    }


def _apply_fact(
    session: Session, fact: dict[str, Any], report: ImportReport, refresh_names: bool
) -> None:
    entity = session.scalar(select(Entity).where(Entity.key == fact["key"]))
    if entity is None:
        report.facts_missing += 1
        return
    row = {
        "key": fact["key"],
        "game_id": None,
        "kind": fact["kind"],
        "visibility": entity.visibility,
        "game": {**entity.game, **fact["game"]},
        "added_in_patch": None,
        "icon": None,
        "name": {},
        "description": fact["description"],
        "notes": {},
    }
    if _refresh(session, entity, row, report, refresh_names):
        report.facts_updated += 1
    else:
        report.facts_unchanged += 1


def _next_catalog_no(session: Session, section: str) -> int:
    highest = session.scalar(select(func.max(Entity.catalog_no)).where(Entity.section == section))
    return (highest or 0) + 1


def import_data(
    session: Session,
    data: Any,
    *,
    refresh_names: bool = False,
    create_only: bool = False,
) -> ImportReport:
    if not isinstance(data, dict) or data.get("format") != 1:
        raise ImportError_('expected an object with "format": 1')
    rows = [_clean_row(row, i) for i, row in enumerate(data.get("entities") or [])]
    keys = [row["key"] for row in rows]
    if len(set(keys)) != len(keys):
        raise ImportError_("duplicate entity keys in the file")

    facts = [_clean_fact(item, i) for i, item in enumerate(data.get("facts") or [])]

    report = ImportReport()
    for row in rows:
        entity = None
        if row["game_id"]:
            entity = session.scalar(select(Entity).where(Entity.game_id == row["game_id"]))
        if entity is None:
            entity = session.scalar(select(Entity).where(Entity.key == row["key"]))
        if entity is None and (entity := _hand_made_match(session, row)) is not None:
            report.adopted.append(f"{entity.key} -> {row['key']}")
            entity.key = row["key"]
        if entity is None:
            _create(session, row)
            report.created += 1
        elif create_only:
            report.unchanged += 1
        elif _refresh(session, entity, row, report, refresh_names):
            report.updated += 1
        else:
            report.unchanged += 1
        session.flush()

    for fact in [] if create_only else facts:
        _apply_fact(session, fact, report, refresh_names)
        session.flush()

    for i, item in enumerate(data.get("updates") or []):
        _import_update(session, item, i, report)

    datasets = data.get("datasets") or {}
    if not isinstance(datasets, dict):
        raise ImportError_("datasets must be an object of key -> data")
    for key, blob in datasets.items():
        if not KEY_PATTERN.match(key):
            raise ImportError_(f"datasets: bad key '{key}'")
        row = session.get(Dataset, key)
        if row is None:
            session.add(Dataset(key=key, data=blob))
            report.datasets += 1
        elif not create_only and row.data != blob:
            row.data = blob
            report.datasets += 1
    session.flush()
    return report


def _hand_made_match(session: Session, row: dict[str, Any]) -> Entity | None:
    english = row["name"].get("eng")
    if not english or not row["game_id"]:
        return None
    return session.scalar(
        select(Entity).where(
            Entity.kind == row["kind"],
            Entity.game_id.is_(None),
            Entity.key.like(f"{row['kind']}.{COMMUNITY_MARK}%"),
            func.lower(Entity.name["eng"].astext) == english.lower(),
        )
    )


def _create(session: Session, row: dict[str, Any]) -> None:
    section = KIND_SECTION[row["kind"]]
    catalog_no = row["catalog_no"]
    if catalog_no is not None:
        clash = session.scalar(
            select(Entity.id).where(Entity.section == section, Entity.catalog_no == catalog_no)
        )
        if clash:
            catalog_no = None
    entity = Entity(
        id=uuid.uuid4(),
        key=row["key"],
        game_id=row["game_id"],
        kind=row["kind"],
        section=section,
        catalog_no=catalog_no or _next_catalog_no(session, section),
        visibility=row["visibility"],
        added_in_patch=row["added_in_patch"],
        icon=row["icon"],
        name=row["name"],
        description=row["description"],
        notes=row["notes"],
        game=row["game"],
        override=row["override"],
        locale_locks={},
    )
    english = row["name"].get("eng")
    wanted = row["slug"] if isinstance(row["slug"], str) and row["slug"] else None
    if wanted or english:
        entity.slug = _unique_slug(session, entity, slugify(wanted or english))
    session.add(entity)
    session.flush()


def _held_by_an_editor(session: Session, entity: Entity) -> bool:
    return (
        session.scalar(
            select(func.count())
            .select_from(Revision)
            .where(
                Revision.entity_id == entity.id,
                Revision.author_id.is_not(None),
                Revision.status == "approved",
                Revision.patch.has_key("visibility"),
            )
        )
        > 0
    )


def _edited_by_a_person(session: Session, entity: Entity) -> bool:
    patches = session.scalars(
        select(Revision.patch).where(
            Revision.entity_id == entity.id,
            Revision.author_id.is_not(None),
            Revision.status == "approved",
        )
    )
    return any(not touches_only_the_map(patch) for patch in patches)


def _takes(entity: Entity, field: str, locale: str, text: str, refresh: bool) -> bool:
    current = (getattr(entity, field) or {}).get(locale)
    if refresh:
        return current != text
    if field == "name" and (locale == "eng" or entity.visibility == "unnamed"):
        return False
    return not current


def _refresh(
    session: Session,
    entity: Entity,
    row: dict[str, Any],
    report: ImportReport,
    refresh_names: bool = False,
) -> bool:
    if entity.kind != row["kind"]:
        raise ImportError_(f"{row['key']}: kind changed from {entity.kind} to {row['kind']}")
    changed = False
    if row["game"] is not None:
        kept = {
            name: entity.game[name]
            for name in INFO_FIELDS.get(entity.kind, ())
            if name in entity.game
        }
        kept |= {
            name: entity.game[name]
            for name in KEPT_WHEN_ABSENT.get(entity.kind, ())
            if name in entity.game and name not in row["game"]
        }
        row = {**row, "game": {**row["game"], **kept}}
        if entity.markers:
            entity.markers = marks_after_import(
                entity.markers, entity.game.get("map"), row["game"].get("map")
            )
    for attr in ("game", "added_in_patch", "icon"):
        if row[attr] is not None and getattr(entity, attr) != row[attr]:
            setattr(entity, attr, row[attr])
            changed = True
    if row["game_id"] and entity.game_id != row["game_id"]:
        entity.game_id = row["game_id"]
        changed = True

    refreshed = ("name", "description", "notes") if entity.kind == "guide" else ("description",)
    if refresh_names and entity.visibility != "unnamed":
        refreshed = (*refreshed, "name")
    untouched = not _edited_by_a_person(session, entity)
    texts = {
        field: {
            locale: text
            for locale, text in row[field].items()
            if _takes(entity, field, locale, text, untouched and field in refreshed)
        }
        for field in ("name", "description", "notes")
    }
    texts = {field: changed for field, changed in texts.items() if changed}
    if texts:
        revision = Revision(
            entity_id=entity.id,
            author_id=None,
            action="import",
            status="approved",
            patch=texts,
            comment="Text refreshed by import.",
            reviewed_at=datetime.now(UTC),
        )
        revision.diff = apply_changes(session, entity, texts, source="import")
        session.add(revision)
        changed = True

    was, wanted = entity.visibility, row["visibility"]
    released = (was, wanted) == ("held", "public") and not _held_by_an_editor(session, entity)
    if was != wanted and ("dormant" in (was, wanted) or released):
        if wanted == "public" and not (entity.name or {}).get("eng"):
            wanted = "unnamed"
        revision = Revision(
            entity_id=entity.id,
            author_id=None,
            action="import",
            status="approved",
            patch={"visibility": wanted},
            comment="Release state set by import.",
            reviewed_at=datetime.now(UTC),
        )
        revision.diff = apply_changes(session, entity, revision.patch, source="import")
        session.add(revision)
        report.visibility_changes.append(f"{entity.key}: {was} -> {wanted}")
        changed = True
    return changed


def _import_update(session: Session, item: Any, index: int, report: ImportReport) -> None:
    where = f"updates[{index}]"
    if not isinstance(item, dict) or not isinstance(item.get("key"), str):
        raise ImportError_(f"{where}: needs a 'key'")
    if item.get("change") not in CHANGE_TYPES:
        raise ImportError_(f"{where}: unknown change '{item.get('change')}'")
    try:
        day = date.fromisoformat(item.get("date", ""))
        summary = localized(item.get("summary"))
    except (ValueError, TypeError) as exc:
        raise ImportError_(f"{where}: {exc}") from None
    entity = session.scalar(select(Entity).where(Entity.key == item.get("entity")))
    if entity is None:
        raise ImportError_(f"{where}: no entity '{item.get('entity')}'")
    values = {
        "entity_id": entity.id,
        "date": day,
        "patch": str(item.get("patch") or ""),
        "change": item["change"],
        "summary": summary,
    }
    update = session.scalar(select(Update).where(Update.key == item["key"]))
    if update is None:
        session.add(Update(key=item["key"], **values))
        report.updates_created += 1
    elif any(getattr(update, name) != value for name, value in values.items()):
        for name, value in values.items():
            setattr(update, name, value)
        report.updates_updated += 1
