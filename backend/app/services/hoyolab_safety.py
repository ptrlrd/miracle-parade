from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, distinct, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import HoyolabJob, HoyolabUsage, HoyolabWorker
from app.services import hoyolab_codes, hoyolab_usage
from app.services.hoyolab_states import TROUBLE, Skipped

WINDOW = timedelta(hours=1)
DOUBLES_WITHIN = timedelta(days=1)
COUNTED_ONCE_WITHIN = timedelta(days=1)
MOST_DOUBLINGS = 10


@dataclass(frozen=True)
class Tally:
    tried: int
    stopped: int


@dataclass(frozen=True)
class Pause:
    hours: float
    tally: Tally


def _counted(since: datetime, now: datetime) -> list[ColumnElement[bool]]:
    exempt = select(HoyolabUsage.user_id).where(HoyolabUsage.pause_exempt_until > now)
    return [
        HoyolabJob.finished_at >= since,
        HoyolabJob.result.not_in(list(Skipped)),
        HoyolabJob.user_id.not_in(exempt),
    ]


def tally_since(session: Session, since: datetime, now: datetime) -> Tally:
    tried = distinct(HoyolabJob.user_id)
    row = session.execute(
        select(func.count(tried), func.count(tried).filter(HoyolabJob.result.in_(TROUBLE))).where(
            *_counted(since, now)
        )
    ).one()
    return Tally(*row)


def _too_many(tally: Tally, accounts: int) -> bool:
    share = get_settings().hoyolab_captcha_share
    return tally.stopped >= accounts and tally.stopped >= share * tally.tried


def review(session: Session, result: str, now: datetime) -> Pause | None:
    settings = get_settings()
    row = hoyolab_codes.worker_row(session, lock=True)
    resumed_at = row.paused_until
    if resumed_at is not None and resumed_at > now:
        return None
    if result not in TROUBLE and not row.pauses_in_a_row:
        return None
    if resumed_at is not None and now - resumed_at >= DOUBLES_WITHIN:
        row.pauses_in_a_row = 0
    if row.pauses_in_a_row and resumed_at is not None:
        probe = tally_since(session, resumed_at, now)
        probing = probe.tried <= settings.hoyolab_probe_accounts
        if probing and _too_many(probe, settings.hoyolab_probe_captchas):
            return _pause(session, row, probe, resumed_at, now)
        if not probing and now - resumed_at >= WINDOW and result not in TROUBLE:
            row.pauses_in_a_row = 0
            return None
    since = now - WINDOW if resumed_at is None else max(now - WINDOW, resumed_at)
    recent = tally_since(session, since, now)
    if result in TROUBLE and _too_many(recent, settings.hoyolab_captcha_accounts):
        return _pause(session, row, recent, since, now)
    return None


def _pause(
    session: Session, row: HoyolabWorker, tally: Tally, since: datetime, now: datetime
) -> Pause:
    settings = get_settings()
    doublings = min(row.pauses_in_a_row, MOST_DOUBLINGS)
    hours = min(
        settings.hoyolab_captcha_pause_hours * 2**doublings,
        settings.hoyolab_captcha_pause_max_hours,
    )
    row.pauses_in_a_row += 1
    row.paused_until = now + timedelta(hours=hours)
    row.pause_reason = f"{tally.stopped} of {tally.tried} accounts were stopped"
    stopped = session.scalars(
        select(HoyolabJob.user_id)
        .where(*_counted(since, now), HoyolabJob.result.in_(TROUBLE))
        .distinct()
    ).all()
    hoyolab_usage.exempt_from_pauses(session, stopped, row.paused_until + COUNTED_ONCE_WITHIN, now)
    return Pause(hours, tally)
