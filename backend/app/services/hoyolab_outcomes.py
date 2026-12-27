import logging
import random
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import HoyolabJob, HoyolabLink, HoyolabRedemption
from app.services import hoyolab_codes, hoyolab_notices, hoyolab_schedule, hoyolab_usage
from app.services.hoyolab_notices import WHOLE_LINK
from app.services.hoyolab_states import (
    FINAL_FOR_CODE,
    SPENT_CODE,
    STOPS,
    SUCCESS,
    TROUBLE,
    TRY_CODE_LATER,
    UNREACHABLE,
    Feature,
    FeatureStatus,
    JobKind,
    JobSource,
    JobState,
    NoticeKind,
    Result,
    Skipped,
)

logger = logging.getLogger("miracleparade.hoyolab")

BACK_OFF = (timedelta(hours=1), timedelta(hours=6), timedelta(hours=24))
UNKNOWNS_TO_PAUSE = 3
TROUBLES_PER_DAY = 3
UNREACHABLE_PER_DAY = 2
SECOND_TRY = timedelta(hours=1)
SECOND_VERIFY = timedelta(minutes=10)
CODE_DELAYS = {
    Result.COOLDOWN: timedelta(hours=1),
    Result.NOT_ACTIVE: timedelta(days=1),
    Result.LEVEL_TOO_LOW: timedelta(days=7),
}


def finish(job: HoyolabJob, state: JobState, result: str, now: datetime) -> None:
    job.state, job.result, job.finished_at = state, result, now


def postpone(job: HoyolabJob, until: datetime | None, reason: str | None = None) -> None:
    job.state, job.started_at, job.not_before = JobState.QUEUED, None, until
    job.result = reason


def skip_checkin_today(
    session: Session, job: HoyolabJob, link: HoyolabLink, now: datetime, rng: random.Random
) -> None:
    link.next_checkin_at = hoyolab_schedule.tomorrow_early(now, rng)
    postpone(job, link.next_checkin_at, Skipped.SHARED_LIMIT)
    today = hoyolab_schedule.day_of(now)
    if link.checkin_skipped_day != today:
        link.checkin_skipped_day = today
        reset = int(hoyolab_schedule.next_reset(now).timestamp())
        hoyolab_notices.add(session, link, NoticeKind.CHECKIN_SKIPPED, now, reset=reset)


def unreachable_today(session: Session, job: HoyolabJob, now: datetime) -> int:
    today = hoyolab_schedule.day_start(hoyolab_schedule.day_of(now))
    return session.scalar(
        select(func.count())
        .select_from(HoyolabJob)
        .where(
            HoyolabJob.user_id == job.user_id,
            HoyolabJob.kind == job.kind,
            HoyolabJob.result.in_(UNREACHABLE),
            HoyolabJob.finished_at >= today,
        )
    )


def clear_strikes(link: HoyolabLink, feature: Feature) -> None:
    setattr(link, f"{feature}_fails", 0)
    setattr(link, f"{feature}_unknowns", 0)


def _add_strike(link: HoyolabLink, name: str) -> int:
    setattr(link, name, getattr(link, name) + 1)
    return getattr(link, name)


def _pause(
    session: Session, link: HoyolabLink, feature: Feature, status: FeatureStatus, now: datetime
) -> None:
    if getattr(link, f"{feature}_status") == status:
        return
    setattr(link, f"{feature}_status", status)
    hoyolab_notices.add(session, link, NoticeKind(status), now, feature=feature)


def pause_link(session: Session, link: HoyolabLink, status: FeatureStatus, now: datetime) -> None:
    link.checkin_status = link.redeem_status = status
    hoyolab_notices.add(session, link, NoticeKind(status), now, feature=WHOLE_LINK)


def _back_off(link: HoyolabLink, feature: Feature, now: datetime) -> bool:
    strikes = _add_strike(link, f"{feature}_fails")
    if strikes > len(BACK_OFF):
        return False
    link.paused_until = now + BACK_OFF[strikes - 1]
    return True


def _too_many_unknowns(link: HoyolabLink, feature: Feature) -> bool:
    return _add_strike(link, f"{feature}_unknowns") >= UNKNOWNS_TO_PAUSE


def _stopped_too_often(session: Session, link: HoyolabLink, now: datetime) -> bool:
    usage = hoyolab_usage.lock(session, link.user_id, now)
    usage.troubles_today += 1
    return usage.troubles_today >= TROUBLES_PER_DAY


def _claim_account(session: Session, link: HoyolabLink, outcome) -> bool:
    holder = select(HoyolabLink.user_id).where(
        HoyolabLink.game_uid.in_(outcome.owned_uids), HoyolabLink.user_id != link.user_id
    )
    if session.scalar(holder.limit(1)) is not None:
        return False
    try:
        with session.begin_nested():
            link.game_uid, link.region = outcome.game_uid, outcome.region
    except IntegrityError:
        return False
    return True


def _drop_second_link(session: Session, job: HoyolabJob, link: HoyolabLink, now: datetime) -> None:
    link.game_uid = link.region = None
    link.key_id, link.secret = "", b""
    link.has_redeem = link.auto_checkin = link.auto_redeem = False
    finish(job, JobState.FAILED, Result.LINKED_ELSEWHERE, now)
    pause_link(session, link, FeatureStatus.LINKED_ELSEWHERE, now)


def _settle_verify(session, job, link, outcome, now, rng) -> None:
    result = outcome.result
    if result is Result.OK and not _claim_account(session, link, outcome):
        _drop_second_link(session, job, link, now)
    elif result is Result.OK:
        link.checkin_status = FeatureStatus.ACTIVE
        link.redeem_status = FeatureStatus.ACTIVE if link.has_redeem else FeatureStatus.NO_COOKIES
        clear_strikes(link, Feature.CHECKIN)
        clear_strikes(link, Feature.REDEEM)
        if link.auto_checkin:
            link.next_checkin_at = hoyolab_schedule.next_checkin(
                link.user_id, now, link.last_checkin_day, rng
            )
        if job.not_before is not None:
            hoyolab_notices.add(session, link, NoticeKind.LINK_CHECKED, now)
    elif result in STOPS:
        pause_link(session, link, STOPS[result], now)
    elif result is Result.TOO_FREQUENT:
        if _back_off(link, Feature.CHECKIN, now):
            _queue_again(session, job, link.paused_until, now)
        else:
            pause_link(session, link, FeatureStatus.TOO_FREQUENT, now)
    elif unreachable_today(session, job, now) < UNREACHABLE_PER_DAY and result in UNREACHABLE:
        _queue_again(session, job, now + SECOND_VERIFY, now)
    else:
        hoyolab_notices.add(session, link, NoticeKind.UNREACHABLE, now)


def _queue_again(session: Session, job: HoyolabJob, until: datetime, now: datetime) -> None:
    session.add(
        HoyolabJob(
            user_id=job.user_id,
            kind=job.kind,
            source=job.source,
            created_at=now,
            not_before=until,
        )
    )


def _settle_checkin(session, job, link, outcome, now, rng) -> None:
    result = outcome.result
    if result in STOPS:
        _pause(session, link, Feature.CHECKIN, STOPS[result], now)
        return
    if result is Result.TOO_FREQUENT:
        if _back_off(link, Feature.CHECKIN, now):
            link.next_checkin_at = link.paused_until
        else:
            _pause(session, link, Feature.CHECKIN, FeatureStatus.TOO_FREQUENT, now)
        return
    if result in SUCCESS:
        clear_strikes(link, Feature.CHECKIN)
        link.last_checkin_day = hoyolab_schedule.day_of(job.started_at)
        if job.source == JobSource.AUTO:
            hoyolab_notices.add(session, link, NoticeKind.CHECKIN_RESULT, now, result=result)
        link.next_checkin_at = hoyolab_schedule.next_checkin(
            link.user_id, now, link.last_checkin_day, rng
        )
        return
    if result in UNREACHABLE:
        if unreachable_today(session, job, now) < UNREACHABLE_PER_DAY:
            link.next_checkin_at = now + SECOND_TRY
            return
    elif _too_many_unknowns(link, Feature.CHECKIN):
        _pause(session, link, Feature.CHECKIN, FeatureStatus.UNKNOWN_ANSWER, now)
        return
    link.next_checkin_at = hoyolab_schedule.checkin_tomorrow(link.user_id, now, rng)


def _was_unreachable_today(row: HoyolabRedemption, now: datetime) -> bool:
    return (
        row.outcome in UNREACHABLE
        and row.tried_at is not None
        and hoyolab_schedule.day_of(row.tried_at) == hoyolab_schedule.day_of(now)
    )


def _settle_redeem(session, job, link, outcome, now, rng) -> bool:
    result = outcome.result
    row = session.get(HoyolabRedemption, (link.user_id, job.code))
    if row is None:
        row = HoyolabRedemption(user_id=link.user_id, code=job.code, outcome="", attempts=0)
        session.add(row)
    second_failure = _was_unreachable_today(row, now)
    row.outcome, row.retcode, row.tried_at, row.next_try_at = result, outcome.retcode, now, None
    if result in STOPS:
        _pause(session, link, Feature.REDEEM, STOPS[result], now)
        return False
    if result is Result.TOO_FREQUENT:
        if _back_off(link, Feature.REDEEM, now):
            row.next_try_at = link.paused_until
        else:
            _pause(session, link, Feature.REDEEM, FeatureStatus.TOO_FREQUENT, now)
        return False
    row.attempts += 1
    if result in UNREACHABLE:
        tomorrow = hoyolab_schedule.tomorrow_early(now, rng)
        row.next_try_at = tomorrow if second_failure else now + SECOND_TRY
        return False
    if result not in FINAL_FOR_CODE | TRY_CODE_LATER:
        row.next_try_at = hoyolab_schedule.tomorrow_early(now, rng)
        if _too_many_unknowns(link, Feature.REDEEM):
            _pause(session, link, Feature.REDEEM, FeatureStatus.UNKNOWN_ANSWER, now)
        return False
    clear_strikes(link, Feature.REDEEM)
    if result in TRY_CODE_LATER:
        row.next_try_at = now + CODE_DELAYS[result]
        return False
    if job.source == JobSource.AUTO:
        hoyolab_notices.add(
            session, link, NoticeKind.CODE_RESULT, now, code=job.code, result=result
        )
    session.flush()
    today = hoyolab_schedule.day_of(now)
    return result in SPENT_CODE and hoyolab_codes.retire_if_spent(session, job.code, today)


SETTLE = {
    JobKind.VERIFY: _settle_verify,
    JobKind.CHECKIN: _settle_checkin,
    JobKind.REDEEM: _settle_redeem,
}
COMMON = SUCCESS | STOPS.keys() | UNREACHABLE | {Result.TOO_FREQUENT}
EXPECTED = {
    JobKind.VERIFY: COMMON,
    JobKind.CHECKIN: COMMON,
    JobKind.REDEEM: COMMON | FINAL_FOR_CODE | TRY_CODE_LATER,
}


def settle(
    session: Session, job: HoyolabJob, link: HoyolabLink, outcome, now: datetime, rng: random.Random
) -> bool:
    if outcome.result not in EXPECTED[job.kind]:
        logger.warning("Unknown answer to a %s job: %s", job.kind, outcome.retcode)
    finish(
        job, JobState.DONE if outcome.result in SUCCESS else JobState.FAILED, outcome.result, now
    )
    session.flush()
    if outcome.result in TROUBLE and _stopped_too_often(session, link, now):
        pause_link(session, link, FeatureStatus.STOPPED_TOO_OFTEN, now)
        return False
    return bool(SETTLE[job.kind](session, job, link, outcome, now, rng))
