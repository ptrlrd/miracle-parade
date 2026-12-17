import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.models import ScanEvent

logger = logging.getLogger("miracleparade.studio")
KEEP_DAYS = 180
DAY_ROWS = 14
LIMITED_ROWS_PER_DAY = 500
CHANGED_MAX = 40
SOURCES = ("dresser", "outfit-post", "blueprint")
OUTCOMES_AFTER = ("applied", "dismissed")
WINDOWS = {"today": 1, "week": 7, "month": 30}


def summarize(found: dict[str, Any]) -> dict[str, Any]:
    items = found.get("items", [])
    pictures = found.get("pictures", [])
    confidences = [item["confidence"] for item in items if "confidence" in item]
    return {
        "pictures": len(pictures),
        "dress_up": sum(1 for picture in pictures if picture["kind"] == "dressUp"),
        "ordinary": sum(1 for picture in pictures if picture["kind"] == "other"),
        "by_name": sum(1 for item in items if item["how"] == "name"),
        "by_icon": sum(1 for item in items if item["how"] == "icon"),
        "by_visual": sum(1 for item in items if item["how"] == "visual"),
        "found_nothing": len(found.get("unmatched", [])),
        "skipped_covered": sum(
            1 for skip in found.get("skipped", []) if skip["reason"] == "covered"
        ),
        "confidence": round(sum(confidences) / len(confidences), 3) if confidences else None,
    }


def record(
    session: Session,
    source: str,
    signed_in: bool,
    outcome: str,
    summary: dict[str, Any] | None = None,
    duration_ms: int | None = None,
) -> uuid.UUID | None:
    try:
        with session.begin_nested():
            if outcome == "limited" and _limited_rows(session) >= LIMITED_ROWS_PER_DAY:
                return None
            event = ScanEvent(
                source=source,
                signed_in=signed_in,
                outcome=outcome,
                duration_ms=duration_ms,
                **(summary or {}),
            )
            session.add(event)
            session.flush()
            forget_old(session)
        return event.id
    except Exception as wrong:
        logger.warning("scan statistics not written: %s", wrong.__class__.__name__)
        return None


def record_now(session: Session, *args: Any, **kwargs: Any) -> None:
    record(session, *args, **kwargs)
    try:
        session.commit()
    except Exception as wrong:
        logger.warning("scan statistics not saved: %s", wrong.__class__.__name__)
        session.rollback()


def _limited_rows(session: Session) -> int:
    since = datetime.now(UTC) - timedelta(days=1)
    return (
        session.scalar(
            select(func.count())
            .select_from(ScanEvent)
            .where(ScanEvent.outcome == "limited", ScanEvent.created_at > since)
        )
        or 0
    )


def answer(session: Session, event_id: uuid.UUID, outcome: str, changed: int) -> bool:
    if outcome not in OUTCOMES_AFTER:
        return False
    result = session.execute(
        update(ScanEvent)
        .where(ScanEvent.id == event_id, ScanEvent.outcome == "shown")
        .values(outcome=outcome, changed=min(max(changed, 0), CHANGED_MAX))
    )
    return result.rowcount == 1


def forget_old(session: Session) -> None:
    cutoff = datetime.now(UTC) - timedelta(days=KEEP_DAYS)
    session.execute(delete(ScanEvent).where(ScanEvent.created_at < cutoff))


def report(session: Session) -> dict[str, Any]:
    forget_old(session)
    now = datetime.now(UTC)
    done = ScanEvent.outcome.not_in(("limited", "error"))

    def count(*conditions: Any) -> int:
        return session.scalar(select(func.count()).select_from(ScanEvent).where(*conditions)) or 0

    month = ScanEvent.created_at > now - timedelta(days=WINDOWS["month"])
    day = func.date(func.timezone("UTC", ScanEvent.created_at))
    by_day = session.execute(
        select(day, func.count())
        .where(done, ScanEvent.created_at > now - timedelta(days=DAY_ROWS))
        .group_by(day)
        .order_by(day.desc())
    ).all()
    by_source = session.execute(
        select(ScanEvent.source, func.count()).where(done, month).group_by(ScanEvent.source)
    ).all()
    sums = session.execute(
        select(
            func.coalesce(func.sum(ScanEvent.dress_up), 0),
            func.coalesce(func.sum(ScanEvent.ordinary), 0),
            func.coalesce(func.sum(ScanEvent.by_name), 0),
            func.coalesce(func.sum(ScanEvent.by_icon), 0),
            func.coalesce(func.sum(ScanEvent.by_visual), 0),
            func.coalesce(func.sum(ScanEvent.found_nothing), 0),
            func.coalesce(func.sum(ScanEvent.skipped_covered), 0),
        ).where(done, month)
    ).one()
    slots_found = func.coalesce(
        func.sum(ScanEvent.by_name + ScanEvent.by_icon + ScanEvent.by_visual), 0
    )
    weighted = session.execute(
        select(
            func.sum(
                ScanEvent.confidence * (ScanEvent.by_name + ScanEvent.by_icon + ScanEvent.by_visual)
            ),
            slots_found,
        ).where(done, month, ScanEvent.confidence.is_not(None))
    ).one()
    applied = count(month, ScanEvent.outcome == "applied")
    answered = count(month, ScanEvent.outcome.in_(OUTCOMES_AFTER))
    applied_slots, changed = session.execute(
        select(
            slots_found,
            func.coalesce(func.sum(ScanEvent.changed), 0),
        ).where(month, ScanEvent.outcome == "applied")
    ).one()
    median = session.scalar(
        select(func.percentile_cont(0.5).within_group(ScanEvent.duration_ms)).where(
            done, month, ScanEvent.duration_ms.is_not(None)
        )
    )
    return {
        "today": count(done, ScanEvent.created_at > now - timedelta(days=1)),
        "week": count(done, ScanEvent.created_at > now - timedelta(days=7)),
        "month": count(done, month),
        "byDay": [{"date": str(date), "count": int(total)} for date, total in by_day],
        "bySource": {source: int(total) for source, total in by_source},
        "pictures": {"dressUp": int(sums[0]), "ordinary": int(sums[1])},
        "slots": {
            "name": int(sums[2]),
            "icon": int(sums[3]),
            "visual": int(sums[4]),
            "nothing": int(sums[5]),
            "covered": int(sums[6]),
        },
        "confidence": round(float(weighted[0]) / int(weighted[1]), 3) if weighted[1] else None,
        "applyRate": round(applied / answered, 3) if answered else None,
        "correctionRate": round(int(changed) / int(applied_slots), 3) if applied_slots else None,
        "errors": count(month, ScanEvent.outcome == "error"),
        "limited": count(month, ScanEvent.outcome == "limited"),
        "medianMs": int(median) if median is not None else None,
    }
