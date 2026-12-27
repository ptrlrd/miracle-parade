from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import HoyolabJob
from app.services import hoyolab_codes
from app.services.hoyolab_states import TROUBLE, Skipped

WINDOW = timedelta(hours=1)
DOUBLES_WITHIN = timedelta(days=1)
MOST_DOUBLINGS = 10


@dataclass(frozen=True)
class Tally:
    tried: int
    stopped: int


@dataclass(frozen=True)
class Pause:
    hours: float
    tally: Tally


def tally_since(session: Session, since: datetime) -> Tally:
    tried = distinct(HoyolabJob.user_id)
    row = session.execute(
        select(func.count(tried), func.count(tried).filter(HoyolabJob.result.in_(TROUBLE))).where(
            HoyolabJob.finished_at >= since, HoyolabJob.result.not_in(list(Skipped))
        )
    ).one()
    return Tally(*row)


def _too_many(tally: Tally) -> bool:
    settings = get_settings()
    return (
        tally.stopped >= settings.hoyolab_captcha_accounts
        and tally.stopped >= settings.hoyolab_captcha_share * tally.tried
    )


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
        probe = tally_since(session, resumed_at)
        probing = probe.tried <= settings.hoyolab_probe_accounts
        if probing and probe.stopped >= settings.hoyolab_probe_captchas:
            return _pause(row, probe, now)
        if not probing and now - resumed_at >= WINDOW and result not in TROUBLE:
            row.pauses_in_a_row = 0
            return None
    since = now - WINDOW if resumed_at is None else max(now - WINDOW, resumed_at)
    recent = tally_since(session, since)
    return _pause(row, recent, now) if result in TROUBLE and _too_many(recent) else None


def _pause(row, tally: Tally, now: datetime) -> Pause:
    settings = get_settings()
    doublings = min(row.pauses_in_a_row, MOST_DOUBLINGS)
    hours = min(
        settings.hoyolab_captcha_pause_hours * 2**doublings,
        settings.hoyolab_captcha_pause_max_hours,
    )
    row.pauses_in_a_row += 1
    row.paused_until = now + timedelta(hours=hours)
    row.pause_reason = f"{tally.stopped} of {tally.tried} accounts were stopped"
    return Pause(hours, tally)
