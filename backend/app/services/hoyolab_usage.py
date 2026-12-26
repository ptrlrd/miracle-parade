import uuid
from collections.abc import Collection
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import HoyolabUsage
from app.services import hoyolab_schedule


def lock(session: Session, user_id: uuid.UUID, now: datetime) -> HoyolabUsage:
    day = hoyolab_schedule.day_of(now)
    claim = insert(HoyolabUsage).values(user_id=user_id, day=day)
    session.execute(
        claim.on_conflict_do_update(index_elements=["user_id"], set_={"user_id": user_id})
    )
    usage = session.get(HoyolabUsage, user_id, populate_existing=True)
    if usage.day < day:
        usage.day = day
        usage.calls_today = usage.manual_today = usage.codes_today = usage.links_today = 0
    return usage


def today(
    session: Session, user_ids: Collection[uuid.UUID], now: datetime
) -> dict[uuid.UUID, HoyolabUsage]:
    query = (
        select(HoyolabUsage)
        .where(HoyolabUsage.user_id.in_(user_ids), HoyolabUsage.day >= hoyolab_schedule.day_of(now))
        .execution_options(populate_existing=True)
    )
    return {usage.user_id: usage for usage in session.scalars(query)}


def forget_past_days(session: Session, now: datetime, user_id: uuid.UUID | None = None) -> None:
    past = delete(HoyolabUsage).where(HoyolabUsage.day < hoyolab_schedule.day_of(now))
    if user_id is not None:
        past = past.where(HoyolabUsage.user_id == user_id)
    session.execute(past)
