import uuid
from collections.abc import Collection, Mapping
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import case, delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import HoyolabJob, HoyolabLink, HoyolabWorker, User
from app.services import (
    hoyolab_budget,
    hoyolab_codes,
    hoyolab_notices,
    hoyolab_schedule,
    hoyolab_usage,
    hoyolab_vault,
)
from app.services.code_feed import CODE
from app.services.editing import SCOPE_HOYOLAB, Actor, Forbidden, ServiceError
from app.services.hoyolab_consent import DISCORD_CONSENT_VERSION
from app.services.hoyolab_cookies import CookieError, HoyolabCookies, parse_cookies
from app.services.hoyolab_states import (
    FINAL_FOR_CODE,
    NEEDS_A_NEW_LINK,
    RESUMABLE,
    UNFINISHED,
    Feature,
    FeatureStatus,
    JobKind,
    JobSource,
    JobState,
    LinkSource,
    Notify,
)
from app.services.hoyolab_vault import SealedCookies, VaultError

CONSENT_VERSION = 1
MANUAL_RUNS_PER_DAY = 3
REQUESTS_PER_DAY = 40
LINKS_PER_DAY = 5
BOT_ACTIONS_PER_MINUTE = 10
BOT_LOOKUPS_PER_MINUTE = 120
BOT_REQUESTS_PER_MINUTE = 3000
SITE_LOOKUPS_PER_MINUTE = 120
JOBS_SHOWN = 20
CODES_SHOWN = 50
JOBS_PER_LOOKUP = 50
WORKER_STALE = timedelta(minutes=5)

COOKIE_MESSAGES = {
    "stoken_refused": "Leave out the cookie named stoken. It is never needed.",
    "missing_checkin_cookies": "The cookies for the daily check-in are missing.",
    "missing_redeem_cookies": "The cookies for redeeming codes are missing.",
    "different_accounts": "Those cookies belong to two different accounts.",
    "invalid_value": "One of the cookies does not look right. Copy it again.",
}


class HoyolabRefusal(ServiceError):
    def __init__(self, status: int, reason: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.reason = reason

    def details(self) -> dict[str, str]:
        reset = hoyolab_schedule.next_reset(datetime.now(UTC))
        return {"reason": self.reason, "resetsAt": reset.isoformat()}


def available_to(discord_id: str | None) -> bool:
    settings = get_settings()
    if not (settings.hoyolab_enabled and settings.hoyolab_public_key and discord_id):
        return False
    return settings.hoyolab_access.includes(discord_id)


def who_can_link() -> str:
    settings = get_settings()
    if not settings.hoyolab_enabled:
        return "HoYoLAB links are switched off"
    if not settings.hoyolab_public_key:
        return "HoYoLAB links are on, but nobody can link: MP_HOYOLAB_PUBLIC_KEY is empty"
    access = settings.hoyolab_access
    if access.everybody:
        who = "everybody can link"
    elif access.discord_ids:
        who = f"only listed Discord accounts can link ({len(access.discord_ids)})"
    else:
        who = "nobody can link: MP_HOYOLAB_ALLOWED_DISCORD_IDS is empty"
    ignored = f" ({access.unreadable} unreadable entries ignored)" if access.unreadable else ""
    return f"HoYoLAB links are on, and {who}{ignored}"


def not_available() -> HoyolabRefusal:
    return HoyolabRefusal(403, "not_available", "HoYoLAB links are not available to you.")


def require_available(user: User) -> None:
    if not available_to(user.discord_id):
        raise not_available()


def require_link_bot(actor: Actor) -> None:
    if not actor.is_bot or SCOPE_HOYOLAB not in actor.scopes:
        raise Forbidden("This API key lacks the hoyolab:link scope.")


def person(session: Session, discord_id: str) -> User | None:
    return session.scalar(select(User).where(User.discord_id == discord_id, User.is_bot.is_(False)))


def unlink(session: Session, user_id: uuid.UUID) -> bool:
    hoyolab_usage.forget_past_days(session, datetime.now(UTC), user_id)
    result = session.execute(delete(HoyolabLink).where(HoyolabLink.user_id == user_id))
    return result.rowcount > 0


def rewrap_all(session: Session) -> dict[str, int]:
    report = {"rewrapped": 0, "failed": 0}
    stale = (
        select(HoyolabLink)
        .where(HoyolabLink.key_id != hoyolab_vault.current_key_id(), HoyolabLink.secret != b"")
        .order_by(HoyolabLink.user_id)
        .with_for_update()
    )
    for link in session.scalars(stale):
        try:
            sealed = hoyolab_vault.rewrap(link.user_id, SealedCookies(link.key_id, link.secret))
        except VaultError:
            report["failed"] += 1
            continue
        link.key_id, link.secret = sealed.key_id, sealed.secret
        report["rewrapped"] += 1
    return report


def cookies_from(pasted: str | Mapping[str, str], *, redeem: bool) -> HoyolabCookies:
    reason = None
    try:
        cookies = parse_cookies(pasted)
    except CookieError as refused:
        reason = refused.reason
    else:
        if redeem and not cookies.has_redeem:
            reason = "missing_redeem_cookies"
    if reason is not None:
        raise HoyolabRefusal(422, reason, COOKIE_MESSAGES[reason])
    return cookies


def consent_version(source: str) -> int:
    return DISCORD_CONSENT_VERSION if source == LinkSource.DISCORD else CONSENT_VERSION


def consent_outdated(link: HoyolabLink) -> bool:
    dropped = link.checkin_status == FeatureStatus.LINKED_ELSEWHERE
    return link.consent_version < consent_version(link.source) and not dropped


def feature_statuses(link: HoyolabLink) -> dict[Feature, str]:
    if consent_outdated(link):
        return dict.fromkeys(Feature, FeatureStatus.CONSENT_OUTDATED)
    return {Feature.CHECKIN: link.checkin_status, Feature.REDEEM: link.redeem_status}


CARRIED = (
    "paused_until",
    "checkin_fails",
    "redeem_fails",
    "checkin_tried_day",
    "checkin_skipped_day",
)


def _daily_limit() -> HoyolabRefusal:
    return HoyolabRefusal(429, "daily_limit", "That is enough for today. Try again tomorrow.")


def _replace_earlier(session: Session, user_id: uuid.UUID) -> dict[str, Any]:
    earlier = session.get(HoyolabLink, user_id, with_for_update=True)
    carried = {name: getattr(earlier, name) for name in CARRIED} if earlier else {}
    if earlier is not None:
        session.delete(earlier)
    session.flush()
    return carried


def link_account(
    session: Session,
    user: User,
    cookies: HoyolabCookies,
    *,
    auto_checkin: bool,
    auto_redeem: bool,
    notify: Notify,
    agreed_version: int,
    source: LinkSource = LinkSource.SITE,
) -> HoyolabLink:
    require_available(user)
    if agreed_version != consent_version(source):
        raise HoyolabRefusal(409, "consent_changed", "The terms changed. Read them again.")
    if not auto_checkin and not auto_redeem:
        raise HoyolabRefusal(422, "nothing_chosen", "Turn on the daily check-in or new codes.")
    now = datetime.now(UTC)
    usage = hoyolab_usage.lock(session, user.id, now)
    if usage.links_today >= LINKS_PER_DAY:
        raise HoyolabRefusal(429, "links_used_up", "You have linked too many times today.")
    usage.links_today += 1
    carried = _replace_earlier(session, user.id)
    sealed = hoyolab_vault.seal(user.id, cookies)
    link = HoyolabLink(
        user_id=user.id,
        key_id=sealed.key_id,
        secret=sealed.secret,
        has_redeem=cookies.has_redeem,
        auto_checkin=auto_checkin,
        auto_redeem=auto_redeem,
        notify=notify,
        source=source,
        consent_version=agreed_version,
        consented_at=now,
        **carried,
    )
    session.add(link)
    session.flush()
    _queue(session, link, JobKind.VERIFY, JobSource(source), now)
    return link


def _queue(
    session: Session,
    link: HoyolabLink,
    kind: JobKind,
    source: JobSource,
    now: datetime,
    code: str | None = None,
) -> HoyolabJob:
    job = HoyolabJob(user_id=link.user_id, kind=kind, source=source, code=code, created_at=now)
    session.add(job)
    session.flush()
    return job


def _locked_link(session: Session, user: User | None) -> HoyolabLink:
    link = None
    if user is not None:
        require_available(user)
        link = session.get(HoyolabLink, user.id, populate_existing=True)
    if link is not None:
        hoyolab_usage.lock(session, user.id, datetime.now(UTC))
        link = session.get(HoyolabLink, user.id, with_for_update=True, populate_existing=True)
    if link is None:
        raise HoyolabRefusal(404, "not_linked", "No HoYoLAB account is linked.")
    return link


def change_settings(
    session: Session,
    user: User | None,
    *,
    auto_checkin: bool | None = None,
    auto_redeem: bool | None = None,
    notify: Notify | None = None,
) -> None:
    link = _locked_link(session, user)
    if auto_redeem and not link.has_redeem:
        raise HoyolabRefusal(
            409, "missing_redeem_cookies", COOKIE_MESSAGES["missing_redeem_cookies"]
        )
    if auto_checkin and not link.auto_checkin:
        link.next_checkin_at = hoyolab_schedule.next_checkin(
            link.user_id, datetime.now(UTC), link.last_checkin_day
        )
    if auto_checkin is not None:
        link.auto_checkin = auto_checkin
    if auto_redeem is not None:
        link.auto_redeem = auto_redeem
    if notify is not None:
        link.notify = notify


def _waiting(
    session: Session, link: HoyolabLink, kind: JobKind, now: datetime, code: str | None = None
) -> list[HoyolabJob]:
    query = select(HoyolabJob).where(
        HoyolabJob.user_id == link.user_id,
        HoyolabJob.kind == kind,
        HoyolabJob.state.in_(UNFINISHED),
    )
    if code is not None:
        query = query.where(HoyolabJob.code == code)
    if kind != JobKind.VERIFY:
        query = query.where(
            (HoyolabJob.source != JobSource.AUTO) | (HoyolabJob.state == JobState.RUNNING)
        )
    return list(session.scalars(query.order_by(HoyolabJob.created_at, HoyolabJob.id)))


def _require_ready(session: Session, link: HoyolabLink, feature: Feature, now: datetime) -> None:
    status = feature_statuses(link)[feature]
    if status == FeatureStatus.PENDING:
        raise HoyolabRefusal(409, "not_ready", "Your link is still being checked.")
    if status != FeatureStatus.ACTIVE:
        raise HoyolabRefusal(409, status, "This is paused for your account.")
    if link.paused_until is not None and link.paused_until > now:
        raise HoyolabRefusal(409, "waiting", "HoYoLAB asked for a break. Try again later.")
    worker = session.get(HoyolabWorker, 1)
    if worker is not None and worker.paused_until is not None and worker.paused_until > now:
        raise HoyolabRefusal(503, "all_paused", "Everything is paused for now. Try again later.")
    kind = JobKind(feature)
    tried_today = link.checkin_tried_day == hoyolab_schedule.day_of(now)
    cost = hoyolab_budget.cost_of(kind, tried_today=tried_today)
    if not hoyolab_budget.today(session, now).fits(kind, cost):
        raise HoyolabRefusal(503, "shared_limit", "The limit for everyone is reached for today.")


def _spend_manual_run(session: Session, link: HoyolabLink, now: datetime) -> None:
    usage = hoyolab_usage.lock(session, link.user_id, now)
    if usage.manual_today >= MANUAL_RUNS_PER_DAY or usage.calls_today >= REQUESTS_PER_DAY:
        raise _daily_limit()
    usage.manual_today += 1


def request_checkin(session: Session, user: User | None, source: JobSource) -> list[HoyolabJob]:
    now = datetime.now(UTC)
    link = _locked_link(session, user)
    waiting = _waiting(session, link, JobKind.CHECKIN, now)
    if waiting:
        return waiting
    _require_ready(session, link, Feature.CHECKIN, now)
    if link.last_checkin_day == hoyolab_schedule.day_of(now):
        raise HoyolabRefusal(409, "already_done", "You are already checked in for today.")
    _spend_manual_run(session, link, now)
    return [_queue(session, link, JobKind.CHECKIN, source, now)]


def request_redeem(
    session: Session, user: User | None, source: JobSource, code: str | None = None
) -> list[HoyolabJob]:
    now = datetime.now(UTC)
    link = _locked_link(session, user)
    wanted = code.strip().upper() if code is not None else None
    if wanted is not None and not CODE.fullmatch(wanted):
        raise HoyolabRefusal(422, "invalid_code", "That does not look like a code.")
    waiting = _waiting(session, link, JobKind.REDEEM, now, wanted)
    if waiting:
        return waiting
    _require_ready(session, link, Feature.REDEEM, now)
    if wanted is None:
        offered = hoyolab_codes.usable_codes(session, now)
    else:
        offered = [wanted] if wanted not in hoyolab_codes.retired(session) else []
    history = hoyolab_codes.histories(session, [link.user_id], offered)[link.user_id]
    codes = hoyolab_codes.untried(offered, history, now, automatic=False)
    if not codes:
        raise HoyolabRefusal(409, "nothing_to_try", "There is no code left to try.")
    _spend_manual_run(session, link, now)
    return [_queue(session, link, JobKind.REDEEM, source, now, each) for each in codes]


def resume(session: Session, user: User | None, source: JobSource) -> None:
    now = datetime.now(UTC)
    link = _locked_link(session, user)
    statuses = feature_statuses(link)
    stopped = [feature for feature, status in statuses.items() if status in RESUMABLE]
    unchecked = FeatureStatus.PENDING in statuses.values()
    if not stopped and not unchecked:
        if NEEDS_A_NEW_LINK.intersection(statuses.values()):
            raise HoyolabRefusal(409, "relink_needed", "Link your account again to go on.")
        raise HoyolabRefusal(409, "nothing_paused", "Nothing is paused.")
    check_again = (
        unchecked or link.game_uid is None or FeatureStatus.NO_ACCOUNT in statuses.values()
    )
    for feature in stopped:
        setattr(link, f"{feature}_fails", 0)
        setattr(link, f"{feature}_unknowns", 0)
        status = FeatureStatus.PENDING if check_again else FeatureStatus.ACTIVE
        setattr(link, f"{feature}_status", status)
    if check_again:
        if not _waiting(session, link, JobKind.VERIFY, now):
            _queue(session, link, JobKind.VERIFY, source, now)
    elif Feature.CHECKIN in stopped and link.auto_checkin:
        link.next_checkin_at = hoyolab_schedule.next_checkin(
            link.user_id, now, link.last_checkin_day
        )


def _when(moment: datetime | None) -> str | None:
    return moment.isoformat() if moment else None


def job_payload(job: HoyolabJob) -> dict[str, Any]:
    return {
        "id": str(job.id),
        "kind": job.kind,
        "source": job.source,
        "code": job.code,
        "state": job.state,
        "result": job.result,
        "createdAt": _when(job.created_at),
        "finishedAt": _when(job.finished_at),
    }


def jobs(session: Session, user: User | None, ids: Collection[uuid.UUID]) -> list[dict[str, Any]]:
    if user is None:
        return []
    query = select(HoyolabJob).where(HoyolabJob.user_id == user.id, HoyolabJob.id.in_(ids))
    found = {job.id: job_payload(job) for job in session.scalars(query)}
    return [found[job_id] for job_id in dict.fromkeys(ids) if job_id in found]


LIMITED = {JobKind.VERIFY: "link", JobKind.CHECKIN: "checkin", JobKind.REDEEM: "redeem"}


def _worker_payload(session: Session, now: datetime) -> dict[str, Any]:
    row = session.get(HoyolabWorker, 1, populate_existing=True)
    beat = row.heartbeat_at if row else None
    held = row.paused_until if row and row.paused_until and row.paused_until > now else None
    budget = hoyolab_budget.today(session, now)
    return {
        "online": beat is not None and now - beat < WORKER_STALE,
        "pausedUntil": _when(held),
        "full": [name for kind, name in LIMITED.items() if not budget.fits(kind)],
        "resetsAt": _when(hoyolab_schedule.next_reset(now)),
    }


def status(session: Session, user: User | None) -> dict[str, Any]:
    now = datetime.now(UTC)
    answer = {
        "available": user is not None and available_to(user.discord_id),
        "consentVersion": CONSENT_VERSION,
        "worker": _worker_payload(session, now),
        "link": None,
    }
    session.flush()
    link = session.get(HoyolabLink, user.id, populate_existing=True) if user else None
    if link is None:
        return answer
    today = hoyolab_schedule.day_of(now)
    unfinished_first = case((HoyolabJob.state.in_(UNFINISHED), 0), else_=1)
    jobs = session.scalars(
        select(HoyolabJob)
        .where(HoyolabJob.user_id == link.user_id)
        .order_by(unfinished_first, HoyolabJob.created_at.desc(), HoyolabJob.id)
        .limit(JOBS_SHOWN)
    )
    usage = hoyolab_usage.today(session, [link.user_id], now).get(link.user_id)
    spent = usage.manual_today if usage else 0
    statuses = feature_statuses(link)
    waiting = link.paused_until if link.paused_until and link.paused_until > now else None
    link_answer = {
        "gameUid": link.game_uid,
        "region": link.region,
        "source": link.source,
        "consentVersion": link.consent_version,
        "linkedAt": _when(link.consented_at),
        "notify": link.notify,
        "pausedUntil": _when(waiting),
        "manualRunsLeft": max(0, MANUAL_RUNS_PER_DAY - spent),
        "checkin": {
            "auto": link.auto_checkin,
            "status": statuses[Feature.CHECKIN],
            "doneToday": link.last_checkin_day == today,
            "skippedToday": link.checkin_skipped_day == today and link.last_checkin_day != today,
            "lastDay": link.last_checkin_day.isoformat() if link.last_checkin_day else None,
            "nextAt": _when(link.next_checkin_at) if link.auto_checkin else None,
        },
        "redeem": {
            "auto": link.auto_redeem,
            "status": statuses[Feature.REDEEM],
            "hasCookies": link.has_redeem,
            "codes": [
                {
                    "code": row.code,
                    "outcome": row.outcome,
                    "final": row.outcome in FINAL_FOR_CODE,
                    "triedAt": _when(row.tried_at),
                    "nextTryAt": _when(row.next_try_at),
                }
                for row in hoyolab_codes.newest(session, link.user_id, CODES_SHOWN)
            ],
        },
        "problems": hoyolab_notices.problems(statuses, verified=link.game_uid is not None),
        "jobs": [job_payload(job) for job in jobs],
    }
    return {**answer, "link": link_answer}
