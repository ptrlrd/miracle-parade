from datetime import UTC, datetime, timedelta

SERVER_UTC_OFFSET = {"america": -5, "europe": 1, "asia": 8, "tw": 8}
RESET_LOCAL_HOURS = (6,)
PRICE_CHANGE_LOCAL_HOURS = (12, 20)


def _turns(server: str, local_hours: tuple[int, ...], now: datetime) -> list[datetime]:
    offset = timedelta(hours=SERVER_UTC_OFFSET[server])
    midnight = (now.astimezone(UTC) + offset).replace(hour=0, minute=0, second=0, microsecond=0)
    return [
        midnight + timedelta(days=day, hours=hour) - offset
        for day in (-1, 0, 1)
        for hour in local_hours
    ]


def last_turn(server: str, local_hours: tuple[int, ...], now: datetime) -> datetime:
    return max(turn for turn in _turns(server, local_hours, now) if turn <= now)


def next_turn(server: str, local_hours: tuple[int, ...], now: datetime) -> datetime:
    return min(turn for turn in _turns(server, local_hours, now) if turn > now)


def last_reset(server: str, now: datetime | None = None) -> datetime:
    return last_turn(server, RESET_LOCAL_HOURS, now or datetime.now(UTC))


def last_price_change(server: str, now: datetime | None = None) -> datetime:
    return last_turn(server, PRICE_CHANGE_LOCAL_HOURS, now or datetime.now(UTC))
