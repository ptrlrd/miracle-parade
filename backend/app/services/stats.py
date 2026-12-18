from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import PushSubscription, Revision, User, UserSession
from app.services import collections, insights, scan_stats
from app.services.editing import Actor, Forbidden

SIGNUP_DAYS = 14


def require_admin(actor: Actor) -> None:
    if actor.role != "admin" or actor.is_bot:
        raise Forbidden("Admins only.")


def site_stats(session: Session, actor: Actor) -> dict[str, Any]:
    require_admin(actor)
    now = datetime.now(UTC)
    people = User.is_bot.is_(False)

    def accounts(*conditions: Any) -> int:
        return (
            session.scalar(select(func.count()).select_from(User).where(people, *conditions)) or 0
        )

    day = func.date(func.timezone("UTC", User.created_at))
    signups = session.execute(
        select(day, func.count())
        .where(people, User.created_at > now - timedelta(days=SIGNUP_DAYS))
        .group_by(day)
        .order_by(day.desc())
    ).all()
    roles = session.execute(select(User.role, func.count()).where(people).group_by(User.role)).all()
    return {
        "accounts": {
            "total": accounts(),
            "newToday": accounts(User.created_at > now - timedelta(days=1)),
            "newThisWeek": accounts(User.created_at > now - timedelta(days=7)),
            "activeThisWeek": accounts(User.last_login_at > now - timedelta(days=7)),
            "withPlanet": accounts(User.planet != {}),
            "byRole": {role: count for role, count in roles},
        },
        "sessions": session.scalar(
            select(func.count()).select_from(UserSession).where(UserSession.expires_at > now)
        )
        or 0,
        "pushSubscriptions": session.scalar(select(func.count()).select_from(PushSubscription))
        or 0,
        "edits": {
            "pending": session.scalar(
                select(func.count()).select_from(Revision).where(Revision.status == "pending")
            )
            or 0,
            "byPeople": session.scalar(
                select(func.count())
                .select_from(Revision)
                .where(Revision.author_id.is_not(None), Revision.status == "approved")
            )
            or 0,
        },
        "signups": [{"date": str(date), "count": count} for date, count in signups],
        "insights": insights.report(session),
        "scans": scan_stats.report(session),
        "discordBot": collections.latest_report(session, "mobai"),
    }
