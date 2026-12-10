import hashlib
import math
import re
import threading
import unicodedata
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.kinds import entity_path
from app.models import Dataset, Entity
from app.serialize import is_ref, public_condition, public_payloads
from app.services import datatables

DEFAULT_LOCALE = "eng"
QUESTION_MAX = 300
CHUNK_TEXT = 700
MAX_CHUNKS = 6
PER_PATH = 2
KEEP_SHARE = 0.35
TABLE_ROWS = 600
LOCALES_KEPT = 6
SKIPPED_TABLES = {"icons"}
SKIPPED_FIELDS = {
    "id",
    "slug",
    "kind",
    "name",
    "description",
    "visibility",
    "icon",
    "gameId",
    "notes",
}
WORD = re.compile(r"[^\W_]+")
SPACELESS = re.compile(r"[฀-๿぀-ヿ㐀-鿿가-힯]")
HEADING = re.compile(r"^#{1,4}\s+(.*)$", re.MULTILINE)
MARKUP = re.compile(r"!\[[^\]]*\]\([^)]*\)|\[([^\]]*)\]\([^)]*\)|[*_`>#|]+")
STOPWORDS = frozenset(
    "a an and are at be can do does for from get have how i in is it me my of on or the there "
    "this to what when where which who why with you your find much many".split()
)


@dataclass(frozen=True)
class Chunk:
    kind: str
    title: str
    path: str
    text: str


@dataclass
class Corpus:
    chunks: list[Chunk]
    titles: dict[str, set[int]]
    bodies: dict[str, set[int]]
    names: dict[str, set[int]]
    long_titles: list[str] = field(default_factory=list)


@dataclass
class _Source:
    version: str
    payloads: list[dict[str, Any]]
    tables: list[datatables.Table]
    loose: dict[str, Any]
    corpora: "OrderedDict[str, Corpus]" = field(default_factory=OrderedDict)


_source: _Source | None = None
_building = threading.Lock()


def fold(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(char for char in decomposed if not unicodedata.combining(char)).casefold()


def words(text: str) -> list[str]:
    return WORD.findall(fold(text))


def tokens(text: str) -> list[str]:
    out: list[str] = []
    for word in words(text):
        if SPACELESS.search(word):
            if len(word) <= 4:
                out.append(word)
            out.extend(word[at : at + 2] for at in range(len(word) - 1))
        elif len(word) >= 2 and word not in STOPWORDS:
            out.append(word)
    return out


def phrase(text: str) -> str:
    return " ".join(words(text))


def content_version(session: Session) -> str:
    entities = session.execute(
        select(
            func.count(Entity.id),
            func.max(Entity.updated_at),
            func.sum(func.extract("epoch", Entity.updated_at)),
        )
    ).one()
    datasets = session.execute(
        select(
            func.count(Dataset.key),
            func.max(Dataset.updated_at),
            func.sum(func.extract("epoch", Dataset.updated_at)),
        )
    ).one()
    stamp = repr((tuple(entities), tuple(datasets))).encode()
    return hashlib.sha256(stamp).hexdigest()[:16]


def _localize(value: Any, locale: str) -> str:
    if isinstance(value, str):
        return value
    if not isinstance(value, dict) or not value:
        return ""
    text = value.get(locale) or value.get(DEFAULT_LOCALE) or next(iter(value.values()), "")
    return text if isinstance(text, str) else ""


def _is_localized(value: Any) -> bool:
    return (
        isinstance(value, dict)
        and bool(value)
        and all(isinstance(key, str) and len(key) == 3 for key in value)
        and all(isinstance(item, str) for item in value.values())
    )


def _plain(markdown: str) -> str:
    return " ".join(MARKUP.sub(lambda found: found.group(1) or " ", markdown).split())


def _clip(text: str, room: int = CHUNK_TEXT) -> str:
    text = " ".join(text.split())
    return text if len(text) <= room else text[: room - 1].rstrip() + "…"


def _flat(value: Any, locale: str, names: dict[str, dict[str, str]], depth: int = 0) -> str:
    if value is None or isinstance(value, bool) or depth > 4:
        return ""
    if isinstance(value, int | float):
        return f"{value:g}" if isinstance(value, float) else str(value)
    if isinstance(value, str):
        return value if len(value) <= 120 and not value.startswith("http") else ""
    if _is_localized(value):
        return _localize(value, locale)
    if is_ref(value):
        return _localize(names.get(value["id"]), locale)
    if isinstance(value, list):
        parts = [_flat(item, locale, names, depth + 1) for item in value[:24]]
        return ", ".join(part for part in parts if part)
    if isinstance(value, dict):
        if "ref" in value and isinstance(value.get("name"), dict):
            return _localize(value["name"], locale)
        if isinstance(value.get("value"), str | int | float | dict | list):
            return _flat(value["value"], locale, names, depth + 1)
        parts = []
        for key, item in value.items():
            if key in ("icon", "full", "id", "ref", "source", "provenance"):
                continue
            text = _flat(item, locale, names, depth + 1)
            if text:
                parts.append(f"{key} {text}")
        return "; ".join(parts)
    return ""


def _entity_chunks(
    payload: dict[str, Any], locale: str, names: dict[str, dict[str, str]]
) -> list[tuple[Chunk, list[str]]]:
    name = _localize(payload.get("name"), locale)
    english = _localize(payload.get("name"), DEFAULT_LOCALE)
    if not name or not payload.get("slug"):
        return []
    path = entity_path(payload["kind"], payload["slug"], payload)
    known = [name, english] if english and english != name else [name]
    description = " ".join(_localize(payload.get("description"), locale).split())
    if payload["kind"] in ("guide", "page"):
        body = _localize(payload.get("notes"), locale)
        found = [(Chunk("guide", name, path, _clip(description or name)), known)]
        starts = [(match.start(), match.end(), match.group(1)) for match in HEADING.finditer(body)]
        for at, (_start, end, heading) in enumerate(starts[:40]):
            until = starts[at + 1][0] if at + 1 < len(starts) else len(body)
            text = _plain(body[end:until])
            title = f"{name}: {_plain(heading)}"
            if len(text) >= 40:
                found.append((Chunk("guide", title, path, _clip(text)), [title]))
        return found
    facts = []
    for key, value in payload.items():
        if key in SKIPPED_FIELDS or key in ("catalogNo", "community", "addedInPatch"):
            continue
        text = _flat(value, locale, names)
        if text:
            facts.append(f"{key}: {text}")
    text = ". ".join(part for part in (description, "; ".join(facts)) if part)
    return [(Chunk(payload["kind"], name, path, _clip(text or name)), known)]


def _table_chunks(table: datatables.Table, locale: str) -> list[tuple[Chunk, list[str]]]:
    if table.key in SKIPPED_TABLES:
        return []
    title = _localize(table.data.get("title"), locale) or table.key
    path = f"/data/{table.key}"
    found = [
        (
            Chunk("table", title, path, _clip(_localize(table.data.get("intro"), locale) or title)),
            [title],
        )
    ]
    taken = 0
    for section in table.data.get("sections") or []:
        labels = {
            column.get("key"): _localize(column.get("label"), locale)
            for column in section.get("columns") or []
            if isinstance(column, dict)
        }
        heading = _localize(section.get("title"), locale)
        for row in section.get("rows") or []:
            if taken >= TABLE_ROWS or not isinstance(row, dict):
                break
            cells = []
            lead = ""
            for key, value in row.items():
                text = _flat(value, locale, {})
                if not text:
                    continue
                if not lead and not isinstance(value, int | float):
                    lead = text
                cells.append(f"{labels.get(key) or key}: {text}")
            if not cells:
                continue
            taken += 1
            row_title = f"{title}: {lead}" if lead else title
            prefix = f"{heading}. " if heading else ""
            found.append(
                (
                    Chunk("table", _clip(row_title, 120), path, _clip(prefix + "; ".join(cells))),
                    [lead],
                )
            )
    return found


def _loose_chunks(loose: dict[str, Any], locale: str) -> list[tuple[Chunk, list[str]]]:
    found: list[tuple[Chunk, list[str]]] = []
    for item in loose.get("news") or []:
        if not isinstance(item, dict) or not item.get("id"):
            continue
        title = _localize(item.get("title"), locale)
        summary = _localize(item.get("summary"), locale)
        if not title:
            continue
        tags = ", ".join(tag for tag in item.get("tags") or [] if isinstance(tag, str))
        text = f"{item.get('date') or ''}. {summary} {tags}"
        found.append((Chunk("news", title, f"/news/{item['id']}", _clip(text)), [title]))
    calendar = loose.get("calendar") or {}
    seasons = [
        f"{entry.get('season')}: {str(entry.get('start'))[:10]} to {str(entry.get('end'))[:10]}"
        for entry in calendar.get("seasons") or []
        if isinstance(entry, dict)
    ]
    if seasons:
        found.append(
            (
                Chunk(
                    "calendar",
                    "Season calendar",
                    "/calendar",
                    _clip("Seasons: " + "; ".join(seasons)),
                ),
                ["season calendar"],
            )
        )
    for period in (calendar.get("market") or [])[-6:]:
        if not isinstance(period, dict):
            continue
        groups = [
            " + ".join(_localize(crop, locale) for crop in group.get("crops") or [])
            for group in period.get("groups") or []
            if isinstance(group, dict)
        ]
        span = f"{str(period.get('start'))[:10]} to {str(period.get('end'))[:10]}"
        found.append(
            (
                Chunk(
                    "calendar",
                    f"Greenmarket wanted crops {span}",
                    "/calendar",
                    _clip(f"{span}: " + "; ".join(groups)),
                ),
                ["greenmarket wanted crops"],
            )
        )
    return found


def _build_corpus(source: _Source, locale: str) -> Corpus:
    names = {
        payload["id"]: payload["name"]
        for payload in source.payloads
        if isinstance(payload.get("name"), dict)
    }
    corpus = Corpus([], {}, {}, {})
    pairs: list[tuple[Chunk, list[str]]] = []
    for payload in source.payloads:
        pairs.extend(_entity_chunks(payload, locale, names))
    for table in source.tables:
        pairs.extend(_table_chunks(table, locale))
    pairs.extend(_loose_chunks(source.loose, locale))
    for chunk, known in pairs:
        at = len(corpus.chunks)
        corpus.chunks.append(chunk)
        for token in set(tokens(chunk.title)) | {t for name in known for t in tokens(name)}:
            corpus.titles.setdefault(token, set()).add(at)
        for token in set(tokens(chunk.text)):
            corpus.bodies.setdefault(token, set()).add(at)
        for name in known:
            key = phrase(name)
            if len(key) >= 3:
                corpus.names.setdefault(key, set()).add(at)
    corpus.long_titles = [token for token in corpus.titles if len(token) >= 5]
    return corpus


def _load(session: Session, version: str) -> _Source:
    entities = list(
        session.scalars(
            select(Entity).where(public_condition()).order_by(Entity.kind, Entity.catalog_no)
        )
    )
    payloads = public_payloads(session, entities)
    loose = {
        row.key: row.data
        for row in session.scalars(select(Dataset).where(Dataset.key.in_(("news", "calendar"))))
    }
    return _Source(version, payloads, list(datatables.tables(session)), loose)


def corpus_for(session: Session, locale: str) -> Corpus:
    global _source
    version = content_version(session)
    with _building:
        if _source is None or _source.version != version:
            _source = _load(session, version)
        found = _source.corpora.get(locale)
        if found is None:
            found = _source.corpora[locale] = _build_corpus(_source, locale)
            while len(_source.corpora) > LOCALES_KEPT:
                _source.corpora.popitem(last=False)
        else:
            _source.corpora.move_to_end(locale)
        return found


def _one_edit(a: str, b: str) -> bool:
    if abs(len(a) - len(b)) > 1 or a == b:
        return a == b
    if len(a) > len(b):
        a, b = b, a
    at = 0
    while at < len(a) and a[at] == b[at]:
        at += 1
    if len(a) == len(b):
        return a[at + 1 :] == b[at + 1 :] or (
            at + 1 < len(a)
            and a[at] == b[at + 1]
            and a[at + 1] == b[at]
            and a[at + 2 :] == b[at + 2 :]
        )
    return a[at:] == b[at + 1 :]


def _contains(haystack: str, needle: str) -> bool:
    if SPACELESS.search(needle):
        return needle in haystack
    return f" {needle} " in f" {haystack} "


def search(corpus: Corpus, question: str, limit: int = MAX_CHUNKS) -> list[tuple[Chunk, float]]:
    asked = list(dict.fromkeys(tokens(question[:QUESTION_MAX])))
    if not asked:
        return []
    total = max(len(corpus.chunks), 1)
    few = max(3, total // 50)
    scores: dict[int, float] = {}
    strong: set[int] = set()
    body_hits: dict[int, int] = {}

    def weight(token: str) -> float:
        seen = len(corpus.titles.get(token, ())) + len(corpus.bodies.get(token, ()))
        return math.log(1 + total / (1 + seen))

    for token in asked:
        in_titles = corpus.titles.get(token)
        in_bodies = corpus.bodies.get(token)
        factor = 1.0
        if not in_titles and not in_bodies and len(token) >= 5 and not SPACELESS.search(token):
            near = [other for other in corpus.long_titles if _one_edit(token, other)]
            if near:
                in_titles = set().union(*(corpus.titles[other] for other in near))
                factor = 0.7
                token = near[0]
        gain = weight(token) * factor
        distinctive = len(in_titles or ()) <= few
        for at in in_titles or ():
            scores[at] = scores.get(at, 0.0) + 4 * gain
            if distinctive:
                strong.add(at)
        for at in in_bodies or ():
            scores[at] = scores.get(at, 0.0) + gain
            body_hits[at] = body_hits.get(at, 0) + 1
    spoken = phrase(question[:QUESTION_MAX])
    for name, places in corpus.names.items():
        if len(name) <= len(spoken) and _contains(spoken, name):
            bonus = 6.0 + 2 * len(name.split()) + (2 if SPACELESS.search(name) else 0)
            for at in places:
                scores[at] = scores.get(at, 0.0) + bonus
                strong.add(at)
    relevant = {
        at: score for at, score in scores.items() if at in strong or body_hits.get(at, 0) >= 2
    }
    if not relevant:
        return []
    ranked = sorted(relevant.items(), key=lambda pair: (-pair[1], pair[0]))
    best = ranked[0][1]
    picked: list[tuple[Chunk, float]] = []
    per_path: dict[str, int] = {}
    for at, score in ranked:
        if score < best * KEEP_SHARE or len(picked) >= limit:
            break
        chunk = corpus.chunks[at]
        if per_path.get(chunk.path, 0) >= PER_PATH:
            continue
        per_path[chunk.path] = per_path.get(chunk.path, 0) + 1
        picked.append((chunk, round(score, 2)))
    return picked


def retrieve(
    session: Session, question: str, locale: str, limit: int = MAX_CHUNKS
) -> list[tuple[Chunk, float]]:
    return search(corpus_for(session, locale), question, limit)


def chunk_payload(chunk: Chunk, score: float) -> dict[str, Any]:
    return {
        "kind": chunk.kind,
        "title": chunk.title,
        "path": chunk.path,
        "text": chunk.text,
        "score": score,
    }
