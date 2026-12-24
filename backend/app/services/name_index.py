import json
import logging
import os
import shutil
import threading
import time
import uuid
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any, NamedTuple

import tantivy
from sqlalchemy.orm import Session

from app import db as database
from app.config import get_settings

logger = logging.getLogger("miracleparade.search")

DEFAULT_LOCALE = "eng"

SCHEMA_VERSION = 3
CHECK_SECONDS = 60.0
RETRY_SECONDS = 120.0
CURRENT_FILE = "current"
META_FILE = "mp-meta.json"
GENERATION_PREFIX = "gen-"
HEAP_BYTES = 32 * 1024 * 1024
PAUSE_EVERY = 100
DUTY_CYCLE = 0.4
SEARCH_LIMIT = 150
WIDE_LIMIT = 400
MAX_GRAM_CHARS = 24
QUIET_SECONDS = 120.0
MAX_WAIT_SECONDS = 300.0
BUILD_NICE = 15


class Hit(NamedTuple):
    entity_id: str
    score: float
    blob: str
    raw: str
    description: str
    kind: str = ""


GRAM_LOCALES = ("rus", "jpn", "chs", "cht", "kor", "tha")
WEIGHT_RANGE = float(1 << 20)
TIER_DESCRIPTION = 1.0
TIER_NAMES = 9.0
TIER_JOINED = 15.0
TIER_WORD_PREFIX = 27.0
TIER_PREFIX = 81.0
TIER_EXACT = 243.0
TIER_TYPO = 3.0
DESCRIPTION_SCORE_BELOW = 2.0
REGEX_SPECIAL = set("\\.+*?()|[]{}^$#&-~")


def weight_of(catalog_no: int) -> float:
    return 1.0 - min(max(catalog_no, 0), WEIGHT_RANGE - 1) / WEIGHT_RANGE


def _schema(locales: list[str]) -> tantivy.Schema:
    builder = tantivy.SchemaBuilder()
    builder.add_text_field("id", stored=True, tokenizer_name="raw")
    builder.add_text_field("kind", stored=True, tokenizer_name="raw")
    builder.add_text_field("exact", stored=False, tokenizer_name="raw")
    builder.add_text_field("blob", stored=True, tokenizer_name="raw")
    builder.add_text_field("raw", stored=True, tokenizer_name="raw")
    builder.add_float_field("weight", stored=False, indexed=False, fast=True)
    for locale in locales:
        builder.add_text_field(
            f"n_{locale}", stored=False, tokenizer_name="default", index_option="basic"
        )
        builder.add_text_field(
            f"gn_{locale}", stored=False, tokenizer_name="gram", index_option="basic"
        )
        builder.add_text_field(
            f"d_{locale}", stored=False, tokenizer_name="default", index_option="basic"
        )
        if locale in GRAM_LOCALES:
            builder.add_text_field(
                f"g_{locale}", stored=False, tokenizer_name="gram", index_option="basic"
            )
    return builder.build()


def _register(index: tantivy.Index) -> None:
    gram = (
        tantivy.TextAnalyzerBuilder(
            tantivy.Tokenizer.ngram(min_gram=2, max_gram=3, prefix_only=False)
        )
        .filter(tantivy.Filter.lowercase())
        .build()
    )
    index.register_tokenizer("gram", gram)


def lower_priority() -> None:
    try:
        os.setpriority(os.PRIO_PROCESS, threading.get_native_id(), BUILD_NICE)
    except (AttributeError, OSError):
        logger.info("search index build keeps the default priority")


def _grams(word: str) -> list[str]:
    word = word[:MAX_GRAM_CHARS]
    size = 3 if len(word) >= 3 else 2
    return [word[i : i + size] for i in range(len(word) - size + 1)]


def _distance(word: str) -> int:
    return 2 if len(word) >= 9 else 1


def _escape(text: str) -> str:
    return "".join(f"\\{char}" if char in REGEX_SPECIAL else char for char in text)


def _typo_eligible(word: str) -> bool:
    return word.isascii() and word.isalpha() and len(word) >= 5


class _Parts:
    def __init__(self, schema: tantivy.Schema, locales: set[str]) -> None:
        self.schema = schema
        self.locales = locales
        self.q = tantivy.Query
        self.occur = tantivy.Occur

    def all_of(self, queries: list[Any]) -> Any:
        if len(queries) == 1:
            return queries[0]
        return self.q.boolean_query([(self.occur.Must, item) for item in queries])

    def any_of(self, queries: list[Any]) -> Any:
        if len(queries) == 1:
            return queries[0]
        return self.q.boolean_query([(self.occur.Should, item) for item in queries])

    def grams(self, field: str, word: str) -> Any:
        return self.all_of([self.q.term_query(self.schema, field, gram) for gram in _grams(word)])

    def names(self, words: list[str]) -> Any | None:
        usable = [word for word in words if len(word) >= 2]
        if not usable:
            return None
        return self.any_of(
            [
                self.all_of([self.grams(f"gn_{code}", word) for word in usable])
                for code in sorted(self.locales)
            ]
        )

    def word_prefixes(self, words: list[str]) -> Any | None:
        usable = [word for word in words if len(word) >= 2]
        if not usable:
            return None
        return self.any_of(
            [
                self.all_of(
                    [
                        self.q.fuzzy_term_query(self.schema, f"n_{code}", word, 0, True, True)
                        for word in usable
                    ]
                )
                for code in sorted(self.locales)
            ]
        )

    def descriptions(self, words: list[str], locale: str, spaceless: bool) -> Any | None:
        branches = []
        for code in dict.fromkeys([locale, DEFAULT_LOCALE]):
            if code not in self.locales:
                continue
            usable = [word for word in words if len(word) >= 2]
            if not usable:
                continue
            if spaceless and code in GRAM_LOCALES:
                found = [self.grams(f"g_{code}", word) for word in usable]
            else:
                found = [
                    self.q.fuzzy_term_query(self.schema, f"d_{code}", word, 0, True, True)
                    for word in usable
                ]
            branches.append(self.all_of(found))
        return self.any_of(branches) if branches else None

    def tiered(self, words: list[str], locale: str, spaceless: bool) -> Any | None:
        joined = "".join(words)
        alternatives = []
        names = self.names(words)
        if names is not None:
            alternatives.append(self.q.const_score_query(names, TIER_NAMES))
            if len(words) > 1:
                alternatives.append(
                    self.q.const_score_query(self.names(["".join(words)]), TIER_JOINED)
                )
            prefixes = self.word_prefixes(words) if len(words) == 1 else None
            if prefixes is not None:
                alternatives.append(self.q.const_score_query(prefixes, TIER_WORD_PREFIX))
            alternatives.append(
                self.q.const_score_query(
                    self.q.regex_query(self.schema, "exact", f"{_escape(joined)}.*"), TIER_PREFIX
                )
            )
            alternatives.append(
                self.q.const_score_query(
                    self.q.term_query(self.schema, "exact", joined), TIER_EXACT
                )
            )
        description = self.descriptions(words, locale, spaceless)
        if description is not None:
            alternatives.append(self.q.const_score_query(description, TIER_DESCRIPTION))
        if not alternatives:
            return None
        return self.q.disjunction_max_query(alternatives, 0.0)

    def typos(self, words: list[str], locale: str) -> Any | None:
        if not any(_typo_eligible(word) for word in words):
            return None
        usable = [word for word in words if len(word) >= 2]
        branches = []
        for code in dict.fromkeys([locale, DEFAULT_LOCALE]):
            if code not in self.locales:
                continue
            per_word = []
            for word in usable:
                alternatives = [self.grams(f"gn_{code}", word)]
                if _typo_eligible(word):
                    alternatives.append(
                        self.q.fuzzy_term_query(
                            self.schema, f"n_{code}", word, _distance(word), True, True
                        )
                    )
                per_word.append(self.q.disjunction_max_query(alternatives, 0.0))
            branches.append(self.all_of(per_word))
        return self.q.const_score_query(self.any_of(branches), TIER_TYPO)


def _first(document: dict[str, list[Any]], key: str) -> str:
    values = document.get(key) or [""]
    return str(values[0])


class NameIndex:
    def __init__(
        self,
        directory: Path,
        fingerprint: Callable[[Session], str],
        documents: Callable[[Session], Iterable[dict[str, Any]]],
    ) -> None:
        self.directory = directory
        self.fingerprint = fingerprint
        self.documents = documents
        self.lock = threading.Lock()
        self.index: tantivy.Index | None = None
        self.generation: str | None = None
        self.opened_fingerprint: str | None = None
        self.checked_at = float("-inf")
        self.retry_at = 0.0
        self.failed = False
        self.broken: str | None = None
        self.blocking = False
        self.pending_fingerprint: str | None = None
        self.pending_since = 0.0
        self.changed_at = 0.0
        self.worker: threading.Thread | None = None

    def configure(self, directory: Path) -> None:
        self.wait()
        self.directory = directory
        self.index = None
        self.generation = None
        self.opened_fingerprint = None
        self.checked_at = float("-inf")
        self.retry_at = 0.0
        self.failed = False
        self.broken = None
        self.pending_fingerprint = None

    def wait(self, timeout: float = 30.0) -> None:
        worker = self.worker
        if worker is not None:
            worker.join(timeout)

    def _read_current(self, fingerprint: str) -> str | None:
        try:
            name = (self.directory / CURRENT_FILE).read_text(encoding="utf-8").strip()
            meta = json.loads((self.directory / name / META_FILE).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        if meta.get("fingerprint") != fingerprint or meta.get("schema") != SCHEMA_VERSION:
            return None
        return name

    def _open(self, name: str, fingerprint: str) -> bool:
        try:
            index = tantivy.Index.open(str(self.directory / name))
            _register(index)
            index.searcher().search(tantivy.Query.all_query(), limit=1)
        except Exception:
            logger.warning("search index could not be opened", exc_info=True)
            self.broken = name
            return False
        self.index = index
        self.generation = name
        self.opened_fingerprint = fingerprint
        self.failed = False
        return True

    def current(self, session: Session) -> tantivy.Index | None:
        if time.monotonic() - self.checked_at < CHECK_SECONDS:
            return self.index
        if not self.lock.acquire(blocking=False):
            return self.index
        started = False
        try:
            self.checked_at = time.monotonic()
            fingerprint = self.fingerprint(session)
            if self.index is not None and self.opened_fingerprint == fingerprint:
                return self.index
            name = self._read_current(fingerprint)
            if (
                name is not None
                and name not in (self.generation, self.broken)
                and self._open(name, fingerprint)
            ):
                return self.index
            if time.monotonic() < self.retry_at or not self._settled(fingerprint):
                return self.index
            self.pending_fingerprint = None
            self.worker = threading.Thread(
                target=self._build_and_release, args=(fingerprint,), daemon=True
            )
            self.worker.start()
            started = True
            if self.blocking:
                self.worker.join()
            return self.index
        except Exception:
            logger.warning("search index check failed", exc_info=True)
            self.failed = True
            return self.index
        finally:
            if not started:
                self.lock.release()

    def _settled(self, fingerprint: str) -> bool:
        if self.index is None:
            return True
        now = time.monotonic()
        if fingerprint != self.pending_fingerprint:
            if self.pending_fingerprint is None:
                self.pending_since = now
            self.pending_fingerprint = fingerprint
            self.changed_at = now
        return (
            now - self.changed_at >= QUIET_SECONDS or now - self.pending_since >= MAX_WAIT_SECONDS
        )

    def _build_and_release(self, fingerprint: str) -> None:
        try:
            with database.SessionLocal() as session:
                name = self.build(session, fingerprint)
            if not self._open(name, fingerprint):
                raise RuntimeError("built generation did not open")
        except BaseException:
            logger.warning("search index build failed", exc_info=True)
            self.failed = True
            self.retry_at = time.monotonic() + RETRY_SECONDS
        finally:
            self.lock.release()

    def build(self, session: Session, fingerprint: str) -> str:
        lower_priority()
        self.directory.mkdir(parents=True, exist_ok=True)
        name = f"{GENERATION_PREFIX}{int(time.time())}-{uuid.uuid4().hex[:8]}"
        staging = self.directory / f"{name}.tmp"
        shutil.rmtree(staging, ignore_errors=True)
        staging.mkdir()
        try:
            schema = _schema(get_settings().locale_list)
            index = tantivy.Index(schema, path=str(staging), reuse=False)
            _register(index)
            writer = index.writer(heap_size=HEAP_BYTES, num_threads=1)
            count = 0
            lap = time.perf_counter()
            for document in self.documents(session):
                writer.add_document(tantivy.Document(**document))
                count += 1
                if count % PAUSE_EVERY == 0:
                    worked = time.perf_counter() - lap
                    time.sleep(worked * (1 - DUTY_CYCLE) / DUTY_CYCLE)
                    lap = time.perf_counter()
            writer.commit()
            writer.wait_merging_threads()
            (staging / META_FILE).write_text(
                json.dumps(
                    {
                        "schema": SCHEMA_VERSION,
                        "fingerprint": fingerprint,
                        "documents": count,
                        "built_at": time.time(),
                    }
                ),
                encoding="utf-8",
            )
            os.replace(staging, self.directory / name)
        finally:
            shutil.rmtree(staging, ignore_errors=True)
        pointer = self.directory / f"{CURRENT_FILE}.{uuid.uuid4().hex}"
        pointer.write_text(name, encoding="utf-8")
        os.replace(pointer, self.directory / CURRENT_FILE)
        self._prune(keep=name)
        return name

    def _prune(self, keep: str) -> None:
        for path in self.directory.iterdir():
            if path.is_dir() and path.name.startswith(GENERATION_PREFIX) and path.name != keep:
                shutil.rmtree(path, ignore_errors=True)

    def _collect(self, index: tantivy.Index, query: Any, limit: int) -> list[Hit]:
        searcher = index.searcher()
        found = searcher.search(query, limit=limit, count=False, weight_by_field="weight").hits
        hits = []
        for score, address in found:
            document = searcher.doc(address).to_dict()
            hits.append(
                Hit(
                    _first(document, "id"),
                    float(score),
                    _first(document, "blob"),
                    _first(document, "raw"),
                    "",
                    _first(document, "kind"),
                )
            )
        return hits

    def _parts(self, index: tantivy.Index) -> _Parts:
        return _Parts(index.schema, set(get_settings().locale_list))

    def search(
        self, session: Session, words: list[str], locale: str, spaceless: bool
    ) -> list[Hit] | None:
        index = self.current(session)
        if index is None:
            return None
        try:
            query = self._parts(index).tiered(words, locale, spaceless)
            return [] if query is None else self._collect(index, query, SEARCH_LIMIT)
        except OSError:
            logger.warning("search index could not be read", exc_info=True)
            self.mark_broken()
            return None
        except Exception:
            logger.warning("search index query failed", exc_info=True)
            return None

    def search_kinds(
        self,
        session: Session,
        words: list[str],
        locale: str,
        spaceless: bool,
        kinds: tuple[str, ...],
        per_kind: int,
        typos: bool = False,
    ) -> dict[str, list[Hit]] | None:
        index = self.current(session)
        if index is None:
            return None
        try:
            parts = self._parts(index)
            query = parts.typos(words, locale) if typos else parts.tiered(words, locale, spaceless)
            if query is None:
                return {}
            found: dict[str, list[Hit]] = {}
            everything = self._collect(index, query, WIDE_LIMIT)
            if len(everything) < WIDE_LIMIT:
                for hit in everything:
                    if len(found.setdefault(hit.kind, [])) < per_kind:
                        found[hit.kind].append(hit)
                return found
            for kind in kinds:
                in_kind = tantivy.Query.boolean_query(
                    [
                        (tantivy.Occur.Must, query),
                        (
                            tantivy.Occur.Must,
                            tantivy.Query.const_score_query(
                                tantivy.Query.term_query(index.schema, "kind", kind), 0.0
                            ),
                        ),
                    ]
                )
                hits = self._collect(index, in_kind, per_kind)
                if hits:
                    found[kind] = hits
            return found
        except OSError:
            logger.warning("search index could not be read", exc_info=True)
            self.mark_broken()
            return None
        except Exception:
            logger.warning("search index query failed", exc_info=True)
            return None

    def mark_broken(self) -> None:
        self.broken = self.generation
        self.index = None
        self.generation = None
        self.opened_fingerprint = None
        self.failed = True
        self.retry_at = time.monotonic() + RETRY_SECONDS
        self.checked_at = float("-inf")
