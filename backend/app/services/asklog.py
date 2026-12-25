import csv
import io
import logging
import re
import threading
import time
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import Text, and_, delete, distinct, exists, func, or_, select
from sqlalchemy.dialects.postgresql import ARRAY, aggregate_order_by, insert
from sqlalchemy.orm import Session

from app.models import AskedQuestion, AskLog, AskStickerCount
from app.services import retrieval
from app.services.editing import Actor, Invalid
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.asklog")

KEEP_DAYS = 365
ALL_TIME = 0
RANGES = (ALL_TIME, 1, 7, 30)
KINDS = ("answer", "uncovered", "declined", "resting", "error", "support")
VIAS = ("notes", "cache", "model", "none")
SOURCES = ("site", "discord", "overlay")
SITE = "site"
OVERLAY = "overlay"
ENTRIES = ("command", "dm", "mention")
CHAT_ID = re.compile(r"[A-Za-z0-9_-]{8,40}")
LOW_SCORE = 25.0
GROUPS_SHOWN = 40
DAYS_CHARTED = 30
PAGE = 50
EXPORT_ROWS = 5_000
ANSWER_KEPT = 2_000
FORMULA_START = ("=", "+", "-", "@", "\t", "\r")
REPORT_REASONS = ("wrong", "missing", "off-topic", "other")
REPORTABLE = ("answer", "uncovered", "declined")
REPORT_NOTE_MAX = 300
REPORTS_PER_HOUR = 10
REPORT_SPAN = 3600.0
REPORTS_SHOWN = 100
HANDLED_SHOWN = 50
CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
STICKERS = (
    "smile",
    "laugh",
    "sad",
    "cry",
    "shy",
    "upset",
    "cute",
    "stunned",
    "cool",
    "surprised",
    "puzzled",
    "hi",
    "thumb",
    "think",
    "clap",
)
STICKERS_PER_MINUTE = 30
OPEN_REPORT = and_(AskLog.reported_at.is_not(None), AskLog.handled_at.is_(None))

_forgotten_on: date | None = None
_reports: dict[str, list[float]] = {}
_reporting = threading.Lock()


class UnknownAnswer(Exception):
    pass


class AlreadyReported(Exception):
    pass


class TooManyReports(Exception):
    pass


def clean_chat(chat: str | None) -> str | None:
    return chat if chat and CHAT_ID.fullmatch(chat) else None


def forget_old(session: Session, now: datetime | None = None) -> int:
    cutoff = (now or datetime.now(UTC)) - timedelta(days=KEEP_DAYS)
    return session.execute(delete(AskLog).where(AskLog.asked_at < cutoff)).rowcount or 0


def record(
    session: Session,
    *,
    question: str,
    locale: str,
    kind: str,
    via: str | None,
    answer: str = "",
    sources: list[dict[str, str]] | None = None,
    ms: int = 0,
    chat: str | None = None,
    trace: dict[str, Any] | None = None,
    source: str = SITE,
    entry: str | None = None,
) -> uuid.UUID | None:
    global _forgotten_on
    trace = trace or {}
    text = " ".join(question.split())[: retrieval.QUESTION_MAX]
    try:
        with session.begin_nested():
            today = datetime.now(UTC).date()
            if _forgotten_on != today:
                forget_old(session)
                _forgotten_on = today
            token = uuid.uuid4()
            session.add(
                AskLog(
                    id=token,
                    asked_at=datetime.now(UTC),
                    question=text,
                    question_key=" ".join(retrieval.words(text))[: retrieval.QUESTION_MAX],
                    locale=locale,
                    kind=kind if kind in KINDS else "error",
                    via=via if via in VIAS else "none",
                    answer=answer[:ANSWER_KEPT],
                    sources=[source["href"] for source in sources or [] if source.get("href")],
                    score=trace.get("score"),
                    ms=max(0, int(ms)),
                    model_ms=trace.get("model_ms"),
                    upstream_ms=trace.get("upstream_ms"),
                    reasoning_tokens=trace.get("reasoning_tokens"),
                    chat=clean_chat(chat),
                    source=source if source in SOURCES else SITE,
                    entry=entry if entry in ENTRIES else None,
                )
            )
        return token if kind in REPORTABLE else None
    except Exception:
        logger.exception("ask log write failed")
        return None


def _count_report(visitor: str) -> None:
    now = time.monotonic()
    with _reporting:
        recent = [at for at in _reports.get(visitor, []) if now - at < REPORT_SPAN]
        if len(recent) >= REPORTS_PER_HOUR:
            _reports[visitor] = recent
            raise TooManyReports
        if len(_reports) > 20_000:
            _reports.clear()
        _reports[visitor] = [*recent, now]


def report(session: Session, *, token: str, reason: str | None, note: str, visitor: str) -> None:
    _count_report(visitor)
    try:
        row_id = uuid.UUID(token)
    except ValueError:
        raise UnknownAnswer from None
    row = session.get(AskLog, row_id)
    if row is None or row.kind not in REPORTABLE:
        raise UnknownAnswer
    if row.reported_at is not None:
        raise AlreadyReported
    if reason is not None and reason not in REPORT_REASONS:
        raise Invalid("Unknown reason.")
    row.reported_at = datetime.now(UTC)
    row.report_reason = reason
    row.report_note = " ".join(CONTROL.sub(" ", note).split())[:REPORT_NOTE_MAX]
    row.handled_at = None
    session.flush()


def held_back(session: Session, key: str, locale: str, answer: str = "") -> bool:
    same = AskLog.question_key == key
    if answer:
        same = or_(same, AskLog.answer == answer[:ANSWER_KEPT])
    return bool(session.scalar(select(exists().where(same, AskLog.locale == locale, OPEN_REPORT))))


def not_held_back() -> Any:
    return ~exists().where(
        or_(
            AskLog.question_key == AskedQuestion.question_key,
            AskLog.answer == func.left(AskedQuestion.answer, ANSWER_KEPT),
        ),
        AskLog.locale == AskedQuestion.locale,
        OPEN_REPORT,
    )


def set_handled(session: Session, actor: Actor, row_id: str, handled: bool) -> dict[str, Any]:
    require_admin(actor)
    try:
        row = session.get(AskLog, uuid.UUID(row_id))
    except ValueError:
        row = None
    if row is None or row.reported_at is None:
        raise UnknownAnswer
    row.handled_at = datetime.now(UTC) if handled else None
    session.flush()
    return _row(row)


def open_reports(session: Session, actor: Actor) -> int:
    require_admin(actor)
    return session.scalar(select(func.count()).select_from(AskLog).where(OPEN_REPORT)) or 0


def _since(days: int, now: datetime) -> datetime | None:
    if days not in RANGES:
        raise Invalid("Choose today, 7 days, 30 days or all time.")
    if days == ALL_TIME:
        return None
    midnight = datetime(now.year, now.month, now.day, tzinfo=UTC)
    return midnight - timedelta(days=days - 1)


def _stamp(moment: datetime) -> str:
    return moment.astimezone(UTC).isoformat(timespec="seconds")


def _row(row: AskLog) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "at": _stamp(row.asked_at),
        "question": row.question,
        "locale": row.locale,
        "kind": row.kind,
        "via": row.via,
        "answer": row.answer,
        "sources": list(row.sources or []),
        "score": row.score,
        "ms": row.ms,
        "modelMs": row.model_ms,
        "upstreamMs": row.upstream_ms,
        "reasoningTokens": row.reasoning_tokens,
        "chat": row.chat,
        "source": row.source,
        "entry": row.entry,
        "reportedAt": _stamp(row.reported_at) if row.reported_at else None,
        "reportReason": row.report_reason,
        "reportNote": row.report_note,
        "handledAt": _stamp(row.handled_at) if row.handled_at else None,
    }


def _source(source: str) -> str:
    if source not in SOURCES:
        raise Invalid("Unknown source.")
    return source


def _within(since: datetime | None, source: str) -> list[Any]:
    return [AskLog.source == source, *([] if since is None else [AskLog.asked_at >= since])]


ASKED = AskLog.kind != "support"
CALLED = and_(ASKED, or_(AskLog.via == "model", AskLog.kind == "resting"))
GAP = or_(
    AskLog.kind.in_(("uncovered", "declined", "resting", "error")),
    and_(AskLog.kind == "answer", AskLog.via == "model", AskLog.score < LOW_SCORE),
)


def _count(condition: Any) -> Any:
    return func.count().filter(condition)


def _median(column: Any, condition: Any) -> Any:
    return func.percentile_cont(0.5).within_group(column).filter(condition)


def _whole(value: Any) -> int | None:
    return None if value is None else round(float(value))


def _totals(session: Session, since: datetime | None, source: str) -> dict[str, Any]:
    asked_ways = [_count(and_(ASKED, AskLog.via == way)) for way in VIAS]
    outcomes = [_count(AskLog.kind == kind) for kind in KINDS[:-1]]
    found = session.execute(
        select(
            _count(ASKED),
            func.count(distinct(AskLog.chat)).filter(ASKED),
            _count(AskLog.kind == "support"),
            _median(AskLog.ms, ASKED),
            func.max(AskLog.ms).filter(ASKED),
            _count(CALLED),
            _median(AskLog.model_ms, CALLED),
            _median(AskLog.upstream_ms, CALLED),
            _median(AskLog.ms - AskLog.model_ms, CALLED),
            func.coalesce(func.sum(AskLog.reasoning_tokens).filter(CALLED), 0),
            *asked_ways,
            *outcomes,
        ).where(*_within(since, source))
    ).one()
    ways = found[10 : 10 + len(VIAS)]
    kinds = found[10 + len(VIAS) :]
    return {
        "questions": found[0],
        "chats": found[1],
        "support": found[2],
        "via": dict(zip(VIAS, ways, strict=True)),
        "kind": dict(zip(KINDS[:-1], kinds, strict=True)),
        "medianMs": _whole(found[3]),
        "slowestMs": found[4],
        "modelCalls": found[5],
        "medianModelMs": _whole(found[6]),
        "medianUpstreamMs": _whole(found[7]),
        "medianOwnMs": _whole(found[8]),
        "reasoningTokens": int(found[9]),
        "entries": _entries(session, since, source),
        "byDay": _by_day(session, since, source),
    }


def _by_day(session: Session, since: datetime | None, source: str) -> list[dict[str, Any]]:
    start = since or datetime.now(UTC) - timedelta(days=DAYS_CHARTED)
    day = func.date(func.timezone("UTC", AskLog.asked_at))
    found = session.execute(
        select(
            day,
            _count(ASKED),
            _count(and_(ASKED, AskLog.via == "model")),
            _count(AskLog.kind.in_(("uncovered", "declined"))),
        )
        .where(*_within(start, source))
        .group_by(day)
        .order_by(day)
    ).all()
    return [
        {"date": when.isoformat(), "questions": asked, "model": model, "unanswered": missed}
        for when, asked, model, missed in found
    ]


def _entries(session: Session, since: datetime | None, source: str) -> dict[str, int]:
    found = session.execute(
        select(*[_count(AskLog.entry == entry) for entry in ENTRIES]).where(*_within(since, source))
    ).one()
    return dict(zip(ENTRIES, found, strict=True))


def _groups(
    session: Session, since: datetime | None, source: str, *, gaps: bool
) -> list[dict[str, Any]]:
    last = func.max(AskLog.asked_at)
    total = func.count()
    latest = func.array_agg(
        aggregate_order_by(AskLog.question, AskLog.asked_at.desc()), type_=ARRAY(Text)
    )[1]
    query = (
        select(
            latest,
            AskLog.locale,
            total,
            last,
            func.min(AskLog.score),
            *[_count(AskLog.kind == kind) for kind in KINDS[:-1]],
            *[_count(AskLog.via == way) for way in VIAS],
        )
        .where(ASKED, *_within(since, source), *([GAP] if gaps else []))
        .group_by(AskLog.question_key, AskLog.locale)
        .order_by(*([last.desc()] if gaps else [total.desc(), last.desc()]))
        .limit(GROUPS_SHOWN)
    )
    out = []
    for row in session.execute(query):
        kinds = row[5 : 5 + len(KINDS) - 1]
        ways = row[5 + len(KINDS) - 1 :]
        out.append(
            {
                "question": row[0],
                "locale": row[1],
                "count": row[2],
                "last": _stamp(row[3]),
                "kinds": {
                    kind: count for kind, count in zip(KINDS[:-1], kinds, strict=True) if count
                },
                "via": dict(zip(VIAS, ways, strict=True)),
                "lowestScore": row[4],
            }
        )
    return out


def _filtered(
    since: datetime | None,
    q: str,
    kind: str,
    via: str,
    locale: str,
    reported: bool = False,
    source: str = SITE,
) -> Any:
    query = select(AskLog).where(*_within(since, source))
    if reported:
        query = query.where(AskLog.reported_at.is_not(None))
    if q.strip():
        needle = q.strip()[:100].replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(AskLog.question.ilike(f"%{needle}%", escape="\\"))
    if kind:
        if kind not in KINDS:
            raise Invalid("Unknown kind.")
        query = query.where(AskLog.kind == kind)
    if via:
        if via not in VIAS:
            raise Invalid("Unknown answer step.")
        query = query.where(AskLog.via == via)
    if locale:
        query = query.where(AskLog.locale == locale[:8])
    return query.order_by(AskLog.asked_at.desc(), AskLog.id)


def dashboard(
    session: Session,
    actor: Actor,
    *,
    days: int = 7,
    q: str = "",
    kind: str = "",
    via: str = "",
    locale: str = "",
    reported: bool = False,
    offset: int = 0,
    source: str = SITE,
    now: datetime | None = None,
) -> dict[str, Any]:
    require_admin(actor)
    forget_old(session)
    source = _source(source)
    since = _since(days, now or datetime.now(UTC))
    start = max(0, offset)
    page = list(
        session.scalars(
            _filtered(since, q, kind, via, locale, reported, source).offset(start).limit(PAGE + 1)
        )
    )
    waiting = session.scalars(
        select(AskLog)
        .where(OPEN_REPORT, AskLog.source == source)
        .order_by(AskLog.reported_at.desc())
        .limit(REPORTS_SHOWN)
    )
    handled = session.scalars(
        select(AskLog)
        .where(
            AskLog.reported_at.is_not(None),
            AskLog.handled_at.is_not(None),
            AskLog.source == source,
        )
        .order_by(AskLog.handled_at.desc())
        .limit(HANDLED_SHOWN)
    )
    return {
        "days": days,
        "source": source,
        "keepDays": KEEP_DAYS,
        "lowScore": LOW_SCORE,
        "totals": _totals(session, since, source),
        "reported": [_row(row) for row in waiting],
        "handled": [_row(row) for row in handled],
        "reportReasons": list(REPORT_REASONS),
        "gaps": _groups(session, since, source, gaps=True),
        "mostAsked": _groups(session, since, source, gaps=False),
        "recent": [_row(row) for row in page[:PAGE]],
        "more": len(page) > PAGE,
        "offset": start,
        "locales": sorted(
            session.scalars(select(distinct(AskLog.locale)).where(*_within(since, source)))
        ),
    }


def chat(session: Session, actor: Actor, chat_id: str) -> dict[str, Any]:
    require_admin(actor)
    if not clean_chat(chat_id):
        raise Invalid("Unknown chat.")
    rows = session.scalars(
        select(AskLog).where(AskLog.chat == chat_id).order_by(AskLog.asked_at, AskLog.id).limit(200)
    )
    return {"chat": chat_id, "rows": [_row(row) for row in rows]}


def count_sticker(session: Session, sticker: str, now: datetime | None = None) -> None:
    if sticker not in STICKERS:
        raise Invalid("Unknown sticker.")
    day = (now or datetime.now(UTC)).astimezone(UTC).date()
    session.execute(
        insert(AskStickerCount)
        .values(day=day, sticker=sticker, count=1)
        .on_conflict_do_update(
            index_elements=[AskStickerCount.day, AskStickerCount.sticker],
            set_={"count": AskStickerCount.count + 1},
        )
    )


def stickers_sent(
    session: Session, actor: Actor, *, days: int = ALL_TIME, now: datetime | None = None
) -> dict[str, Any]:
    require_admin(actor)
    since = _since(days, now or datetime.now(UTC))
    query = select(AskStickerCount.sticker, func.sum(AskStickerCount.count)).group_by(
        AskStickerCount.sticker
    )
    if since is not None:
        query = query.where(AskStickerCount.day >= since.date())
    found = {sticker: int(sent) for sticker, sent in session.execute(query)}
    return {
        "days": days,
        "total": sum(found.get(sticker, 0) for sticker in STICKERS),
        "bySticker": [{"sticker": sticker, "count": found.get(sticker, 0)} for sticker in STICKERS],
    }


def _cell(value: Any) -> str:
    text = "" if value is None else str(value)
    return f"'{text}" if text.startswith(FORMULA_START) else text


def export(
    session: Session,
    actor: Actor,
    *,
    days: int = 7,
    q: str = "",
    kind: str = "",
    via: str = "",
    locale: str = "",
    reported: bool = False,
    source: str = SITE,
) -> str:
    require_admin(actor)
    source = _source(source)
    since = _since(days, datetime.now(UTC))
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(
        [
            "time",
            "language",
            "kind",
            "via",
            "question",
            "answer",
            "sources",
            "top_score",
            "ms",
            "model_ms",
            "upstream_ms",
            "reasoning_tokens",
            "chat",
            "reported",
            "report_reason",
            "report_note",
            "handled",
        ]
    )
    rows = _filtered(since, q, kind, via, locale, reported, source).limit(EXPORT_ROWS)
    for row in session.scalars(rows):
        writer.writerow(
            [
                _stamp(row.asked_at),
                row.locale,
                row.kind,
                row.via,
                _cell(row.question),
                _cell(row.answer),
                " ".join(row.sources or []),
                "" if row.score is None else f"{row.score:g}",
                row.ms,
                "" if row.model_ms is None else row.model_ms,
                "" if row.upstream_ms is None else row.upstream_ms,
                "" if row.reasoning_tokens is None else row.reasoning_tokens,
                row.chat or "",
                _stamp(row.reported_at) if row.reported_at else "",
                row.report_reason or "",
                _cell(row.report_note),
                _stamp(row.handled_at) if row.handled_at else "",
            ]
        )
    return out.getvalue()
