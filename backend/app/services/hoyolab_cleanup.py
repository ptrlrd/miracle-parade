import logging
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, Select, case, delete, exists, not_, or_, select, update
from sqlalchemy.orm import Session, sessionmaker

from app.models import HoyolabJob, HoyolabLink, HoyolabNotice, User
from app.services import hoyolab_notices, hoyolab_usage
from app.services.hoyolab_access import has_access
from app.services.hoyolab_states import FeatureStatus, NoticeKind, Notify

logger = logging.getLogger("miracleparade.hoyolab")

KEPT_FOR = timedelta(days=7)
GRACE = timedelta(days=7)
NOTICE_AFTER = timedelta(days=1)
LONGEST_GAP = timedelta(hours=3)

LINKED_ELSEWHERE = HoyolabLink.checkin_status == FeatureStatus.LINKED_ELSEWHERE


def _owners(*conditions: ColumnElement[bool]) -> Select[tuple]:
    return (
        select(HoyolabLink.user_id)
        .join(User, User.id == HoyolabLink.user_id)
        .where(not_(LINKED_ELSEWHERE), *conditions)
    )


def _forgive_the_readmitted(session: Session) -> None:
    readmitted = session.scalars(
        _owners(HoyolabLink.excluded_since.is_not(None), has_access()).with_for_update(
            of=HoyolabLink
        )
    ).all()
    if not readmitted:
        return
    session.execute(
        delete(HoyolabNotice).where(
            HoyolabNotice.user_id.in_(readmitted),
            HoyolabNotice.kind == NoticeKind.ACCESS_WITHDRAWN,
            HoyolabNotice.delivered_at.is_(None),
        )
    )
    session.execute(
        update(HoyolabLink)
        .where(HoyolabLink.user_id.in_(readmitted))
        .values(excluded_since=None, excluded_seen_at=None)
    )


def _mark_the_excluded(session: Session, now: datetime) -> None:
    unseen = or_(
        HoyolabLink.excluded_since.is_(None), HoyolabLink.excluded_seen_at < now - LONGEST_GAP
    )
    session.execute(
        update(HoyolabLink)
        .where(HoyolabLink.user_id.in_(_owners(not_(has_access()))))
        .values(
            excluded_since=case((unseen, now), else_=HoyolabLink.excluded_since),
            excluded_seen_at=now,
        )
        .execution_options(synchronize_session=False)
    )


def _told() -> ColumnElement[bool]:
    return exists().where(
        HoyolabNotice.user_id == HoyolabLink.user_id,
        HoyolabNotice.kind == NoticeKind.ACCESS_WITHDRAWN,
        HoyolabNotice.created_at >= HoyolabLink.excluded_since,
    )


def _tell_the_excluded(session: Session, now: datetime) -> None:
    untold = select(HoyolabLink).where(
        HoyolabLink.excluded_since <= now - NOTICE_AFTER,
        HoyolabLink.notify != Notify.OFF,
        not_(_told()),
    )
    for link in session.scalars(untold.execution_options(populate_existing=True)):
        deletion = int((link.excluded_since + GRACE).timestamp())
        hoyolab_notices.add(session, link, NoticeKind.ACCESS_WITHDRAWN, now, deletion=deletion)


def _delete_the_excluded(session: Session, now: datetime) -> int:
    deleted = session.execute(
        delete(HoyolabLink)
        .where(
            HoyolabLink.excluded_since <= now - GRACE,
            or_(HoyolabLink.notify == Notify.OFF, _told()),
        )
        .execution_options(synchronize_session=False)
    )
    return deleted.rowcount


def _handle_withdrawn_access(session: Session, now: datetime) -> int:
    _forgive_the_readmitted(session)
    _mark_the_excluded(session, now)
    _tell_the_excluded(session, now)
    session.flush()
    return _delete_the_excluded(session, now)


def run(sessions: sessionmaker[Session], now: datetime) -> int:
    with sessions.begin() as session:
        deleted = _handle_withdrawn_access(session, now)
    if deleted:
        logger.warning("%d links were deleted because access was withdrawn", deleted)
    with sessions.begin() as session:
        session.execute(delete(HoyolabJob).where(HoyolabJob.finished_at < now - KEPT_FOR))
        session.execute(delete(HoyolabNotice).where(HoyolabNotice.created_at < now - KEPT_FOR))
        session.execute(
            delete(HoyolabLink).where(
                LINKED_ELSEWHERE, HoyolabLink.user_id.not_in(select(HoyolabJob.user_id))
            )
        )
    with sessions.begin() as session:
        hoyolab_usage.forget_past_days(session, now)
    return deleted
