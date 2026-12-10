import csv
import io
import logging
import re
import statistics
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import AskLog
from app.services import retrieval
from app.services.editing import Actor, Invalid
from app.services.stats import require_admin

logger = logging.getLogger("miracleparade.asklog")

KEEP_DAYS = 90
RANGES = (1, 7, 30)
KINDS = ("answer", "uncovered", "declined", "resting", "error", "support")
VIAS = ("notes", "cache", "model", "none")
CHAT_ID = re.compile(r"[A-Za-z0-9_-]{8,40}")
LOW_SCORE = 25.0
ROWS_READ = 20_000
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


def _since(days: int, now: datetime) -> datetime:
    if days not in RANGES:
        raise Invalid("Choose today, 7 days or 30 days.")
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


def _is_gap(row: AskLog) -> bool:
    if row.kind in ("uncovered", "declined", "resting", "error"):
        return True
    return (
        row.kind == "answer"
        and row.via == "model"
        and row.score is not None
        and row.score < LOW_SCORE
    )


def _median(values: list[int]) -> int | None:
    return round(statistics.median(values)) if values else None


def _totals(rows: list[AskLog]) -> dict[str, Any]:
    asked = [row for row in rows if row.kind != "support"]
    times = [row.ms for row in asked]
    called = [row for row in asked if row.via == "model" or row.kind == "resting"]
    ours = [row.ms - row.model_ms for row in called if row.model_ms is not None]
    return {
        "questions": len(asked),
        "chats": len({row.chat for row in asked if row.chat}),
        "support": len(rows) - len(asked),
        "via": {way: sum(1 for row in asked if row.via == way) for way in VIAS},
        "kind": {kind: sum(1 for row in asked if row.kind == kind) for kind in KINDS[:-1]},
        "medianMs": _median(times),
        "slowestMs": max(times, default=None),
        "modelCalls": len(called),
        "medianModelMs": _median([row.model_ms for row in called if row.model_ms is not None]),
        "medianUpstreamMs": _median(
            [row.upstream_ms for row in called if row.upstream_ms is not None]
        ),
        "medianOwnMs": _median(ours),
        "reasoningTokens": sum(row.reasoning_tokens or 0 for row in called),
    }


def _groups(rows: list[AskLog], *, newest: bool) -> list[dict[str, Any]]:
    grouped: dict[tuple[str, str], dict[str, Any]] = {}
    for row in rows:
        if row.kind == "support":
            continue
        found = grouped.get((row.question_key, row.locale))
        if found is None:
            found = grouped[(row.question_key, row.locale)] = {
                "question": row.question,
                "locale": row.locale,
                "count": 0,
                "last": _stamp(row.asked_at),
                "kinds": {},
                "via": {way: 0 for way in VIAS},
                "lowestScore": None,
            }
        found["count"] += 1
        found["kinds"][row.kind] = found["kinds"].get(row.kind, 0) + 1
        found["via"][row.via] = found["via"].get(row.via, 0) + 1
        if row.score is not None and (
            found["lowestScore"] is None or row.score < found["lowestScore"]
        ):
            found["lowestScore"] = row.score
    order = (
        (lambda group: group["last"]) if newest else (lambda group: (group["count"], group["last"]))
    )
    return sorted(grouped.values(), key=order, reverse=True)[:GROUPS_SHOWN]


def _filtered(since: datetime, q: str, kind: str, via: str, locale: str) -> Any:
    query = select(AskLog).where(AskLog.asked_at >= since)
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
    rows = list(
        session.scalars(
            select(AskLog)
            .where(AskLog.asked_at >= since)
            .order_by(AskLog.asked_at.desc())
            .limit(ROWS_READ)
        )
    )
    start = max(0, offset)
    page = list(
        session.scalars(_filtered(since, q, kind, via, locale).offset(start).limit(PAGE + 1))
    )
    return {
        "days": days,
        "keepDays": KEEP_DAYS,
        "lowScore": LOW_SCORE,
        "totals": _totals(rows),
        "gaps": _groups([row for row in rows if _is_gap(row)], newest=True),
        "mostAsked": _groups(rows, newest=False),
        "recent": [_row(row) for row in page[:PAGE]],
        "more": len(page) > PAGE,
        "offset": start,
        "locales": sorted({row.locale for row in rows}),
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
