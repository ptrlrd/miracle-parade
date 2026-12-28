from typing import Any

from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.kinds import (
    COMMUNITY_PAGE,
    KIND_FIELDS,
    TEXT_FIELDS,
    WRITTEN_KINDS,
    is_community_key,
    slugify,
)
from app.markers import islet_map_payload
from app.models import Entity, Revision, User
from app.services.pool_dates import dated, load_schedule
from app.services.table_paths import with_current_links

_DROP = object()
LINKED_FIELDS = ("extra", "notes")


def public_condition(entity: Any = Entity) -> Any:
    output = aliased(Entity)
    output_is_public = exists().where(
        output.key == entity.game["output"]["id"].astext,
        output.visibility == "public",
    )
    return and_(
        entity.visibility == "public",
        entity.slug.is_not(None),
        or_(entity.kind != "recipe", ~entity.game.has_key("output"), output_is_public),
    )


def only_locales(value: Any, wanted: tuple[str, ...], known: frozenset[str]) -> Any:
    if isinstance(value, list):
        return [only_locales(item, wanted, known) for item in value]
    if not isinstance(value, dict):
        return value
    if value and known.issuperset(value) and all(isinstance(v, str) for v in value.values()):
        kept = {code: value[code] for code in wanted if code in value}
        if kept:
            return kept
        first = next(iter(value))
        return {first: value[first]}
    return {key: only_locales(item, wanted, known) for key, item in value.items()}


def is_ref(value: Any) -> bool:
    return isinstance(value, dict) and set(value) == {"kind", "id"}


def collect_refs(value: Any, into: set[str]) -> None:
    if is_ref(value):
        into.add(value["id"])
    elif isinstance(value, dict):
        for child in value.values():
            collect_refs(child, into)
    elif isinstance(value, list):
        for child in value:
            collect_refs(child, into)


def _scrub(value: Any, public_keys: set[str]) -> Any:
    if is_ref(value):
        return value if value["id"] in public_keys else _DROP
    if isinstance(value, list):
        return [x for x in (_scrub(child, public_keys) for child in value) if x is not _DROP]
    if isinstance(value, dict):
        out = {}
        for key, child in value.items():
            cleaned = _scrub(child, public_keys)
            if cleaned is _DROP:
                return _DROP
            out[key] = cleaned
        return out
    return value


def field_object(entity: Entity, name: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    game = entity.game.get(name)
    override = entity.override.get(name)
    if game is not None:
        out["game"] = game
    if override is not None:
        out["override"] = override
    out["value"] = override if override is not None else game
    return out


def entity_payload(
    entity: Entity,
    public_keys: set[str] | None,
    only: frozenset[str] | None = None,
    *,
    show_held: bool = False,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": entity.key,
        "slug": entity.slug or "",
        "kind": entity.kind,
        "catalogNo": entity.catalog_no,
        "name": entity.name,
        "description": entity.description,
        "visibility": entity.visibility,
    }
    if entity.game_id:
        out["gameId"] = entity.game_id
    if is_community_key(entity.kind, entity.key):
        out["community"] = True
    if entity.icon:
        out["icon"] = entity.icon
    if entity.added_in_patch:
        out["addedInPatch"] = entity.added_in_patch
    if entity.notes:
        out["notes"] = entity.notes

    for name, spec in KIND_FIELDS[entity.kind].items():
        if only is not None and name not in only:
            continue
        if spec.provenance:
            out[name] = field_object(entity, name)
            continue
        value = entity.game.get(name)
        if value is None:
            value = spec.default
        if value is not None and public_keys is not None:
            had_biomes = name == "spawn"
            value = _scrub(value, public_keys)
            if had_biomes and value is not _DROP:
                value = [rule for rule in value if rule.get("biomes")]
        if value is not None and value is not _DROP:
            out[name] = value
    if entity.kind == COMMUNITY_PAGE:
        out["sectionSlug"] = slugify(out.get("section") or "")
    if entity.kind == "islet" and only is None:
        out = islet_map_payload(out, entity.markers or {}, show_held)
    return out


def public_keys_among(session: Session, keys: set[str]) -> set[str]:
    if not keys:
        return set()
    rows = session.scalars(select(Entity.key).where(Entity.key.in_(keys), public_condition()))
    return set(rows)


SEARCH_FIELDS = frozenset({"category", "biome", "output", "section"})


def search_payloads(session: Session, entities: list[Entity]) -> list[dict[str, Any]]:
    refs: set[str] = set()
    for entity in entities:
        for name in SEARCH_FIELDS & KIND_FIELDS[entity.kind].keys():
            collect_refs(entity.game.get(name), refs)
    keys = public_keys_among(session, refs)
    return [entity_payload(entity, keys, SEARCH_FIELDS) for entity in entities]


def public_payloads(session: Session, entities: list[Entity]) -> list[dict[str, Any]]:
    refs: set[str] = set()
    for entity in entities:
        collect_refs(entity.game, refs)
    keys = public_keys_among(session, refs)
    written = written_meta(session, [e for e in entities if e.kind in WRITTEN_KINDS])
    schedule = load_schedule(session) if any(e.kind == "banner" for e in entities) else {}
    payloads = [
        {**entity_payload(entity, keys), **written.get(entity.id, {})} for entity in entities
    ]
    for payload in payloads:
        for name in LINKED_FIELDS:
            if name in payload:
                payload[name] = with_current_links(payload[name])
    return [
        dated(payload, schedule.get(payload["id"])) if payload["kind"] == "banner" else payload
        for payload in payloads
    ]


def written_meta(session: Session, entities: list[Entity]) -> dict[Any, dict[str, Any]]:
    if not entities:
        return {}
    authors: dict[Any, list[str]] = {entity.id: [] for entity in entities}
    for entity_id, username in session.execute(
        select(Revision.entity_id, User.username)
        .join(User, Revision.author_id == User.id)
        .where(
            Revision.entity_id.in_(authors),
            Revision.status == "approved",
            Revision.action == "edit",
        )
        .order_by(Revision.created_at)
    ):
        if username not in authors[entity_id]:
            authors[entity_id].append(username)
    english_changed = dict(
        session.execute(
            select(Revision.entity_id, func.max(Revision.reviewed_at))
            .where(
                Revision.entity_id.in_(authors),
                Revision.status.in_(("approved", "reverted")),
                or_(*(Revision.patch[field].has_key("eng") for field in TEXT_FIELDS)),
            )
            .group_by(Revision.entity_id)
        ).all()
    )
    return {
        entity.id: {
            "createdAt": entity.created_at.isoformat(),
            "updatedAt": entity.updated_at.isoformat(),
            "contentUpdatedAt": (english_changed.get(entity.id) or entity.created_at).isoformat(),
            "authors": authors[entity.id],
        }
        for entity in entities
    }
