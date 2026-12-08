from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import BotReport, Entity, User
from app.services.editing import SCOPE_COLLECTIONS, Actor, Forbidden

TRACKED_KINDS = ("neighbor", "critter", "crop", "forage", "furniture", "clothing", "recipe")
LOOKUPS_PER_MINUTE = 120
REPORTS_PER_MINUTE = 6
REPORT_STALE_MINUTES = 30


def _require_discord_bot(actor: Actor) -> None:
    if not actor.is_bot or SCOPE_COLLECTIONS not in actor.scopes:
        raise Forbidden("This key cannot do that.")


def save_report(session: Session, actor: Actor, name: str, data: dict[str, Any]) -> None:
    _require_discord_bot(actor)
    report = session.get(BotReport, name)
    if report is None:
        report = BotReport(name=name)
        session.add(report)
    report.data = data
    report.reported_at = datetime.now(UTC)


def latest_report(session: Session, name: str) -> dict[str, Any] | None:
    report = session.get(BotReport, name)
    if report is None:
        return None
    age = (datetime.now(UTC) - report.reported_at).total_seconds() / 60
    return {
        **report.data,
        "reportedAt": report.reported_at.isoformat(),
        "stale": age > REPORT_STALE_MINUTES,
    }


def collection_for_discord(
    session: Session, actor: Actor, discord_id: str
) -> dict[str, Any] | None:
    _require_discord_bot(actor)
    user = session.scalar(select(User).where(User.discord_id == discord_id, User.is_bot.is_(False)))
    if user is None:
        return None
    planet = user.planet or {}
    marked = [str(key) for key in (planet.get("found") or {})]
    public = Entity.visibility == "public"
    totals = dict(
        session.execute(
            select(Entity.kind, func.count())
            .where(public, Entity.kind.in_(TRACKED_KINDS))
            .group_by(Entity.kind)
        ).all()
    )
    found = (
        dict(
            session.execute(
                select(Entity.kind, func.count())
                .where(public, Entity.kind.in_(TRACKED_KINDS), Entity.key.in_(marked))
                .group_by(Entity.kind)
            ).all()
        )
        if marked
        else {}
    )
    kinds = [
        {"kind": kind, "found": int(found.get(kind, 0)), "total": int(totals.get(kind, 0))}
        for kind in TRACKED_KINDS
    ]
    return {
        "planet": {"name": planet.get("name", ""), "galaxy": planet.get("galaxy", "")},
        "kinds": kinds,
        "found": sum(row["found"] for row in kinds),
        "total": sum(row["total"] for row in kinds),
    }
