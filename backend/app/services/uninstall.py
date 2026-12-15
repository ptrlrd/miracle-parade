from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import UninstallFeedback
from app.services.editing import Actor, Invalid
from app.services.stats import require_admin

REASONS = (
    "reinstalling",
    "bugs",
    "performance",
    "not-useful",
    "confusing",
    "missing-features",
    "stopped-playing",
    "not-working",
)
REASONS_WITH_DETAIL = ("bugs", "missing-features")
WOULD_RETURN = ("yes", "maybe", "no")
RECENT = 100


def _text(value: str | None, limit: int) -> str | None:
    if not value:
        return None
    cleaned = "".join(c for c in value if c.isprintable() or c in "\n\t").strip()
    return cleaned[:limit] or None


def save(
    session: Session,
    *,
    reason: str | None,
    reason_detail: str | None,
    rating: int | None,
    improvement: str | None,
    would_return: str | None,
    app_version: str | None,
    lang: str | None,
) -> None:
    if reason is not None and reason not in REASONS:
        raise Invalid("Unknown reason.")
    if would_return is not None and would_return not in WOULD_RETURN:
        raise Invalid("Unknown answer.")
    if rating is not None and not 1 <= rating <= 10:
        raise Invalid("Rating must be between 1 and 10.")
    improvement = _text(improvement, 2000)
    if reason is None and improvement is None:
        raise Invalid("Pick a reason or tell us one thing to improve.")
    session.add(
        UninstallFeedback(
            created_at=datetime.now(UTC),
            reason=reason,
            reason_detail=_text(reason_detail, 1000) if reason in REASONS_WITH_DETAIL else None,
            rating=rating,
            improvement=improvement,
            would_return=would_return,
            app_version=_text(app_version, 40),
            lang=_text(lang, 8),
        )
    )


def summary(session: Session, actor: Actor) -> dict[str, Any]:
    require_admin(actor)
    total = session.scalar(select(func.count()).select_from(UninstallFeedback)) or 0
    reasons = dict(
        session.execute(
            select(UninstallFeedback.reason, func.count())
            .where(UninstallFeedback.reason.is_not(None))
            .group_by(UninstallFeedback.reason)
        ).all()
    )
    returns = dict(
        session.execute(
            select(UninstallFeedback.would_return, func.count())
            .where(UninstallFeedback.would_return.is_not(None))
            .group_by(UninstallFeedback.would_return)
        ).all()
    )
    average = session.scalar(select(func.avg(UninstallFeedback.rating)))
    rows = session.scalars(
        select(UninstallFeedback).order_by(UninstallFeedback.created_at.desc()).limit(RECENT)
    ).all()
    return {
        "total": total,
        "reasons": {reason: reasons.get(reason, 0) for reason in REASONS},
        "wouldReturn": {answer: returns.get(answer, 0) for answer in WOULD_RETURN},
        "averageRating": round(float(average), 1) if average is not None else None,
        "recent": [
            {
                "id": str(row.id),
                "createdAt": row.created_at.isoformat(),
                "reason": row.reason,
                "reasonDetail": row.reason_detail,
                "rating": row.rating,
                "improvement": row.improvement,
                "wouldReturn": row.would_return,
                "appVersion": row.app_version,
                "lang": row.lang,
            }
            for row in rows
        ],
    }
