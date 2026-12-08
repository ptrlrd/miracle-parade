from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Entity, User
from app.services.editing import SCOPE_COLLECTIONS, Actor, Forbidden

TRACKED_KINDS = ("neighbor", "critter", "crop", "forage", "furniture", "clothing", "recipe")
LOOKUPS_PER_MINUTE = 120


def collection_for_discord(
    session: Session, actor: Actor, discord_id: str
) -> dict[str, Any] | None:
    if not actor.is_bot or SCOPE_COLLECTIONS not in actor.scopes:
        raise Forbidden("This key cannot read collections.")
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
