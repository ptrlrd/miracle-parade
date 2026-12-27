import hashlib
import random
import uuid
from datetime import date, datetime, time, timedelta, timezone

ROLLOVER_ZONE = timezone(timedelta(hours=8))
DAY = timedelta(days=1)
FIRST_CHECKIN = timedelta(minutes=30)
SPREAD = timedelta(hours=14)
JITTER_SECONDS = 600
SOON_SECONDS = (60, 600)
REQUEST_GAP_SECONDS = (4.0, 9.0)

chance = random.SystemRandom()


def day_of(now: datetime) -> date:
    return now.astimezone(ROLLOVER_ZONE).date()


def day_start(day: date) -> datetime:
    return datetime.combine(day, time(), ROLLOVER_ZONE)


def next_reset(now: datetime) -> datetime:
    return day_start(day_of(now) + DAY)


def slot(user_id: uuid.UUID) -> timedelta:
    number = int.from_bytes(hashlib.sha256(user_id.bytes).digest()[:8])
    return timedelta(seconds=number % int(SPREAD.total_seconds()))


def checkin_on(user_id: uuid.UUID, day: date, rng: random.Random = chance) -> datetime:
    jitter = timedelta(seconds=rng.uniform(0, JITTER_SECONDS))
    return day_start(day) + FIRST_CHECKIN + slot(user_id) + jitter


def checkin_tomorrow(user_id: uuid.UUID, now: datetime, rng: random.Random = chance) -> datetime:
    return checkin_on(user_id, day_of(now) + DAY, rng)


def next_checkin(
    user_id: uuid.UUID, now: datetime, last_day: date | None, rng: random.Random = chance
) -> datetime:
    if last_day is not None and last_day >= day_of(now):
        return checkin_tomorrow(user_id, now, rng)
    soon = now + timedelta(seconds=rng.uniform(*SOON_SECONDS))
    return max(checkin_on(user_id, day_of(now), rng), soon)


def after_reset(now: datetime, rng: random.Random = chance) -> datetime:
    return next_reset(now) + timedelta(seconds=rng.uniform(0, JITTER_SECONDS))


def tomorrow_early(now: datetime, rng: random.Random = chance) -> datetime:
    jitter = timedelta(seconds=rng.uniform(0, 3600))
    return next_reset(now) + FIRST_CHECKIN + jitter
