import asyncio
import logging
import random
import signal
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, NamedTuple

from sqlalchemy import Case, and_, case, delete, func, or_, select, text
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.models import (
    HoyolabJob,
    HoyolabLink,
    HoyolabNotice,
    HoyolabRedemption,
    HoyolabUsage,
    User,
)
from app.services import (
    hoyolab_budget,
    hoyolab_codes,
    hoyolab_links,
    hoyolab_outcomes,
    hoyolab_safety,
    hoyolab_schedule,
    hoyolab_usage,
    hoyolab_vault,
    notify,
)
from app.services.hoyolab_client import HoyolabClient, Outcome
from app.services.hoyolab_cookies import HoyolabCookies
from app.services.hoyolab_links import REQUESTS_PER_DAY, available_to
from app.services.hoyolab_pace import Clock, Pace
from app.services.hoyolab_states import (
    UNFINISHED,
    FeatureStatus,
    JobKind,
    JobSource,
    JobState,
    LinkSource,
    Result,
    Skipped,
)
from app.services.hoyolab_vault import SealedCookies, VaultError

logger = logging.getLogger("miracleparade.hoyolab")

IDLE_SECONDS = 5
PLAN_EVERY = timedelta(seconds=60)
PURGE_EVERY = timedelta(hours=1)
KEPT_FOR = timedelta(days=7)
CODE_GAP_SECONDS = (20.0, 40.0)
AUTO_CODES_PER_DAY = 10
OVERDUE = timedelta(minutes=30)
KEY_WAIT = timedelta(hours=1)
WORKER_LOCK = 176_056


class JobGone(Exception):
    pass


class LimitReached(Exception):
    def __init__(self, limit: Skipped) -> None:
        super().__init__(limit.value)
        self.limit = limit


class Held(Exception):
    pass


@dataclass(frozen=True)
class Work:
    job_id: uuid.UUID
    user_id: uuid.UUID
    kind: str
    code: str | None = None
    game_uid: str | None = None
    region: str | None = None
    cookies: HoyolabCookies | None = field(default=None, repr=False)
    tried_today: bool = False


def _message(content: str) -> dict[str, Any]:
    return {"content": content, "allowed_mentions": {"parse": []}}


class Locked(NamedTuple):
    job: HoyolabJob
    link: HoyolabLink
    usage: HoyolabUsage


def _lock(session: Session, work: Work, now: datetime) -> Locked | None:
    if session.get(HoyolabLink, work.user_id, populate_existing=True) is None:
        return None
    usage = hoyolab_usage.lock(session, work.user_id, now)
    link = session.get(HoyolabLink, work.user_id, with_for_update=True, populate_existing=True)
    job = session.get(HoyolabJob, work.job_id, with_for_update=True, populate_existing=True)
    return Locked(job, link, usage) if job is not None and link is not None else None


def _turn(now: datetime) -> Case[int]:
    by_hand = HoyolabJob.source != JobSource.AUTO
    checkin = HoyolabJob.kind == JobKind.CHECKIN
    return case(
        (HoyolabJob.kind == JobKind.VERIFY, 0),
        (and_(checkin, by_hand), 1),
        (and_(checkin, HoyolabJob.created_at < now - OVERDUE), 2),
        (by_hand, 3),
        (checkin, 4),
        else_=5,
    )


class Worker:
    def __init__(
        self,
        sessions: sessionmaker[Session],
        clock: Clock,
        rng: random.Random = hoyolab_schedule.chance,
        alert: Callable[[dict[str, Any]], None] = notify.send,
    ) -> None:
        self._sessions = sessions
        self._clock = clock
        self._rng = rng
        self._alert = alert
        self._pace = Pace(clock, rng)
        self._planned_at: datetime | None = None
        self._purged_at: datetime | None = None

    async def run(self) -> None:
        self.recover()
        while not self._clock.stopping:
            if not await self.tick():
                await self._clock.sleep(IDLE_SECONDS)

    def recover(self) -> None:
        with self._sessions.begin() as session:
            running = session.scalars(
                select(HoyolabJob).where(HoyolabJob.state == JobState.RUNNING)
            ).all()
            cut_short = [Work(job.id, job.user_id, job.kind) for job in running]
        for work in cut_short:
            self._settle(work, Outcome(Result.TIMEOUT))

    async def tick(self) -> bool:
        now = self._clock.now()
        with self._sessions.begin() as session:
            row = hoyolab_codes.worker_row(session, lock=True)
            row.heartbeat_at = now
            held = row.paused_until is not None and row.paused_until > now
        if self._purged_at is None or now - self._purged_at >= PURGE_EVERY:
            self._purged_at = now
            self._purge(now)
        if held:
            return False
        if self._planned_at is None or now - self._planned_at >= PLAN_EVERY:
            self._planned_at = now
            self._plan(now)
        return await self._run_next()

    def _purge(self, now: datetime) -> None:
        with self._sessions.begin() as session:
            session.execute(delete(HoyolabJob).where(HoyolabJob.finished_at < now - KEPT_FOR))
            session.execute(delete(HoyolabNotice).where(HoyolabNotice.created_at < now - KEPT_FOR))
            session.execute(
                delete(HoyolabLink).where(
                    HoyolabLink.checkin_status == FeatureStatus.LINKED_ELSEWHERE,
                    HoyolabLink.user_id.not_in(select(HoyolabJob.user_id)),
                )
            )
        with self._sessions.begin() as session:
            hoyolab_usage.forget_past_days(session, now)

    def _plan(self, now: datetime) -> None:
        with self._sessions.begin() as session:
            self._ask_for_consent(session, now)
            self._plan_checkins(session, now)
            self._skip_checkins_beyond_today(session, now)
            self._plan_codes(session, now)

    def _ask_for_consent(self, session: Session, now: datetime) -> None:
        rows = session.execute(
            select(HoyolabLink, User.discord_id)
            .join(User, User.id == HoyolabLink.user_id)
            .where(
                or_(
                    *(
                        and_(
                            HoyolabLink.source == source,
                            HoyolabLink.consent_version < hoyolab_links.consent_version(source),
                        )
                        for source in LinkSource
                    )
                ),
                HoyolabLink.checkin_status != FeatureStatus.CONSENT_OUTDATED,
            )
            .with_for_update(of=HoyolabLink, skip_locked=True)
        )
        for link, discord_id in rows:
            if hoyolab_links.consent_outdated(link) and available_to(discord_id):
                hoyolab_outcomes.pause_link(session, link, FeatureStatus.CONSENT_OUTDATED, now)

    def _idle_links(self, session: Session, kind: JobKind, now: datetime, *wanted) -> list:
        busy = select(HoyolabJob.user_id).where(
            HoyolabJob.kind == kind, HoyolabJob.state.in_(UNFINISHED)
        )
        rows = session.execute(
            select(HoyolabLink, User.discord_id)
            .join(User, User.id == HoyolabLink.user_id)
            .where(
                or_(HoyolabLink.paused_until.is_(None), HoyolabLink.paused_until <= now),
                HoyolabLink.game_uid.is_not(None),
                HoyolabLink.user_id.not_in(busy),
                *wanted,
            )
            .with_for_update(of=HoyolabLink, skip_locked=True)
        )
        return [link for link, discord_id in rows if available_to(discord_id)]

    def _plan_checkins(self, session: Session, now: datetime) -> None:
        due = self._idle_links(
            session,
            JobKind.CHECKIN,
            now,
            HoyolabLink.auto_checkin,
            HoyolabLink.checkin_status == FeatureStatus.ACTIVE,
            HoyolabLink.next_checkin_at <= now,
        )
        for link in sorted(due, key=lambda link: link.next_checkin_at):
            self._queue(session, link, JobKind.CHECKIN, link.next_checkin_at)

    def _skip_checkins_beyond_today(self, session: Session, now: datetime) -> None:
        budget = hoyolab_budget.today(session, now)
        places = budget.checkins_before(hoyolab_schedule.next_reset(now) - now)
        if budget.waiting <= places:
            return
        beyond = session.execute(hoyolab_budget.checkins_beyond(places, now)).all()
        for link, job in beyond:
            waiting = job or self._queue(session, link, JobKind.CHECKIN, link.next_checkin_at)
            hoyolab_outcomes.skip_checkin_today(session, waiting, link, now, self._rng)
        logger.warning("%d check-ins do not fit into today", len(beyond))

    def _plan_codes(self, session: Session, now: datetime) -> None:
        usable = hoyolab_codes.usable_codes(session, now)
        if not usable:
            return
        ready = self._idle_links(
            session,
            JobKind.REDEEM,
            now,
            HoyolabLink.auto_redeem,
            HoyolabLink.redeem_status == FeatureStatus.ACTIVE,
        )
        user_ids = [link.user_id for link in ready]
        history = hoyolab_codes.histories(session, user_ids)
        usage = hoyolab_usage.today(session, user_ids, now)
        for link in ready:
            spent = usage[link.user_id].codes_today if link.user_id in usage else 0
            codes = hoyolab_codes.untried(usable, history[link.user_id], now, automatic=True)
            for code in codes[: max(0, AUTO_CODES_PER_DAY - spent)]:
                self._queue(session, link, JobKind.REDEEM, now, code)

    def _queue(
        self,
        session: Session,
        link: HoyolabLink,
        kind: JobKind,
        since: datetime,
        code: str | None = None,
    ) -> HoyolabJob:
        job = HoyolabJob(
            user_id=link.user_id,
            kind=kind,
            source=JobSource.AUTO,
            code=code,
            created_at=since,
        )
        session.add(job)
        return job

    async def _run_next(self) -> bool:
        work = self._take()
        if work is None:
            return False
        if work.cookies is None:
            return True
        try:
            outcome = await self._perform(work)
        except JobGone:
            logger.info("A %s job ended because its link was removed", work.kind)
        except LimitReached as reached:
            self._over_limit(work, reached.limit)
        except Held:
            self._put_back(work)
        else:
            self._settle(work, outcome)
        return True

    def _take(self) -> Work | None:
        now = self._clock.now()
        with self._sessions.begin() as session:
            row = session.execute(
                select(HoyolabJob.id, HoyolabJob.user_id, HoyolabJob.kind)
                .where(
                    HoyolabJob.state == JobState.QUEUED,
                    or_(HoyolabJob.not_before.is_(None), HoyolabJob.not_before <= now),
                )
                .order_by(
                    _turn(now),
                    HoyolabJob.created_at,
                    HoyolabJob.id,
                )
                .limit(1)
            ).first()
            if row is None:
                return None
            work = Work(*row)
            locked = _lock(session, work, now)
            if locked is None or locked.job.state != JobState.QUEUED:
                return work
            return self._prepare(session, locked, now) or work

    def _prepare(self, session: Session, locked: Locked, now: datetime) -> Work | None:
        job, link, usage = locked
        skip = self._reason_to_skip(session, job, link, now)
        if skip is not None:
            state = JobState.DONE if skip == Result.ALREADY_DONE else JobState.FAILED
            hoyolab_outcomes.finish(job, state, skip, now)
            return None
        if job.kind == JobKind.VERIFY and link.paused_until and link.paused_until > now:
            hoyolab_outcomes.postpone(job, link.paused_until)
            return None
        if job.kind == JobKind.REDEEM:
            free_at = self._next_code_at(session, link, now)
            if free_at is not None:
                hoyolab_outcomes.postpone(job, free_at)
                return None
        tried_today = link.checkin_tried_day == hoyolab_schedule.day_of(now)
        limit = self._limit_in_the_way(session, job, usage, now, tried_today)
        if limit is not None:
            self._put_off(session, locked, limit, now)
            return None
        try:
            cookies = hoyolab_vault.unseal(link.user_id, SealedCookies(link.key_id, link.secret))
        except VaultError as failure:
            logger.error("A link could not be opened: %s", failure.reason)
            if failure.reason == "unknown_key":
                hoyolab_outcomes.postpone(job, now + KEY_WAIT)
            else:
                rejected = Outcome(Result.COOKIES_REJECTED)
                hoyolab_outcomes.settle(session, job, link, rejected, now, self._rng)
            return None
        job.state, job.started_at, job.result = JobState.RUNNING, now, None
        if job.kind == JobKind.CHECKIN:
            link.checkin_tried_day = hoyolab_schedule.day_of(now)
        if job.kind == JobKind.REDEEM and job.source == JobSource.AUTO:
            usage.codes_today += 1
        return Work(
            job.id,
            link.user_id,
            job.kind,
            job.code,
            link.game_uid,
            link.region,
            cookies,
            tried_today,
        )

    def _limit_in_the_way(
        self,
        session: Session,
        job: HoyolabJob,
        usage: HoyolabUsage,
        now: datetime,
        tried_today: bool,
    ) -> Skipped | None:
        kind = JobKind(job.kind)
        cost = hoyolab_budget.COST[kind]
        if kind == JobKind.CHECKIN and tried_today:
            cost = hoyolab_budget.COST_AFTER_AN_ATTEMPT
        if usage.calls_today + cost > REQUESTS_PER_DAY:
            return Skipped.DAILY_LIMIT
        if not hoyolab_budget.today(session, now).fits(kind, cost):
            return Skipped.SHARED_LIMIT
        return None

    def _put_off(self, session: Session, locked: Locked, limit: Skipped, now: datetime) -> None:
        job, link, usage = locked
        shared = limit == Skipped.SHARED_LIMIT
        if job.kind == JobKind.VERIFY:
            again = hoyolab_schedule.after_reset(now, self._rng)
            hoyolab_outcomes.postpone(job, again, limit)
        elif job.source != JobSource.AUTO:
            hoyolab_outcomes.finish(job, JobState.FAILED, limit, now)
            if shared and job.kind == JobKind.CHECKIN:
                usage.manual_today = max(0, usage.manual_today - 1)
        elif shared and job.kind == JobKind.CHECKIN:
            hoyolab_outcomes.skip_checkin_today(session, job, link, now, self._rng)
        else:
            again = hoyolab_schedule.tomorrow_early(now, self._rng)
            hoyolab_outcomes.postpone(job, again, limit)

    def _reason_to_skip(
        self, session: Session, job: HoyolabJob, link: HoyolabLink, now: datetime
    ) -> str | None:
        user = session.get(User, link.user_id)
        if user is None or not available_to(user.discord_id):
            return Skipped.NOT_AVAILABLE
        if hoyolab_links.consent_outdated(link):
            return Skipped.PAUSED
        if job.kind == JobKind.VERIFY:
            return None
        automatic = job.source == JobSource.AUTO
        if automatic and not getattr(link, f"auto_{job.kind}"):
            return Skipped.SWITCHED_OFF
        waiting = link.paused_until is not None and link.paused_until > now
        if waiting or getattr(link, f"{job.kind}_status") != FeatureStatus.ACTIVE:
            return Skipped.PAUSED
        if job.kind == JobKind.CHECKIN:
            return self._reason_to_skip_checkin(session, job, link, now)
        history = hoyolab_codes.histories(session, [link.user_id])[link.user_id]
        offered = hoyolab_codes.usable_codes(session, now) if automatic else [job.code]
        gone = hoyolab_codes.retired(session)
        open_codes = hoyolab_codes.untried(offered, history, now, automatic=automatic)
        return None if job.code in open_codes and job.code not in gone else Skipped.NOT_USABLE

    def _reason_to_skip_checkin(
        self, session: Session, job: HoyolabJob, link: HoyolabLink, now: datetime
    ) -> str | None:
        done = link.last_checkin_day == hoyolab_schedule.day_of(now)
        tries = hoyolab_outcomes.unreachable_today(session, job, now)
        if not done and tries < hoyolab_outcomes.UNREACHABLE_PER_DAY:
            return None
        link.next_checkin_at = hoyolab_schedule.checkin_tomorrow(link.user_id, now, self._rng)
        return Result.ALREADY_DONE if done else Skipped.DAILY_LIMIT

    def _next_code_at(self, session: Session, link: HoyolabLink, now: datetime) -> datetime | None:
        last = session.scalar(
            select(func.max(HoyolabRedemption.tried_at)).where(
                HoyolabRedemption.user_id == link.user_id
            )
        )
        shortest = timedelta(seconds=CODE_GAP_SECONDS[0])
        if last is None or now - last >= shortest:
            return None
        return last + timedelta(seconds=self._rng.uniform(*CODE_GAP_SECONDS))

    async def _perform(self, work: Work) -> Outcome:
        async def before_request() -> None:
            await self._pace.wait()
            if self._clock.stopping:
                raise Held
            self._count_request(work)
            self._pace.mark()

        client = HoyolabClient(work.cookies, before_request)
        if work.kind == JobKind.VERIFY:
            return await client.verify_link()
        if work.kind == JobKind.CHECKIN:
            return await client.check_in(read_first=work.tried_today)
        return await client.redeem(work.code, game_uid=work.game_uid, region=work.region)

    def _count_request(self, work: Work) -> None:
        now = self._clock.now()
        with self._sessions.begin() as session:
            locked = _lock(session, work, now)
            if locked is None:
                raise JobGone
            usage = locked.usage
            row = hoyolab_codes.worker_row(session, lock=True)
            row.heartbeat_at = now
            if row.calls_day != hoyolab_schedule.day_of(now):
                row.calls_day = hoyolab_schedule.day_of(now)
                row.calls_today = row.checkin_calls_today = row.verify_calls_today = 0
            if row.paused_until is not None and row.paused_until > now:
                raise Held
            if usage.calls_today >= REQUESTS_PER_DAY:
                raise LimitReached(Skipped.DAILY_LIMIT)
            if row.calls_today >= get_settings().hoyolab_requests_per_day:
                raise LimitReached(Skipped.SHARED_LIMIT)
            usage.calls_today += 1
            row.calls_today += 1
            row.checkin_calls_today += work.kind == JobKind.CHECKIN
            row.verify_calls_today += work.kind == JobKind.VERIFY

    def _put_back(self, work: Work) -> None:
        with self._sessions.begin() as session:
            locked = _lock(session, work, self._clock.now())
            if locked is not None:
                hoyolab_outcomes.postpone(locked.job, None)

    def _over_limit(self, work: Work, limit: Skipped) -> None:
        now = self._clock.now()
        with self._sessions.begin() as session:
            locked = _lock(session, work, now)
            if locked is not None:
                self._put_off(session, locked, limit, now)

    def _settle(self, work: Work, outcome: Outcome) -> None:
        now = self._clock.now()
        alerts = []
        with self._sessions.begin() as session:
            locked = _lock(session, work, now)
            if locked is None:
                logger.info("A %s job ended because its link was removed", work.kind)
            elif hoyolab_outcomes.settle(session, locked.job, locked.link, outcome, now, self._rng):
                alerts.append(
                    f"Redeem code `{locked.job.code}` was reported as {outcome.result} by "
                    f"{hoyolab_codes.ACCOUNTS_TO_RETIRE} linked accounts, so it is no longer "
                    "tried for anyone. The codes table was not changed."
                )
            pause = hoyolab_safety.review(session, outcome.result, now)
            if pause is not None:
                alerts.append(
                    f"HoYoLAB stopped {pause.tally.stopped} of the last {pause.tally.tried} "
                    f'accounts with a captcha or "too many requests", so all check-ins and codes '
                    f"are paused for {pause.hours:g} hours."
                )
        for content in alerts:
            logger.warning(content)
            self._alert(_message(content))


def _log_to_console() -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    ours = logging.getLogger("miracleparade")
    ours.addHandler(handler)
    ours.setLevel(logging.INFO)
    ours.propagate = False


async def _serve(sessions: sessionmaker[Session]) -> None:
    clock = Clock()
    loop = asyncio.get_running_loop()
    for number in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(number, clock.stop)
    engine = sessions.kw["bind"].execution_options(isolation_level="AUTOCOMMIT")
    with engine.connect() as connection:
        take = text("SELECT pg_try_advisory_lock(:key)")
        while not connection.scalar(take, {"key": WORKER_LOCK}):
            await clock.sleep(IDLE_SECONDS)
            if clock.stopping:
                return
        logger.info("The HoYoLAB worker is running")
        await Worker(sessions, clock).run()


def serve(sessions: sessionmaker[Session]) -> int:
    _log_to_console()
    try:
        get_settings().check_hoyolab()
    except RuntimeError as problem:
        logger.error("%s", problem)
        return 1
    logger.info(hoyolab_links.who_can_link())
    if not get_settings().hoyolab_enabled:
        return 0
    try:
        ready = hoyolab_vault.holds_current_key()
    except VaultError as failure:
        logger.error("The HoYoLAB keys cannot be read: %s", failure.reason)
        return 1
    if not ready:
        logger.error("MP_HOYOLAB_PRIVATE_KEYS does not hold the key for MP_HOYOLAB_PUBLIC_KEY")
        return 1
    asyncio.run(_serve(sessions))
    return 0
