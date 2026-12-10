import csv
import io
import logging
import re
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import Text, and_, delete, distinct, func, or_, select
from sqlalchemy.dialects.postgresql import ARRAY, aggregate_order_by
from sqlalchemy.orm import Session

from app.models import AskLog
from app.services import retrieval
from app.services.editing import Actor, Invalid
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.asklog")

KEEP_DAYS = 365
ALL_TIME = 0
RANGES = (ALL_TIME, 1, 7, 30)
KINDS = ("answer", "uncovered", "declined", "resting", "error", "support")
VIAS = ("notes", "cache", "model", "none")
CHAT_ID = re.compile(r"[A-Za-z0-9_-]{8,40}")
LOW_SCORE = 25.0
GROUPS_SHOWN = 40
PAGE = 50
EXPORT_ROWS = 5_000
ANSWER_KEPT = 2_000
FORMULA_START = ("=", "+", "-", "@", "\t", "\r")

_forgotten_on: date | None = None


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
) -> None:
    global _forgotten_on
    trace = trace or {}
    text = " ".join(question.split())[: retrieval.QUESTION_MAX]
    try:
        with session.begin_nested():
            today = datetime.now(UTC).date()
            if _forgotten_on != today:
                forget_old(session)
                _forgotten_on = today
            session.add(
                AskLog(
                    id=uuid.uuid4(),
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
                )
            )
    except Exception:
        logger.exception("ask log write failed")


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
    }


def _within(since: datetime | None) -> list[Any]:
    return [] if since is None else [AskLog.asked_at >= since]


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


def _totals(session: Session, since: datetime | None) -> dict[str, Any]:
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
        ).where(*_within(since))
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
    }


def _groups(session: Session, since: datetime | None, *, gaps: bool) -> list[dict[str, Any]]:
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
        .where(ASKED, *_within(since), *([GAP] if gaps else []))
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


def _filtered(since: datetime | None, q: str, kind: str, via: str, locale: str) -> Any:
    query = select(AskLog).where(*_within(since))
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
    offset: int = 0,
    now: datetime | None = None,
) -> dict[str, Any]:
    require_admin(actor)
    forget_old(session)
    since = _since(days, now or datetime.now(UTC))
    start = max(0, offset)
    page = list(
        session.scalars(_filtered(since, q, kind, via, locale).offset(start).limit(PAGE + 1))
    )
    return {
        "days": days,
        "keepDays": KEEP_DAYS,
        "lowScore": LOW_SCORE,
        "totals": _totals(session, since),
        "gaps": _groups(session, since, gaps=True),
        "mostAsked": _groups(session, since, gaps=False),
        "recent": [_row(row) for row in page[:PAGE]],
        "more": len(page) > PAGE,
        "offset": start,
        "locales": sorted(session.scalars(select(distinct(AskLog.locale)).where(*_within(since)))),
    }


def chat(session: Session, actor: Actor, chat_id: str) -> dict[str, Any]:
    require_admin(actor)
    if not clean_chat(chat_id):
        raise Invalid("Unknown chat.")
    rows = session.scalars(
        select(AskLog).where(AskLog.chat == chat_id).order_by(AskLog.asked_at, AskLog.id).limit(200)
    )
    return {"chat": chat_id, "rows": [_row(row) for row in rows]}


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
) -> str:
    require_admin(actor)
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
        ]
    )
    for row in session.scalars(_filtered(since, q, kind, via, locale).limit(EXPORT_ROWS)):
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
            ]
        )
    return out.getvalue()
