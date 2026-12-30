import hashlib
import json
import math
import re
import threading
import unicodedata
from collections import OrderedDict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.kinds import site_path
from app.models import Dataset, Entity
from app.serialize import is_ref, public_condition, public_payloads
from app.services import datatables, where

SHARED = json.loads((Path(__file__).parent.parent / "ask_labels.json").read_text(encoding="utf-8"))
DATES: dict[str, list[str]] = SHARED["dates"]
TOOLS: list[dict[str, Any]] = json.loads(
    (Path(__file__).parent.parent / "ask_tools.json").read_text(encoding="utf-8")
)
HELLO: dict[str, str] = SHARED["hello"]
DEFAULT_LOCALE = "eng"
USED_IN_SHOWN = 12
SEARCH_VERSION = 3
GUIDE_PASSAGES = 60
PASSAGE_MIN = 40
TABLE_RULE = re.compile(r"^[\s|:-]+$")
SENTENCE_END = re.compile(r"(?<=[.!?。！？])\s+")
QUESTION_MAX = 300
CHUNK_TEXT = 700
MAX_CHUNKS = 6
PER_PATH = 2
KEEP_SHARE = 0.35
TABLE_ROWS = 600
LOCALES_KEPT = 6
SKIPPED_TABLES = {"icons"}
SKIPPED_FIELDS = {
    "map",
    "mapUp",
    "spots",
    "id",
    "slug",
    "kind",
    "name",
    "description",
    "visibility",
    "icon",
    "gameId",
    "notes",
    "classKey",
    "slot",
    "subType",
    "leafType",
    "colors",
    "materials",
    "styles",
    "sizeTag",
    "footprint",
    "giftProfile",
    "likedTags",
    "dislikedTags",
}
UNNAMED_ISLETS = "Starsea islets, which ones is not known yet"
TABLE_CELLS_HIDDEN = {"image", "image2x", "status"}
WORD = re.compile(r"[^\W_]+")
PLAIN_WORD = re.compile(r"[a-z]+")
SPACELESS = re.compile(r"[฀-๿぀-ヿ㐀-鿿가-힯]")
HEADING = re.compile(r"^#{1,4}\s+(.*)$", re.MULTILINE)
HEADING_ID = re.compile(r"\s*\{#[\w-]+\}\s*$")
MARKUP = re.compile(r"!\[[^\]]*\]\([^)]*\)|\[([^\]]*)\]\([^)]*\)|[*_`>#|]+")
STOPWORD_LIST = (
    "a an and are at be can do does for from get have how i in is it me my of on or the there "
    "this to what when where which who why with you your find much many about tell "
    "that its it's im i'm was were been would could should will just still yet really "
    "everyone anyone someone always want wants need know "
    "der die das den dem ein eine einen und ist sind wo wie was wann wer ich du mir mich mein "
    "kann man es im in zu von mit für auf hat haben finde gibt "
    "le la les un une des du de et est sont où comment quand qui que quoi je tu mon ma mes "
    "peut on il elle au aux pour avec sur dans trouver "
    "el los las uno una unos y es son dónde donde cómo como cuándo cuando quién qué que yo tú mi "
    "puedo se para con por en del al hay "
    "o os as um uma e é são onde quando quem eu meu minha posso para com em do da no na tem "
    "il lo gli i uno e è sono dove come quando chi che cosa io mio mia posso si per con su di da "
    "yang di ke dari dan itu ini apa mana kapan siapa bagaimana saya aku bisa untuk dengan ada "
    "ve bir bu ne nerede nasıl zaman kim ben için ile mi mı var "
    "và là của ở đâu khi nào ai tôi có thể cho với một cái "
    "и в на что где как когда кто я мой моя это для с по у ли не можно есть"
)
TITLE_WEIGHT = {"guide": 4.0, "news": 4.0, "calendar": 3.0, "table": 3.0, "list": 4.0, "tool": 4.0}
ENTRY_TITLE_WEIGHT = 5.0
ROW_TITLE_WEIGHT = 1.5
OWN_NAME_BONUS = 30.0
OWN_NAME_WORD = 6.0
MENTION_BONUS = 6.0
INTENT_BONUS = 20.0
INTENTS = (
    (
        (
            "bring",
            "take with",
            "take along",
            "companion",
            "companions",
            "go with me",
            "come with me",
            "who is best at",
            "who s best at",
            "who is good at",
            "best neighbor",
            "best neighbors",
            "who should i take",
        ),
        ("/neighbors#planner", "/tools/neighbor-planner", "/starsea#companions"),
    ),
)
GUIDE_TIER = ("guide", "news", "calendar", "tool")
ALIASES = {
    "quest": ("memo",),
    "mission": ("memo",),
    "food": ("dish", "meal"),
    "rarity": ("rare",),
    "colour": ("color",),
}
CHOOSING = re.compile(r"\b(which|best|choose|pick|recommend|start|starting)\b")
CHOSEN = {"planet": ("galaxy",)}
ALIAS_FACTOR = 0.6
TYPO_FACTOR = 0.7
TYPO_MIN = 5
TYPO_TITLE_MIN = 4
PHRASE_WEIGHT = 4.0
PAIR_WORD = 4


@dataclass(frozen=True)
class Chunk:
    kind: str
    title: str
    path: str
    text: str
    entry: str = ""


@dataclass(frozen=True)
class Row:
    table: str
    heading: str
    cells: tuple[tuple[str, str], ...]


@dataclass(frozen=True)
class Subject:
    chunk: Chunk
    name: str
    score: float
    runner_up: float
    rows: tuple[Row, ...]


@dataclass
class Ranked:
    picked: list[tuple[Chunk, float]]
    subject: Subject | None = None


@dataclass
class Corpus:
    chunks: list[Chunk]
    titles: dict[str, set[int]]
    bodies: dict[str, set[int]]
    names: dict[str, set[int]]
    mentions: dict[str, set[int]] = field(default_factory=dict)
    title_weight: list[float] = field(default_factory=list)
    rows: set[int] = field(default_factory=set)
    long_titles: list[str] = field(default_factory=list)
    row_facts: dict[int, Row] = field(default_factory=dict)


@dataclass
class _Source:
    version: str
    payloads: list[dict[str, Any]]
    tables: list[datatables.Table]
    loose: dict[str, Any]
    by_id: dict[str, dict[str, Any]] = field(default_factory=dict)
    names: dict[str, dict[str, str]] = field(default_factory=dict)
    origins: where.Index = field(default_factory=where.Index)
    corpora: "OrderedDict[str, Corpus]" = field(default_factory=OrderedDict)


_source: _Source | None = None
_building = threading.Lock()


def fold(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(char for char in decomposed if not unicodedata.combining(char)).casefold()


STOPWORDS = frozenset(fold(STOPWORD_LIST).split())


def words(text: str) -> list[str]:
    return WORD.findall(fold(text))


def stem(word: str) -> str:
    if len(word) < 5 or not PLAIN_WORD.fullmatch(word):
        return word
    if word.endswith("ies"):
        return word[:-3] + "y"
    if word.endswith("ing") and len(word) >= 6:
        return word[:-3]
    if word.endswith(("shes", "ches", "xes", "sses")):
        return word[:-2]
    if word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def tokens(text: str) -> list[str]:
    out: list[str] = []
    for word in words(text):
        if SPACELESS.search(word):
            if len(word) <= 4:
                out.append(word)
            out.extend(word[at : at + 2] for at in range(len(word) - 1))
        elif len(word) >= 2 and word not in STOPWORDS:
            out.append(stem(word))
    return out


def phrase(text: str) -> str:
    return " ".join(words(text))


INTENT_WORDS = frozenset(
    token for cues, _paths in INTENTS for cue in cues for token in tokens(cue)
) | frozenset(tokens("should who voyage"))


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


def day_text(value: Any, locale: str) -> str:
    day = value.get("value") if isinstance(value, dict) and "value" in value else value
    if not isinstance(day, dict):
        return ""
    month, number = day.get("month"), day.get("day")
    if not isinstance(month, int) or not isinstance(number, int) or not 1 <= month <= 12:
        return ""
    patterns = DATES.get(locale) or DATES[DEFAULT_LOCALE]
    return patterns[month - 1].replace("{day}", str(number))


def hello(locale: str) -> str:
    return HELLO.get(locale) or HELLO[DEFAULT_LOCALE]


def _plain_block(block: str) -> str:
    lines = []
    for line in block.splitlines():
        stripped = line.strip()
        if stripped.startswith("|"):
            if TABLE_RULE.match(stripped):
                continue
            cells = [cell.strip() for cell in stripped.strip("|").split("|")]
            lines.append("; ".join(cell for cell in cells if cell) + ".")
        else:
            lines.append(stripped)
    return _plain("\n".join(lines))


def _passages(markdown: str, room: int = CHUNK_TEXT) -> list[str]:
    pieces: list[str] = []
    for block in re.split(r"\n\s*\n", markdown):
        text = _plain_block(block)
        while len(text) > room:
            cut = max(
                (found.start() for found in SENTENCE_END.finditer(text[:room])), default=0
            ) or (text.rfind(" ", 0, room) if " " in text[:room] else room)
            pieces.append(text[:cut].strip())
            text = text[cut:].strip()
        if text:
            pieces.append(text)
    packed: list[str] = []
    for piece in pieces:
        if packed and len(packed[-1]) + 1 + len(piece) <= room:
            packed[-1] = f"{packed[-1]} {piece}"
        else:
            packed.append(piece)
    return packed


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
        if isinstance(value.get("name"), dict) and ("ref" in value or set(value) == {"name"}):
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
    path = site_path(payload["kind"], payload["slug"], payload)
    known = [name, english] if english and english != name else [name]
    description = " ".join(_localize(payload.get("description"), locale).split())
    if payload["kind"] in ("guide", "page"):
        body = _localize(payload.get("notes"), locale)
        lead = Chunk("guide", name, path, _clip(description or name), payload["id"])
        found = [(lead, known)]
        starts = [(match.start(), match.end(), match.group(1)) for match in HEADING.finditer(body)]
        sections = [(name, body[: starts[0][0]] if starts else body)]
        for at, (_start, end, heading) in enumerate(starts):
            until = starts[at + 1][0] if at + 1 < len(starts) else len(body)
            sections.append((f"{name}: {_plain(HEADING_ID.sub('', heading))}", body[end:until]))
        for title, section in sections:
            for text in _passages(section):
                if len(text) >= PASSAGE_MIN and len(found) <= GUIDE_PASSAGES:
                    found.append((Chunk("guide", title, path, text), [title]))
        return found
    facts = []
    for key, value in payload.items():
        if key in SKIPPED_FIELDS or key in ("catalogNo", "community", "addedInPatch"):
            continue
        text = day_text(value, locale) if key == "birthday" else _flat(value, locale, names)
        if text:
            facts.append(f"{key}: {text}")
    text = ". ".join(part for part in (description, "; ".join(facts)) if part)
    return [(Chunk(payload["kind"], name, path, _clip(text or name), payload["id"]), known)]


def _table_chunks(
    table: datatables.Table, locale: str, facts: dict[Chunk, Row]
) -> list[tuple[Chunk, list[str]]]:
    if table.key in SKIPPED_TABLES:
        return []
    title = _localize(table.data.get("title"), locale) or table.key
    path = datatables.table_path(table.key)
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
            pairs = []
            lead = ""
            lead_named = False
            for key, value in row.items():
                if key in TABLE_CELLS_HIDDEN:
                    continue
                text = _flat(value, locale, {})
                if not text:
                    continue
                named = isinstance(value, list) and any(
                    isinstance(item, dict) and "name" in item for item in value
                )
                if named and not lead_named:
                    lead, lead_named = text, True
                elif not lead and not isinstance(value, int | float) and len(text) <= 60:
                    lead = text
                cells.append(f"{labels.get(key) or key}: {text}")
                pairs.append((key, labels.get(key) or key, text))
            if not cells:
                continue
            taken += 1
            row_title = f"{title}: {lead}" if lead else title
            prefix = f"{heading}. " if heading else ""
            chunk = Chunk("table", _clip(row_title, 120), path, _clip(prefix + "; ".join(cells)))
            order = {key: at for at, key in enumerate(labels)}
            pairs.sort(key=lambda cell: order.get(cell[0], len(order)))
            facts[chunk] = Row(title, heading, tuple((label, text) for _key, label, text in pairs))
            found.append((chunk, [lead]))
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


def _tool_chunks(locale: str) -> list[tuple[Chunk, list[str]]]:
    found: list[tuple[Chunk, list[str]]] = []
    for tool in TOOLS:
        title = _localize(tool["title"], locale)
        text = f"{_localize(tool['body'], locale)} {tool['words']}"
        found.append((Chunk("tool", title, tool["path"], _clip(text)), [title, *tool["aliases"]]))
    return found


def _list_chunks(payloads: list[dict[str, Any]], locale: str) -> list[tuple[Chunk, list[str]]]:
    from app.services import catalog

    return [
        (Chunk("list", title, path, _clip(text)), [])
        for title, path, text in catalog.passages(payloads, locale)
    ]


def _met_on(payloads: list[dict[str, Any]], locale: str) -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    for payload in payloads:
        neighbor = payload.get("neighbor")
        if payload.get("kind") != "islet" or not is_ref(neighbor):
            continue
        name = _localize(payload.get("name"), locale)
        if name:
            found.setdefault(neighbor["id"], []).append(name)
    return found


def _grown(index: where.Index, key: str, locale: str) -> dict[str, list[str]]:
    facts: dict[str, list[str]] = {}
    if sources := index.dropped_by.get(key):
        facts["droppedBy"] = [
            _localize(drop.source_name, locale) + (f" {drop.chance:g}%" if drop.chance else "")
            for drop in sources
        ]
    places = [
        f"{_localize(place.islet.name, locale)} ({_localize(place.zone_title, locale)})"
        for place in where.places_of(index, key)
    ]
    if key in index.drops or where.tree_keys(index, key):
        planets = [_localize(planet.name, locale) for planet in where.planets_of(index, key)]
        unnamed = [UNNAMED_ISLETS] if where.on_unnamed_islets(index, key) else []
        facts["growsOn"] = [*places, *planets, *unnamed]
    else:
        facts["foundOnIslets"] = places
    return {name: values for name, values in facts.items() if values}


def _uses(payloads: list[dict[str, Any]], locale: str) -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    for payload in payloads:
        if payload.get("kind") != "recipe":
            continue
        name = _localize(payload.get("name"), locale)
        for material in payload.get("materials") or []:
            item = material.get("item") if isinstance(material, dict) else None
            if not name or not isinstance(item, dict) or not item.get("id"):
                continue
            qty = material.get("qty")
            found.setdefault(item["id"], []).append(f"{name} ×{qty}" if qty else name)
    return {key: sorted(set(uses))[:USED_IN_SHOWN] for key, uses in found.items()}


def _build_corpus(source: _Source, locale: str) -> Corpus:
    names = source.names
    corpus = Corpus([], {}, {}, {})
    pairs: list[tuple[Chunk, list[str]]] = []
    used_in = _uses(source.payloads, locale)
    met_on = _met_on(source.payloads, locale)
    for payload in source.payloads:
        lead: dict[str, Any] = {}
        if payload.get("kind") in ("forage", "crop"):
            lead.update(_grown(source.origins, payload["id"], locale))
        if uses := used_in.get(payload.get("id")):
            lead["usedIn"] = uses
        if islets := met_on.get(payload.get("id")):
            lead["meetOnStarseaIslet"] = islets
        pairs.extend(_entity_chunks({**lead, **payload} if lead else payload, locale, names))
    facts: dict[Chunk, Row] = {}
    for table in source.tables:
        pairs.extend(_table_chunks(table, locale, facts))
    pairs.extend(_loose_chunks(source.loose, locale))
    pairs.extend(_list_chunks(source.payloads, locale))
    pairs.extend(_tool_chunks(locale))
    tables_seen: set[str] = set()
    for chunk, known in pairs:
        at = len(corpus.chunks)
        corpus.chunks.append(chunk)
        is_row = chunk.kind == "table" and chunk.path in tables_seen
        if chunk.kind == "table":
            tables_seen.add(chunk.path)
        if is_row:
            corpus.rows.add(at)
            corpus.title_weight.append(ROW_TITLE_WEIGHT)
            if chunk in facts:
                corpus.row_facts[at] = facts[chunk]
        else:
            corpus.title_weight.append(TITLE_WEIGHT.get(chunk.kind, ENTRY_TITLE_WEIGHT))
        for token in set(tokens(chunk.title)) | {t for name in known for t in tokens(name)}:
            corpus.titles.setdefault(token, set()).add(at)
        for token in set(tokens(chunk.text)):
            corpus.bodies.setdefault(token, set()).add(at)
        for name in known:
            key = phrase(name)
            if len(key) >= 3 and tokens(name):
                (corpus.mentions if is_row else corpus.names).setdefault(key, set()).add(at)
    corpus.long_titles = [token for token in corpus.titles if len(token) >= TYPO_TITLE_MIN]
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
    by_id = {payload["id"]: payload for payload in payloads}
    names = {
        payload["id"]: payload["name"]
        for payload in payloads
        if isinstance(payload.get("name"), dict)
    }
    tables = list(datatables.tables(session))
    return _Source(version, payloads, tables, loose, by_id, names, where.index(session))


def entry(session: Session, entry_id: str) -> dict[str, Any] | None:
    corpus_for(session, DEFAULT_LOCALE)
    return _source.by_id.get(entry_id) if _source else None


def site_facts(session: Session, locale: str) -> Chunk | None:
    corpus = corpus_for(session, locale)
    return next(
        (chunk for chunk in corpus.chunks if chunk.kind == "list" and chunk.path == "/"), None
    )


def entries(session: Session) -> list[dict[str, Any]]:
    corpus_for(session, DEFAULT_LOCALE)
    return list(_source.by_id.values()) if _source else []


def entry_name(session: Session, entry_id: str, locale: str) -> str:
    found = entry(session, entry_id)
    return _localize(found.get("name"), locale) if found else ""


def flat(session: Session, value: Any, locale: str) -> str:
    corpus_for(session, DEFAULT_LOCALE)
    return _flat(value, locale, _source.names if _source else {})


def localize(value: Any, locale: str) -> str:
    return _localize(value, locale)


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
    return rank(corpus, question, limit).picked


def _subject(
    corpus: Corpus,
    matched: dict[str, set[int]],
    ranked: list[tuple[int, float]],
) -> Subject | None:
    if not matched or not ranked:
        return None
    headings = {
        name
        for name, places in matched.items()
        if all(corpus.chunks[at].kind == "table" and at not in corpus.rows for at in places)
    }
    aside: set[int] = set()
    if headings and len(headings) < len(matched):
        aside = set().union(*(matched[name] for name in headings))
        matched = {name: places for name, places in matched.items() if name not in headings}
        ranked = [pair for pair in ranked if pair[0] not in aside]
    if not ranked:
        return None
    name = max(matched, key=len)
    if any(not _contains(name, other) for other in matched):
        return None
    scores = dict(ranked)
    places = sorted(matched[name], key=lambda at: -scores.get(at, 0.0))
    at = places[0]
    if ranked[0][0] != at:
        return None
    if len(places) > 1 and scores.get(places[1], 0.0) >= scores[at]:
        return None
    shadowed = set().union(*matched.values())
    others = [
        score
        for other, score in ranked
        if other not in shadowed
        and (
            corpus.chunks[other].kind in GUIDE_TIER
            or not _contains(phrase(corpus.chunks[other].title), name)
        )
    ]
    rows = tuple(
        corpus.row_facts[row]
        for row in sorted(corpus.mentions.get(name, ()))
        if row in corpus.row_facts
    )
    return Subject(corpus.chunks[at], name, ranked[0][1], max(others, default=0.0), rows)


def _asked(question: str) -> dict[str, tuple[str, float]]:
    said = list(dict.fromkeys(tokens(question)))
    asked = {token: (token, 1.0) for token in said}
    choosing = CHOOSING.search(fold(question)) is not None
    for token in said:
        extra = ALIASES.get(token, ()) + (CHOSEN.get(token, ()) if choosing else ())
        for alias in extra:
            asked.setdefault(alias, (token, ALIAS_FACTOR))
    return asked


def _near(corpus: Corpus, token: str) -> list[str]:
    return [
        other
        for other in corpus.long_titles
        if _one_edit(token, other)
        or (len(other) > len(token) and _one_edit(token, other[: len(token)]))
    ]


def _pairs(question: str) -> list[str]:
    said = [word for word in words(question) if word not in STOPWORDS and len(word) >= PAIR_WORD]
    return list(dict.fromkeys(f"{a} {b}" for a, b in zip(said, said[1:], strict=False)))


def rank(corpus: Corpus, question: str, limit: int = MAX_CHUNKS) -> Ranked:
    question = question[:QUESTION_MAX]
    asked_with = _asked(question)
    asked = [token for token, (source, _factor) in asked_with.items() if source == token]
    if not asked:
        return Ranked([])
    total = max(len(corpus.chunks), 1)
    few = max(3, total // 50)
    scores: dict[int, float] = {}
    strong: set[int] = set()
    body_hits: dict[int, int] = {}

    def weight(in_titles: set[int] | None, in_bodies: set[int] | None) -> float:
        seen = len((in_titles or set()) | (in_bodies or set()))
        return math.log(1 + (total - seen + 0.5) / (seen + 0.5))

    answered: dict[int, set[str]] = {}
    topical: dict[int, int] = {}
    gains: dict[str, float] = {}
    for token, (source, factor) in asked_with.items():
        in_titles = corpus.titles.get(token)
        in_bodies = corpus.bodies.get(token)
        if (
            not in_titles
            and not in_bodies
            and len(token) >= TYPO_MIN
            and not SPACELESS.search(token)
        ):
            near = _near(corpus, token)
            if near:
                in_titles = set().union(*(corpus.titles[other] for other in near))
                factor = TYPO_FACTOR
        gain = weight(in_titles, in_bodies) * factor
        gains[token] = gain
        for at in (in_titles or set()) | (in_bodies or set()):
            answered.setdefault(at, set()).add(source)
            if token not in INTENT_WORDS:
                topical[at] = topical.get(at, 0) + 1
        distinctive = len(in_titles or ()) <= few
        for at in in_titles or ():
            scores[at] = scores.get(at, 0.0) + corpus.title_weight[at] * gain
            if distinctive and at not in corpus.rows:
                strong.add(at)
        for at in in_bodies or ():
            scores[at] = scores.get(at, 0.0) + gain
            body_hits[at] = body_hits.get(at, 0) + 1
    pairs = _pairs(question)
    if pairs:
        holding: dict[str, list[int]] = {pair: [] for pair in pairs}
        for at in scores:
            text = phrase(f"{corpus.chunks[at].title} {corpus.chunks[at].text}")
            for pair in pairs:
                if _contains(text, pair):
                    holding[pair].append(at)
        for pair, places in holding.items():
            if len(places) > few:
                continue
            first, second = (stem(word) for word in pair.split())
            bonus_gain = PHRASE_WEIGHT * (gains.get(first, 0.0) + gains.get(second, 0.0))
            for at in places:
                scores[at] += bonus_gain
                strong.add(at)
    spoken = phrase(question)
    for cues, paths in INTENTS:
        if any(_contains(spoken, cue) for cue in cues):
            for at, chunk in enumerate(corpus.chunks):
                if chunk.path in paths and topical.get(at, 0) > 0:
                    scores[at] = scores.get(at, 0.0) + INTENT_BONUS
                    strong.add(at)
    named: set[int] = set()
    bonus: dict[int, float] = {}
    matched: dict[str, set[int]] = {}
    for name, places in corpus.names.items():
        if len(name) <= len(spoken) and _contains(spoken, name):
            matched[name] = places
            extra = OWN_NAME_WORD * (len(name.split()) - 1) + (4 if SPACELESS.search(name) else 0)
            for at in places:
                scores.setdefault(at, 0.0)
                bonus[at] = max(bonus.get(at, 0.0), OWN_NAME_BONUS + extra)
                strong.add(at)
                named.add(at)
    mentioned: set[int] = set()
    for name, places in corpus.mentions.items():
        if len(name) <= len(spoken) and _contains(spoken, name):
            for at in places:
                scores[at] = scores.get(at, 0.0) + MENTION_BONUS
                strong.add(at)
                mentioned.add(at)
    relevant = {
        at: score for at, score in scores.items() if at in strong or body_hits.get(at, 0) >= 2
    }
    if not relevant:
        return Ranked([])
    if not named and not SPACELESS.search(spoken):
        most = max(len(answered.get(at, ())) for at in relevant)
        if most * 2 < len(asked):
            return Ranked([])
    best = max(relevant.values())
    kept = [
        (at, score + bonus.get(at, 0.0))
        for at, score in relevant.items()
        if at in named or score >= best * KEEP_SHARE
    ]

    def tier(at: int) -> int:
        if not named:
            return 0
        if at in named:
            return 0
        if corpus.chunks[at].kind in GUIDE_TIER:
            return 1
        return 2 if at in mentioned else 3

    ranked = sorted(kept, key=lambda pair: (tier(pair[0]), -pair[1], pair[0]))
    picked: list[tuple[Chunk, float]] = []
    per_path: dict[str, int] = {}
    for at, score in ranked:
        if len(picked) >= limit:
            break
        chunk = corpus.chunks[at]
        if per_path.get(chunk.path, 0) >= PER_PATH:
            continue
        per_path[chunk.path] = per_path.get(chunk.path, 0) + 1
        picked.append((chunk, round(score, 2)))
    return Ranked(picked, _subject(corpus, matched, ranked))


def retrieve(
    session: Session, question: str, locale: str, limit: int = MAX_CHUNKS
) -> list[tuple[Chunk, float]]:
    return search(corpus_for(session, locale), question, limit)


def ranked(session: Session, question: str, locale: str, limit: int = MAX_CHUNKS) -> Ranked:
    return rank(corpus_for(session, locale), question, limit)


def chunk_payload(chunk: Chunk, score: float) -> dict[str, Any]:
    return {
        "kind": chunk.kind,
        "title": chunk.title,
        "path": chunk.path,
        "text": chunk.text,
        "score": score,
    }
