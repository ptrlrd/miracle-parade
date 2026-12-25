import bisect
import hashlib
import json
import re
import threading
import time
import unicodedata
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from sqlalchemy import any_, case, false, func, literal, or_, select
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Session

from app import db as database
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
from app.serialize import public_condition, public_payloads, search_payloads
from app.services import news as news_service
from app.services import where
from app.services.name_index import (
    DESCRIPTION_SCORE_BELOW,
    GRAM_LOCALES,
    SCHEMA_VERSION,
    Hit,
    NameIndex,
    weight_of,
)
from app.services.search_text import QUOTE_MARKS, plain_query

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


ACCENT_LETTERS = {
    "a": "àáâãäåāăą",
    "c": "çćč",
    "d": "ďđ",
    "e": "èéêëēėęě",
    "g": "ğ",
    "i": "ìíîïīį",
    "l": "ł",
    "n": "ńñň",
    "o": "òóôõöøōő",
    "r": "ř",
    "s": "śšş",
    "t": "ť",
    "u": "ùúûüūůű",
    "y": "ýÿ",
    "z": "žźż",
}
ACCENTS_FROM = "".join(ACCENT_LETTERS.values())
ACCENTS_TO = "".join(plain * len(marked) for plain, marked in ACCENT_LETTERS.items())
PUNCTUATION = f"\\s_'’‘`.,:;!?()\\[\\]/·・{re.escape(QUOTE_MARKS)}-"
COMPACT_WORDS = 6


_LATIN_MARKS = re.compile(
    "(?<=[\\x00-\\u024f])[\\u0300-\\u036f\\u1ab0-\\u1aff\\u1dc0-\\u1dff\\u20d0-\\u20ff\\ufe20-\\ufe2f\\u3099\\u309a]+"
)


def _without_latin_marks(text: str) -> str:
    return _LATIN_MARKS.sub("", unicodedata.normalize("NFKD", text))


_PUNCTUATION_RUN = re.compile(f"[{PUNCTUATION}]+")


def _folded(text: str) -> str:
    if text.isascii():
        return text.lower()
    folded = _without_latin_marks(text).lower()
    return folded.translate(_ACCENT_TABLE) if _ACCENTED.search(folded) else folded


def _compact(text: str) -> str:
    return _PUNCTUATION_RUN.sub("", _folded(text))


_ACCENT_TABLE = str.maketrans(ACCENTS_FROM, ACCENTS_TO)
_ACCENTED = re.compile(f"[{ACCENTS_FROM}]")


def _compact_words(query: str) -> list[str]:
    words = [_compact(word) for word in re.split(f"[{PUNCTUATION}]+", query.strip())]
    kept = [word for word in dict.fromkeys(words) if word][:COMPACT_WORDS]
    joined = "".join(kept)
    if len(joined) < 3 and all(ord(char) <= 0x24F for char in joined):
        return []
    return kept


SIGNATURE_CHECK_SECONDS = 30
COMPACT_MATCH_LIMIT = 1000


@dataclass(frozen=True)
class CompactRow:
    entity_id: Any
    raw_names: str
    names: tuple[str, ...]
    blob: str
    description: str


@dataclass(frozen=True)
class Haystack:
    text: str = ""
    starts: tuple[int, ...] = ()

    @classmethod
    def of(cls, parts: list[str]) -> "Haystack":
        starts = []
        position = 0
        for part in parts:
            starts.append(position)
            position += len(part) + 1
        return cls("\n".join(parts), tuple(starts))

    def rows_containing(self, needle: str) -> set[int]:
        found: set[int] = set()
        if not needle or "\n" in needle:
            return found
        position = self.text.find(needle)
        while position != -1:
            row = bisect.bisect_right(self.starts, position) - 1
            found.add(row)
            if row + 1 >= len(self.starts):
                break
            position = self.text.find(needle, self.starts[row + 1])
        return found


@dataclass(frozen=True)
class NameSnapshot:
    rows: tuple[CompactRow, ...] = ()
    by_id: dict[Any, CompactRow] = field(default_factory=dict)
    signature: Any = None
    raw: Haystack = field(default_factory=Haystack)
    names: Haystack = field(default_factory=Haystack)
    descriptions: Haystack = field(default_factory=Haystack)


class NameCache:
    def __init__(self) -> None:
        self.swap_lock = threading.Lock()
        self.rebuild_lock = threading.Lock()
        self.snapshot = NameSnapshot()
        self.ready = False
        self.checked_at = float("-inf")
        self.worker: threading.Thread | None = None

    def reset(self) -> None:
        worker = self.worker
        if worker is not None:
            worker.join()
        with self.swap_lock:
            self.snapshot = NameSnapshot()
            self.ready = False
            self.checked_at = float("-inf")
            self.worker = None

    def current(self, session: Session) -> NameSnapshot:
        if self.ready and time.monotonic() - self.checked_at < SIGNATURE_CHECK_SECONDS:
            return self.snapshot
        if not self.rebuild_lock.acquire(blocking=False):
            return self.snapshot
        try:
            signature = _name_signature(session)
            self.checked_at = time.monotonic()
            if self.ready and signature == self.snapshot.signature:
                self.rebuild_lock.release()
                return self.snapshot
            if self.ready:
                self.worker = threading.Thread(
                    target=self.rebuild_and_release, args=(signature,), daemon=True
                )
                self.worker.start()
                return self.snapshot
            self.swap(_build_snapshot(session, signature))
        except BaseException:
            self.rebuild_lock.release()
            raise
        self.rebuild_lock.release()
        return self.snapshot

    def rebuild_and_release(self, signature: Any) -> None:
        try:
            with database.SessionLocal() as session:
                self.swap(_build_snapshot(session, signature))
        finally:
            self.rebuild_lock.release()

    def swap(self, snapshot: NameSnapshot) -> None:
        with self.swap_lock:
            self.snapshot = snapshot
            self.ready = True


name_cache = NameCache()


def _name_signature(session: Session) -> tuple[Any, ...]:
    return tuple(session.execute(select(func.count(), func.max(Entity.updated_at))).one())


def _build_snapshot(session: Session, signature: Any) -> NameSnapshot:
    rows = []
    for entity_id, name, description in session.execute(
        select(Entity.id, Entity.name, Entity.description[DEFAULT_LOCALE].astext)
        .where(public_condition())
        .order_by(Entity.catalog_no, Entity.id)
    ):
        texts = [text for text in (name or {}).values() if text]
        names = tuple(_compact(text) for text in texts)
        rows.append(
            CompactRow(
                entity_id,
                "|".join(text.lower() for text in texts),
                names,
                "|".join(names),
                _compact(description or ""),
            )
        )
    return NameSnapshot(
        tuple(rows),
        {row.entity_id: row for row in rows},
        signature,
        Haystack.of([row.raw_names for row in rows]),
        Haystack.of([row.blob for row in rows]),
        Haystack.of([row.description for row in rows]),
    )


def _common_rows(haystack: Haystack, words: list[str]) -> set[int]:
    common: set[int] | None = None
    for word in words:
        rows = haystack.rows_containing(word)
        common = rows if common is None else common & rows
        if not common:
            return set()
    return common or set()


def _compact_matches(session: Session, words: list[str], query: str) -> list[Any]:
    snapshot = name_cache.current(session)
    joined = "".join(words)
    in_names = _common_rows(snapshot.names, words)
    in_descriptions = _common_rows(snapshot.descriptions, words)
    plain = snapshot.raw.rows_containing(query.strip().lower())
    ranked: list[tuple[int, int]] = []
    for index in in_names - plain:
        row = snapshot.rows[index]
        ranked.append((0 if any(name.startswith(joined) for name in row.names) else 1, index))
    ranked.extend((2, index) for index in in_descriptions - in_names - plain)
    ranked.sort()
    return [snapshot.rows[index].entity_id for _, index in ranked[:COMPACT_MATCH_LIMIT]]


def _index_fingerprint(session: Session) -> str:
    signature = f"{SCHEMA_VERSION}:{_name_signature(session)}"
    return hashlib.sha1(signature.encode()).hexdigest()


def _name_words(text: str) -> str:
    return " ".join(word for word in _PUNCTUATION_RUN.split(_folded(text)) if word)


def _index_documents(session: Session) -> Iterator[dict[str, Any]]:
    locales = get_settings().locale_list
    rows = session.execute(
        select(Entity.id, Entity.kind, Entity.catalog_no, Entity.name, Entity.description)
        .where(public_condition())
        .order_by(Entity.catalog_no, Entity.id)
        .execution_options(yield_per=500)
    )
    for entity_id, kind, catalog_no, name, description in rows:
        texts = list(dict.fromkeys(text for text in (name or {}).values() if text))
        names = list(dict.fromkeys(_compact(text) for text in texts))
        document: dict[str, Any] = {
            "id": str(entity_id),
            "kind": kind,
            "exact": names,
            "blob": "|".join(names),
            "raw": "|".join(text.lower() for text in texts),
            "weight": weight_of(catalog_no),
        }
        for locale in locales:
            if (name or {}).get(locale):
                document[f"n_{locale}"] = _name_words(name[locale])
                document[f"gn_{locale}"] = _compact(name[locale])
            text = (description or {}).get(locale) or ""
            if not text:
                continue
            document[f"d_{locale}"] = _name_words(text)
            if locale in GRAM_LOCALES:
                document[f"g_{locale}"] = _compact(text)
        yield document


def _index_directory() -> Path:
    configured = get_settings().search_index_dir
    return Path(configured) if configured else Path(__file__).resolve().parents[2] / ".search_index"


name_index = NameIndex(_index_directory(), _index_fingerprint, _index_documents)

TYPO_SCORE = 4
TYPO_ONLY_BELOW = 1
EXTRA_CANDIDATES = 4


@dataclass(frozen=True)
class CompactLookup:
    ids: list[Any] = field(default_factory=list)
    rows: dict[Any, CompactRow] = field(default_factory=dict)


def _indexed_ids(hits: list[Hit], words: list[str]) -> list[Any]:
    found = []
    for hit in hits:
        if hit.score < DESCRIPTION_SCORE_BELOW or all(word in hit.blob for word in words):
            found.append(uuid.UUID(hit.entity_id))
    return found[:COMPACT_MATCH_LIMIT]


def _compact_lookup(session: Session, query: str, locale: str = DEFAULT_LOCALE) -> CompactLookup:
    words = _compact_words(query)
    if not words:
        return CompactLookup()
    hits = name_index.search(session, words, locale, _is_spaceless(query))
    if hits is not None:
        return CompactLookup(_indexed_ids(hits, words))
    if not name_index.failed:
        return CompactLookup()
    return CompactLookup(_compact_matches(session, words, query), name_cache.snapshot.by_id)


def _is_spaceless(query: str) -> bool:
    return any(ord(char) > 0x24F for char in query)


def _index_words(query: str) -> list[str]:
    words = [_compact(word) for word in re.split(f"[{PUNCTUATION}]+", query.strip())]
    kept = [word for word in dict.fromkeys(words) if word][:COMPACT_WORDS]
    return kept if any(len(word) >= 2 for word in kept) else []


def _verified(
    found: dict[str, list[Hit]], q: str, locale: str, words: list[str]
) -> dict[str, list[tuple[str, int]]]:
    verified: dict[str, list[tuple[str, int]]] = {}
    for kind, hits in found.items():
        scored = []
        for hit in hits:
            raw = hit.raw.split("|")
            row = CompactRow(None, hit.raw, tuple(hit.blob.split("|")), hit.blob, "")
            score = _score(
                {"name": dict(enumerate(raw)), "description": None}, q, locale, row, True
            )
            if score == 0 and hit.score < DESCRIPTION_SCORE_BELOW:
                score = 10
            if score > 0:
                scored.append((hit.entity_id, score))
        scored.sort(key=lambda item: -item[1])
        if scored:
            verified[kind] = scored
    return verified


SOURCE_SCORE = 30


def _source_match(words: list[str], spaceless: bool, tree: str, wood: str) -> bool:
    def said(word: str, name: str) -> bool:
        if spaceless:
            return word in _compact(name)
        return any(part.startswith(word) for part in _name_words(name).split())

    return any(said(word, tree) for word in words) and all(
        said(word, tree) or said(word, wood) for word in words
    )


def _source_hits(session: Session, query: str) -> list[uuid.UUID]:
    words = _compact_words(query)
    if not words:
        return []
    spaceless = _is_spaceless(query)
    index = where.index(session)
    hits = []
    for key in index.dropped_by:
        wood = index.entries[key]
        if wood.kind != "forage" or wood.row_id is None:
            continue
        if any(
            _source_match(words, spaceless, name, wood.name.get(locale) or "")
            for tree in where.named_trees(index, key)
            for locale, name in tree.name.items()
        ):
            hits.append(wood.row_id)
    return hits


def _with_sources(
    candidates: dict[str, list[tuple[str, int]]], sources: list[uuid.UUID]
) -> dict[str, list[tuple[str, int]]]:
    if not sources:
        return candidates
    scores = dict(candidates.get("forage", []))
    for row_id in sources:
        scores[str(row_id)] = max(scores.get(str(row_id), 0), SOURCE_SCORE)
    return {**candidates, "forage": sorted(scores.items(), key=lambda item: -item[1])}


def _search_indexed(
    session: Session, query: str, locale: str, per_group: int
) -> dict[str, Any] | None:
    words = _index_words(query)
    if not words:
        return None
    spaceless = _is_spaceless(query)
    q = _normalize(query)
    wanted = per_group + EXTRA_CANDIDATES
    found = name_index.search_kinds(session, words, locale, spaceless, ENTITY_KINDS, wanted)
    if found is None:
        return None
    candidates = _with_sources(_verified(found, q, locale, words), _source_hits(session, query))
    if sum(len(items) for items in candidates.values()) < TYPO_ONLY_BELOW:
        typos = name_index.search_kinds(
            session, words, locale, spaceless, ENTITY_KINDS, wanted, typos=True
        )
        for kind, hits in (typos or {}).items():
            have = {entity_id for entity_id, _ in candidates.get(kind, [])}
            candidates.setdefault(kind, []).extend(
                (hit.entity_id, TYPO_SCORE) for hit in hits if hit.entity_id not in have
            )
    ids = [uuid.UUID(entity_id) for items in candidates.values() for entity_id, _ in items]
    public_ids = (
        {
            str(entity_id)
            for entity_id in session.scalars(
                select(Entity.id).where(
                    Entity.id == any_(literal(ids, ARRAY(UUID(as_uuid=True)))),
                    public_condition(),
                )
            )
        }
        if ids
        else set()
    )
    lines = where.index(session)
    winners: list[tuple[str, list[tuple[str, int]]]] = []
    for kind in ENTITY_KINDS:
        hits = [item for item in candidates.get(kind, []) if item[0] in public_ids][:per_group]
        if hits:
            winners.append((kind, hits))
    groups: list[dict[str, Any]] = []
    if winners:
        shown = [uuid.UUID(entity_id) for _, hits in winners for entity_id, _ in hits]
        entities = list(session.scalars(select(Entity).where(Entity.id.in_(shown))))
        payloads = {
            str(entity.id): payload
            for entity, payload in zip(entities, search_payloads(session, entities), strict=True)
        }
        for kind, hits in winners:
            groups.append(
                {
                    "kind": kind,
                    "results": [
                        _search_result(payloads[entity_id], locale, lines=lines)
                        for entity_id, _ in hits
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


def _any_name_like(pattern: str, lookup: CompactLookup | None = None) -> Any:
    raw = or_(
        *(
            Entity.name[locale].astext.ilike(pattern, escape="\\")
            for locale in get_settings().locale_list
        )
    )
    found = lookup.ids if lookup else []
    if not found:
        return raw
    return or_(raw, Entity.id == any_(literal(found, ARRAY(UUID(as_uuid=True)))))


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
        query = query.where(_any_name_like(_like(q.strip()), _compact_lookup(session, q, locale)))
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


def _score(
    payload: dict[str, Any],
    q: str,
    locale: str,
    cached: CompactRow | None = None,
    looked_up: bool = False,
) -> int:
    names = [_normalize(name) for name in (payload["name"] or {}).values() if name]
    if any(n == q for n in names):
        return 100
    if any(n.startswith(q) for n in names):
        return 80
    if any(word.startswith(q) for n in names for word in n.split()):
        return 60
    if any(q in n for n in names):
        return 40
    words = _compact_words(q)
    joined = "".join(words)
    if joined and (cached or not looked_up):
        compact = cached.names if cached else [_compact(name) for name in names]
        best = 0
        for name in compact:
            if name == joined:
                return 100
            if name.startswith(joined):
                best = 80
            elif best < 40 and joined in name:
                best = 40
            elif best < 35 and len(words) > 1 and all(word in name for word in words):
                best = 35
        if best:
            return best
        if cached:
            descriptions = [cached.description]
            local = (payload["description"] or {}).get(locale)
            if locale != DEFAULT_LOCALE and local:
                descriptions.append(_compact(local))
        else:
            texts = (
                _localize(payload["description"], locale),
                _localize(payload["description"], DEFAULT_LOCALE),
            )
            descriptions = [_compact(text) for text in texts if text]
        if any(all(word in text for word in words) for text in descriptions):
            return 10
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
    typed = query
    query = plain_query(typed)
    q = _normalize(query)
    if q and not _number_filter(q):
        indexed = _search_indexed(session, query, locale, per_group)
        if indexed is not None:
            return {**indexed, "query": typed}
    groups: list[dict[str, Any]] = []
    matched_by: dict[str, str] = {}
    if q:
        pattern = _like(query.strip())
        lookup = _compact_lookup(session, query, locale)
        by_number = _number_filter(q)
        lines = where.index(session)
        sources = [] if by_number else _source_hits(session, query)
        in_name = _any_name_like(pattern, lookup)
        by_name = or_(
            in_name,
            Entity.description[locale].astext.ilike(pattern, escape="\\"),
            Entity.description[DEFAULT_LOCALE].astext.ilike(pattern, escape="\\"),
            Entity.id.in_(sources),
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
        cached = lookup.rows
        ranked: dict[str, list[tuple[Any, int]]] = {}
        for entity_id, kind, name, description, exact, prefix in rows:
            if exact and by_number:
                matched_by[entity_id] = by_number[2]
                score = NUMBER_EXACT_SCORE
            else:
                score = _score(
                    {"name": name, "description": description},
                    q,
                    locale,
                    cached.get(entity_id),
                    True,
                )
                if entity_id in sources:
                    score = max(score, SOURCE_SCORE)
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
                        _search_result(payloads[i], locale, matched_by.get(i), lines)
                        for i, _ in hits
                    ],
                    "best": hits[0][1],
                }
            )
        groups.sort(key=lambda g: -g["best"])
    return {
        "query": typed,
        "locale": locale,
        "total": sum(len(g["results"]) for g in groups),
        "groups": [{"kind": g["kind"], "results": g["results"]} for g in groups],
    }


def _localized_line(line: dict[str, Any], locale: str) -> dict[str, Any]:
    return {
        key: [_localize(name, locale) for name in value] if isinstance(value, list) else value
        for key, value in line.items()
    }


def _search_result(
    payload: dict[str, Any],
    locale: str,
    matched_by: str | None = None,
    lines: where.Index | None = None,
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
    if lines:
        result.update(_localized_line(where.search_line(lines, payload["id"]), locale))
    return result


INDEX_DESCRIPTION_ROOM = 90


INDEX_EXTRAS = ("icon", "category", "biome", "output", "sectionSlug")


@dataclass
class _SearchIndex:
    version: tuple[Any, ...]
    rows: list[dict[str, Any]]
    entries: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    bodies: dict[str, bytes] = field(default_factory=dict)
    names_body: bytes | None = None


_search_index: _SearchIndex | None = None
_indexing = threading.Lock()


def _index_version(session: Session) -> tuple[Any, ...]:
    return tuple(
        session.execute(
            select(
                func.count(Entity.id),
                func.max(Entity.updated_at),
                func.sum(func.extract("epoch", Entity.updated_at)),
                select(func.count(Dataset.key)).scalar_subquery(),
                select(func.max(Dataset.updated_at)).scalar_subquery(),
            )
        ).one()
    )


def _index_rows(session: Session) -> list[dict[str, Any]]:
    entities = list(
        session.scalars(
            select(Entity).where(public_condition()).order_by(Entity.kind, Entity.catalog_no)
        )
    )
    lines = where.index(session)
    return [
        {
            "id": payload["id"],
            "kind": payload["kind"],
            "slug": payload["slug"],
            "name": payload["name"],
            "catalogNo": payload["catalogNo"],
            "description": payload["description"],
            "extras": {key: payload[key] for key in INDEX_EXTRAS if payload.get(key)},
            "line": where.search_line(lines, payload["id"]),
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
        entry.update(_localized_line(row["line"], locale))
        if locale != DEFAULT_LOCALE and row["line"].get("from"):
            entry["fromAlt"] = _localized_line(row["line"], DEFAULT_LOCALE)["from"]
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


def _own_names(names: dict[str, str]) -> dict[str, str]:
    english = names.get(DEFAULT_LOCALE)
    return {
        code: text
        for code, text in names.items()
        if text and (code == DEFAULT_LOCALE or text != english)
    }


def name_index_body(session: Session) -> bytes:
    index = _current_index(session)
    if index.names_body is None:
        compact = [
            [row["kind"], row["slug"], _own_names(row["name"])]
            for row in index.rows
            if row["kind"] != COMMUNITY_PAGE
        ]
        index.names_body = json.dumps(
            compact, ensure_ascii=False, allow_nan=False, separators=(",", ":")
        ).encode()
    return index.names_body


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
