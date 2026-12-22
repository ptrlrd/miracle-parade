import json
import re
import threading
import unicodedata
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import case, false, func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.kinds import (
    COMMUNITY_PAGE,
    COMMUNITY_ROOT,
    ENTITY_KINDS,
    INGREDIENT_KINDS,
    KIND_SECTION,
    SECTIONS,
    entity_path,
    slugify,
)
from app.models import Dataset, Entity, SlugHistory, Update
from app.serialize import public_condition, public_payloads
from app.services import news as news_service

DEFAULT_LOCALE = "eng"

BACKLINK_RELATIONS = (
    "lovedBy",
    "likedBy",
    "usedIn",
    "craftedFrom",
    "spawnsHere",
    "foundHere",
    "runs",
    "acceptedAt",
    "spentOn",
    "featuredIn",
    "partOf",
    "containedIn",
    "onIslets",
    "encounterAt",
    "worksWith",
    "cookedWith",
)


def _like(text: str) -> str:
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _any_name_like(pattern: str) -> Any:
    return or_(
        *(
            Entity.name[locale].astext.ilike(pattern, escape="\\")
            for locale in get_settings().locale_list
        )
    )


def _name_in(locale: str) -> Any:
    return func.coalesce(Entity.name[locale].astext, Entity.name[DEFAULT_LOCALE].astext, "")


def _typed_section_names(session: Session) -> list[str]:
    return [
        name
        for name in session.scalars(
            select(Entity.game["section"].astext)
            .where(Entity.kind == COMMUNITY_PAGE, public_condition())
            .order_by(Entity.created_at, Entity.catalog_no)
        )
        if name
    ]


def community_sections(session: Session) -> list[dict[str, Any]]:
    sections: dict[str, dict[str, Any]] = {}
    for name in _typed_section_names(session):
        slug = slugify(name)
        section = sections.setdefault(slug, {"slug": slug, "name": name, "count": 0})
        section["count"] += 1
    return list(sections.values())


def list_entities(
    session: Session,
    kind: str,
    *,
    q: str | None = None,
    locale: str = DEFAULT_LOCALE,
    category: str | None = None,
    section: str | None = None,
    sort: str = "default",
    limit: int | None = None,
    offset: int = 0,
) -> list[dict[str, Any]]:
    query = select(Entity).where(Entity.kind == kind, public_condition())
    if category:
        query = query.where(Entity.game["category"].astext == category)
    if section and kind == COMMUNITY_PAGE:
        typed = {name for name in _typed_section_names(session) if slugify(name) == section}
        query = query.where(Entity.game["section"].astext.in_(sorted(typed)))
    if q and q.strip():
        query = query.where(_any_name_like(_like(q.strip())))
    if sort == "name":
        query = query.order_by(func.lower(_name_in(locale)), Entity.catalog_no)
    else:
        query = query.order_by(Entity.catalog_no)
    query = query.offset(offset)
    if limit is not None:
        query = query.limit(limit)
    return public_payloads(session, list(session.scalars(query)))


def get_entity(session: Session, kind: str, slug: str) -> dict[str, Any] | None:
    row = session.scalar(
        select(Entity).where(Entity.kind == kind, Entity.slug == slug, public_condition())
    )
    return public_payloads(session, [row])[0] if row else None


def moved_slug(session: Session, kind: str, slug: str) -> str | None:
    return session.scalar(
        select(Entity.slug)
        .join(SlugHistory, SlugHistory.entity_id == Entity.id)
        .where(
            SlugHistory.section == KIND_SECTION[kind],
            SlugHistory.slug == slug,
            Entity.kind == kind,
            public_condition(),
        )
    )


def entities_by_keys(session: Session, keys: list[str]) -> list[dict[str, Any]]:
    if not keys:
        return []
    rows = session.scalars(select(Entity).where(Entity.key.in_(keys), public_condition()))
    by_key = {p["id"]: p for p in public_payloads(session, list(rows))}
    return [by_key[key] for key in dict.fromkeys(keys) if key in by_key]


def siblings(session: Session, kind: str, key: str) -> dict[str, dict[str, Any] | None]:
    target = session.scalar(
        select(Entity).where(Entity.key == key, Entity.kind == kind, public_condition())
    )
    if target is None:
        return {"prev": None, "next": None}
    same = [Entity.kind == kind, public_condition()]
    if kind == "neighbor":
        role = Entity.game["role"].astext
        same.append(
            role == "npc"
            if target.game.get("role") == "npc"
            else or_(role.is_(None), role != "npc")
        )
    before = session.scalar(
        select(Entity)
        .where(*same, Entity.catalog_no < target.catalog_no)
        .order_by(Entity.catalog_no.desc())
        .limit(1)
    )
    after = session.scalar(
        select(Entity)
        .where(*same, Entity.catalog_no > target.catalog_no)
        .order_by(Entity.catalog_no)
        .limit(1)
    )
    rows = [row for row in (before, after) if row is not None]
    by_key = {payload["id"]: payload for payload in public_payloads(session, rows)}
    return {
        "prev": by_key.get(before.key) if before else None,
        "next": by_key.get(after.key) if after else None,
    }


def _indexed_slug(section: str, slug: str, typed_section: str | None) -> str:
    return f"{slugify(typed_section or '')}/{slug}" if section == COMMUNITY_ROOT else slug


def slug_index(session: Session) -> dict[str, Any]:
    typed_section = Entity.game["section"].astext
    slugs: dict[str, list[str]] = {section: [] for section in SECTIONS}
    for section, slug, typed in session.execute(
        select(Entity.section, Entity.slug, typed_section)
        .where(public_condition())
        .order_by(Entity.catalog_no)
    ):
        slugs[section].append(_indexed_slug(section, slug, typed))
    redirects: dict[str, dict[str, str]] = {section: {} for section in SECTIONS}
    for section, old, new, typed in session.execute(
        select(SlugHistory.section, SlugHistory.slug, Entity.slug, typed_section)
        .join(Entity, SlugHistory.entity_id == Entity.id)
        .where(public_condition(), SlugHistory.slug != Entity.slug)
    ):
        redirects[section][_indexed_slug(section, old, typed)] = _indexed_slug(section, new, typed)
    slugs["news"], redirects["news"] = news_service.slug_index(session)
    return {"slugs": slugs, "redirects": redirects}


def _works_with(session: Session, key: str, ref: dict[str, str]) -> Any:
    own = session.scalar(select(Entity.game["partner"]).where(Entity.key == key))
    theirs = Entity.game["partner"].contains(ref)
    if isinstance(own, dict) and isinstance(own.get("id"), str):
        return or_(theirs, Entity.key == own["id"])
    return theirs


def backlinks(session: Session, kind: str, key: str) -> list[dict[str, Any]]:
    target = session.scalar(
        select(Entity.id).where(Entity.key == key, Entity.kind == kind, public_condition())
    )
    if target is None:
        return []
    ref = {"kind": kind, "id": key}
    d = Entity.game
    relations = {
        "lovedBy": (("neighbor",), d["lovedGifts"].contains([ref])),
        "likedBy": (("neighbor",), d["likedGifts"].contains([ref])),
        "usedIn": (("recipe",), d["materials"].contains([{"item": ref}])),
        "craftedFrom": (("recipe",), d["output"].contains(ref)),
        "spawnsHere": (("critter",), d["spawn"].contains([{"biomes": [ref]}])),
        "foundHere": (("forage",), d["locations"].contains([ref])),
        "runs": (("shop",), d["keeper"].contains(ref)),
        "acceptedAt": (("shop",), d["currencies"].contains([ref])),
        "spentOn": (("banner",), d["currencies"].contains([ref])),
        "featuredIn": (("banner",), d["featured"].contains([ref])),
        "partOf": (("furniture-set", "outfit-set"), d["pieces"].contains([ref])),
        "containedIn": (("item",), d["contents"].contains([{"item": ref}])),
        "onIslets": (
            ("islet",),
            or_(d["creatures"].contains([ref]), d["specialties"].contains([ref])),
        ),
        "encounterAt": (("islet",), d["neighbor"].contains(ref)),
        "worksWith": (("neighbor",), _works_with(session, key, ref)),
        "cookedWith": (("critter", *INGREDIENT_KINDS), d["cooksInto"].contains([ref])),
    }
    groups = []
    for relation in BACKLINK_RELATIONS:
        source_kinds, condition = relations[relation]
        rows = session.scalars(
            select(Entity)
            .where(Entity.kind.in_(source_kinds), condition, public_condition())
            .order_by(Entity.catalog_no)
        )
        entities = public_payloads(session, list(rows))
        if entities:
            groups.append({"relation": relation, "entities": entities})
    return groups


SEARCH_CANDIDATES = 500


def _normalize(text: str) -> str:
    return unicodedata.normalize("NFKD", text).lower().strip()


def _localize(text: dict[str, str] | None, locale: str) -> str:
    if not text:
        return ""
    return text.get(locale) or text.get(DEFAULT_LOCALE) or next(iter(text.values()), "")


def _score(payload: dict[str, Any], q: str, locale: str) -> int:
    names = [_normalize(name) for name in (payload["name"] or {}).values() if name]
    if any(n == q for n in names):
        return 100
    if any(n.startswith(q) for n in names):
        return 80
    if any(word.startswith(q) for n in names for word in n.split()):
        return 60
    if any(q in n for n in names):
        return 40
    spaceless = any(ord(char) > 0x24F for char in q)
    if len(q) >= (2 if spaceless else 3):
        description = _normalize(_localize(payload["description"], locale))
        if spaceless:
            hit = q in description
        else:
            hit = any(word.startswith(q) for word in re.split(r"[\W_]+", description))
        if hit:
            return 10
    return 0


NUMBER_EXACT_SCORE = 1000
ID_PREFIX_SCORE = 5
MIN_ID_DIGITS = 2


def _number_filter(q: str) -> tuple[Any, Any, str] | None:
    if re.fullmatch(r"#\d+", q):
        return Entity.catalog_no == int(q[1:]), false(), "catalog"
    if re.fullmatch(rf"\d{{{MIN_ID_DIGITS},}}", q):
        number = q.lstrip("0") or "0"
        exact = Entity.key.in_([f"{kind}.{number}" for kind in ENTITY_KINDS])
        prefix = or_(*(Entity.key.like(f"{kind}.{number}%") for kind in ENTITY_KINDS))
        return exact, prefix, "id"
    return None


def search(session: Session, query: str, locale: str, per_group: int = 5) -> dict[str, Any]:
    q = _normalize(query)
    groups: list[dict[str, Any]] = []
    matched_by: dict[str, str] = {}
    if q:
        pattern = _like(query.strip())
        in_name = _any_name_like(pattern)
        by_number = _number_filter(q)
        by_name = or_(
            in_name,
            Entity.description[locale].astext.ilike(pattern, escape="\\"),
            Entity.description[DEFAULT_LOCALE].astext.ilike(pattern, escape="\\"),
        )
        if by_number and by_number[2] == "catalog":
            matching = by_number[0]
        elif by_number:
            matching = or_(by_name, by_number[1])
        else:
            matching = by_name
        order = [case((in_name, 0), else_=1), Entity.catalog_no, _name_in(locale)]
        if by_number and by_number[2] == "id":
            order.insert(
                0,
                case((by_number[0], 0), (in_name, 1), (by_name, 2), else_=3),
            )
        rows = session.execute(
            select(
                Entity.id,
                Entity.kind,
                Entity.name,
                Entity.description,
                by_number[0] if by_number else false(),
                by_number[1] if by_number else false(),
            )
            .where(public_condition(), matching)
            .order_by(*order)
            .limit(SEARCH_CANDIDATES)
        )
        ranked: dict[str, list[tuple[Any, int]]] = {}
        for entity_id, kind, name, description, exact, prefix in rows:
            if exact and by_number:
                matched_by[entity_id] = by_number[2]
                score = NUMBER_EXACT_SCORE
            else:
                score = _score({"name": name, "description": description}, q, locale)
                if score == 0 and prefix and by_number:
                    matched_by[entity_id] = by_number[2]
                    score = ID_PREFIX_SCORE
            if score > 0:
                ranked.setdefault(kind, []).append((entity_id, score))
        winners: list[tuple[str, list[tuple[Any, int]]]] = []
        for kind in ENTITY_KINDS:
            hits = sorted(ranked.get(kind, []), key=lambda h: -h[1])[:per_group]
            if hits:
                winners.append((kind, hits))
        shown = [entity_id for _, hits in winners for entity_id, _ in hits]
        entities = list(session.scalars(select(Entity).where(Entity.id.in_(shown))))
        payloads = dict(
            zip((e.id for e in entities), public_payloads(session, entities), strict=True)
        )
        for kind, hits in winners:
            groups.append(
                {
                    "kind": kind,
                    "results": [
                        _search_result(payloads[i], locale, matched_by.get(i)) for i, _ in hits
                    ],
                    "best": hits[0][1],
                }
            )
        groups.sort(key=lambda g: -g["best"])
    return {
        "query": query,
        "locale": locale,
        "total": sum(len(g["results"]) for g in groups),
        "groups": [{"kind": g["kind"], "results": g["results"]} for g in groups],
    }


def _search_result(
    payload: dict[str, Any], locale: str, matched_by: str | None = None
) -> dict[str, Any]:
    art: dict[str, Any] = {"id": payload["id"], "kind": payload["kind"]}
    if payload.get("icon"):
        art["icon"] = payload["icon"]
    if payload.get("category"):
        art["category"] = payload["category"]
    if payload.get("biome"):
        art["biome"] = payload["biome"]
    if payload.get("output"):
        art["output"] = payload["output"]
    result = {
        "ref": {"kind": payload["kind"], "id": payload["id"]},
        "id": payload["id"],
        "kind": payload["kind"],
        "slug": payload["slug"],
        "name": _localize(payload["name"], locale),
        "description": _localize(payload["description"], locale),
        "href": entity_path(payload["kind"], payload["slug"], payload),
        "catalogNo": payload["catalogNo"],
        "art": art,
    }
    if payload.get("category"):
        result["category"] = payload["category"]
    if payload.get("icon"):
        result["icon"] = payload["icon"]
    if payload.get("sectionSlug"):
        result["sectionSlug"] = payload["sectionSlug"]
    if matched_by:
        result["matchedBy"] = matched_by
    return result


INDEX_DESCRIPTION_ROOM = 90


INDEX_EXTRAS = ("icon", "category", "biome", "output", "sectionSlug")


@dataclass
class _SearchIndex:
    version: tuple[Any, ...]
    rows: list[dict[str, Any]]
    entries: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    bodies: dict[str, bytes] = field(default_factory=dict)


_search_index: _SearchIndex | None = None
_indexing = threading.Lock()


def _index_version(session: Session) -> tuple[Any, ...]:
    return tuple(
        session.execute(
            select(
                func.count(Entity.id),
                func.max(Entity.updated_at),
                func.sum(func.extract("epoch", Entity.updated_at)),
            )
        ).one()
    )


def _index_rows(session: Session) -> list[dict[str, Any]]:
    entities = list(
        session.scalars(
            select(Entity).where(public_condition()).order_by(Entity.kind, Entity.catalog_no)
        )
    )
    return [
        {
            "id": payload["id"],
            "kind": payload["kind"],
            "slug": payload["slug"],
            "name": payload["name"],
            "catalogNo": payload["catalogNo"],
            "description": payload["description"],
            "extras": {key: payload[key] for key in INDEX_EXTRAS if payload.get(key)},
        }
        for payload in public_payloads(session, entities)
    ]


def _index_entries(rows: list[dict[str, Any]], locale: str) -> list[dict[str, Any]]:
    entries = []
    for row in rows:
        name = _localize(row["name"], locale)
        english = (row["name"] or {}).get(DEFAULT_LOCALE)
        description = " ".join(_localize(row["description"], locale).split())
        if len(description) > INDEX_DESCRIPTION_ROOM:
            description = description[: INDEX_DESCRIPTION_ROOM - 1].rstrip() + "…"
        entry = {
            "id": row["id"],
            "kind": row["kind"],
            "slug": row["slug"],
            "name": name,
            "catalogNo": row["catalogNo"],
        }
        if english and english != name:
            entry["alt"] = english
        if description:
            entry["description"] = description
        entry.update(row["extras"])
        entries.append(entry)
    return entries


def _current_index(session: Session) -> _SearchIndex:
    global _search_index
    version = _index_version(session)
    current = _search_index
    if current is not None and current.version == version:
        return current
    with _indexing:
        current = _search_index
        if current is None or current.version != version:
            current = _search_index = _SearchIndex(version, _index_rows(session))
    return current


def search_index(session: Session, locale: str) -> list[dict[str, Any]]:
    index = _current_index(session)
    entries = index.entries.get(locale)
    if entries is None:
        entries = index.entries[locale] = _index_entries(index.rows, locale)
    return entries


def search_index_body(session: Session, locale: str) -> bytes:
    index = _current_index(session)
    body = index.bodies.get(locale)
    if body is None:
        entries = index.entries.get(locale)
        if entries is None:
            entries = index.entries[locale] = _index_entries(index.rows, locale)
        body = index.bodies[locale] = json.dumps(
            entries, ensure_ascii=False, allow_nan=False, separators=(",", ":")
        ).encode()
    return body


ICON_TABLE = "icons"
FULL_SIZE = ("/icons/", "/icons/full/")


def _full_size(url: str) -> str | None:
    small, full = FULL_SIZE
    if small not in url or full in url or "." not in url.rsplit("/", 1)[-1]:
        return None
    return url.replace(small, full, 1).rsplit(".", 1)[0] + ".png"


def icons(session: Session, locale: str, group: str | None = None) -> list[dict[str, Any]]:
    found = []
    for entry in search_index(session, locale):
        if not entry.get("icon"):
            continue
        icon = {
            "id": entry["id"],
            "group": entry["kind"],
            "name": entry["name"],
            "url": entry["icon"],
            "page": {"kind": entry["kind"], "slug": entry["slug"]},
        }
        full = _full_size(entry["icon"])
        if full:
            icon["full"] = full
        found.append(icon)
    by_url = {icon["url"]: icon for icon in found}
    table = session.get(Dataset, ICON_TABLE)
    sections = (table.data or {}).get("sections", []) if table else []
    for section in sections:
        for row in section.get("rows", []):
            url = row.get("icon")
            if not isinstance(url, str) or not url:
                continue
            full = row.get("full") if isinstance(row.get("full"), str) else None
            shown = by_url.get(url)
            if shown:
                if full:
                    shown["full"] = full
                continue
            name = row.get("name")
            icon = {
                "id": f"{section.get('id')}.{row.get('id')}",
                "group": str(section.get("id")),
                "name": _localize(name, locale) if isinstance(name, dict) else str(name or ""),
                "url": url,
            }
            if full:
                icon["full"] = full
            found.append(icon)
    return [icon for icon in found if group is None or icon["group"] == group]


def list_updates(session: Session, limit: int | None = None) -> list[dict[str, Any]]:
    query = (
        select(Update, Entity)
        .join(Entity, Update.entity_id == Entity.id)
        .where(public_condition())
        .order_by(Update.date.desc(), Update.created_at.desc(), Update.key.desc())
    )
    if limit is not None:
        query = query.limit(limit)
    rows = session.execute(query).all()
    targets = public_payloads(session, [entity for _, entity in rows])
    return [
        {
            "id": update.key or f"upd-{update.id}",
            "date": update.date.isoformat(),
            "patch": update.patch,
            "entity": {"kind": target["kind"], "id": target["id"]},
            "change": update.change,
            "summary": update.summary,
            "target": target,
        }
        for (update, _), target in zip(rows, targets, strict=True)
    ]
