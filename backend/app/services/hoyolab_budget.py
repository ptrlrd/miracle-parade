from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import HoyolabJob, HoyolabLink, HoyolabWorker, User
from app.services import hoyolab_schedule
from app.services.hoyolab_states import FeatureStatus, JobKind, JobSource, JobState

ANSWER_SECONDS = 1.0
COST = {JobKind.VERIFY: 1, JobKind.CHECKIN: 2, JobKind.REDEEM: 1}
COST_AFTER_AN_ATTEMPT = 3
COST_WITHOUT_STATUS = 1


def seconds_per_request() -> float:
    return sum(get_settings().hoyolab_request_gap) / 2 + ANSWER_SECONDS


def cost_of(kind: JobKind, *, tried_today: bool = False) -> int:
    if kind == JobKind.CHECKIN and tried_today:
        return COST_AFTER_AN_ATTEMPT
    if kind == JobKind.CHECKIN and get_settings().hoyolab_checkin_skip_status:
        return COST_WITHOUT_STATUS
    return COST[kind]


@dataclass(frozen=True)
class Budget:
    left: int
    for_checkins: int
    for_links: int
    waiting: int = 0

    def room(self, kind: JobKind) -> int:
        if kind == JobKind.VERIFY:
            return max(self.left - self.for_checkins, min(self.left, self.for_links))
        if kind == JobKind.CHECKIN:
            return self.left - self.for_links
        return self.left - self.for_links - self.for_checkins

    def fits(self, kind: JobKind, cost: int | None = None) -> bool:
        return self.room(kind) >= (cost or cost_of(kind))

    def checkins_before(self, reset: timedelta) -> int:
        in_time = int(reset.total_seconds() / seconds_per_request())
        requests = min(self.room(JobKind.CHECKIN), in_time)
        return max(0, requests // cost_of(JobKind.CHECKIN))


def still_to_check_in(now: datetime) -> list[ColumnElement[bool]]:
    today = hoyolab_schedule.day_of(now)
    tomorrow = hoyolab_schedule.next_reset(now)
    allowed = get_settings().hoyolab_access
    return [
        HoyolabLink.auto_checkin,
        HoyolabLink.checkin_status == FeatureStatus.ACTIVE,
        HoyolabLink.game_uid.is_not(None),
        HoyolabLink.next_checkin_at < tomorrow,
        or_(HoyolabLink.last_checkin_day.is_(None), HoyolabLink.last_checkin_day < today),
        or_(HoyolabLink.paused_until.is_(None), HoyolabLink.paused_until < tomorrow),
        *([] if allowed.everybody else [User.discord_id.in_(allowed.discord_ids)]),
    ]


def today(session: Session, now: datetime) -> Budget:
    settings = get_settings()
    total = settings.hoyolab_requests_per_day
    row = session.get(HoyolabWorker, 1, populate_existing=True)
    current = row is not None and row.calls_day == hoyolab_schedule.day_of(now)
    spent, on_checkins, on_links = (
        (row.calls_today, row.checkin_calls_today, row.verify_calls_today) if current else (0, 0, 0)
    )
    unfinished = (
        select(func.count())
        .select_from(HoyolabLink)
        .join(User, User.id == HoyolabLink.user_id)
        .where(*still_to_check_in(now))
    )
    waiting = session.scalar(unfinished) or 0
    return Budget(
        left=max(0, total - spent),
        for_checkins=max(
            0,
            int(total * settings.hoyolab_checkin_share) - on_checkins,
            waiting * cost_of(JobKind.CHECKIN),
        ),
        for_links=max(0, int(total * settings.hoyolab_verify_share) - on_links),
        waiting=waiting,
    )


def checkins_beyond(places: int, now: datetime) -> Select[tuple[HoyolabLink, HoyolabJob]]:
    by_hand = select(HoyolabJob.user_id).where(
        HoyolabJob.kind == JobKind.CHECKIN,
        HoyolabJob.source != JobSource.AUTO,
        HoyolabJob.state == JobState.QUEUED,
    )
    waiting_since = func.coalesce(HoyolabJob.created_at, HoyolabLink.next_checkin_at)
    return (
        select(HoyolabLink, HoyolabJob)
        .join(User, User.id == HoyolabLink.user_id)
        .outerjoin(
            HoyolabJob,
            (HoyolabJob.user_id == HoyolabLink.user_id)
            & (HoyolabJob.kind == JobKind.CHECKIN)
            & (HoyolabJob.source == JobSource.AUTO)
            & (HoyolabJob.state == JobState.QUEUED),
        )
        .where(*still_to_check_in(now), HoyolabLink.user_id.not_in(by_hand))
        .order_by(
            HoyolabLink.checkin_skipped_day.desc().nulls_last(), waiting_since, HoyolabLink.user_id
        )
        .offset(places)
        .with_for_update(of=HoyolabLink, skip_locked=True)
    )
