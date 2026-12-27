import re
import uuid
from collections import defaultdict
from collections.abc import Collection, Iterable
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Dataset, HoyolabRedemption, HoyolabWorker
from app.services.code_feed import CODE, SECTION, TABLE
from app.services.hoyolab_states import FINAL_FOR_CODE, SPENT_CODE

DAY_TEXT = re.compile(r"\d{4}-\d{2}-\d{2}")
ACCOUNTS_TO_RETIRE = 3
MAX_AUTO_ATTEMPTS = 5


def _is_day(value: Any) -> bool:
    return isinstance(value, str) and DAY_TEXT.fullmatch(value) is not None


def _still_open(until: Any, now: datetime) -> bool:
    if not until:
        return True
    if not isinstance(until, str):
        return False
    try:
        end = datetime.fromisoformat(until)
    except ValueError:
        return False
    return (end if end.tzinfo else end.replace(tzinfo=UTC)) >= now


def _is_usable(row: dict[str, Any], now: datetime) -> bool:
    confirmed = row.get("state") == "official" or _is_day(row.get("verified"))
    return confirmed and not _is_day(row.get("claimed")) and _still_open(row.get("until"), now)


def usable_in(table: Any, now: datetime) -> list[str]:
    sections = table.get("sections") if isinstance(table, dict) else None
    rows = next(
        (
            section.get("rows")
            for section in sections or []
            if isinstance(section, dict) and section.get("id") == SECTION
        ),
        None,
    )
    seen: dict[str, bool] = {}
    for row in rows or []:
        code = row.get("code") if isinstance(row, dict) else None
        code = code.upper() if isinstance(code, str) else ""
        if CODE.fullmatch(code):
            seen.setdefault(code, _is_usable(row, now))
    return [code for code, usable in seen.items() if usable]


def worker_row(session: Session, *, lock: bool = False) -> HoyolabWorker:
    row = session.get(HoyolabWorker, 1, with_for_update=lock, populate_existing=lock)
    if row is None:
        row = HoyolabWorker(id=1, calls_today=0, retired_codes={})
        session.add(row)
        session.flush()
    return row


def retired(session: Session) -> set[str]:
    row = session.get(HoyolabWorker, 1)
    return set(row.retired_codes) if row else set()


def usable_codes(session: Session, now: datetime) -> list[str]:
    table = session.get(Dataset, TABLE)
    gone = retired(session)
    return [code for code in usable_in(table.data if table else None, now) if code not in gone]


def untried(
    codes: Iterable[str],
    history: Collection[HoyolabRedemption],
    now: datetime,
    *,
    automatic: bool,
) -> list[str]:
    closed = {
        row.code
        for row in history
        if row.outcome in FINAL_FOR_CODE
        or (automatic and row.attempts >= MAX_AUTO_ATTEMPTS)
        or (automatic and row.next_try_at is not None and row.next_try_at > now)
    }
    return [code for code in codes if code not in closed]


def histories(
    session: Session, user_ids: Collection[uuid.UUID], codes: Collection[str]
) -> dict[uuid.UUID, list[HoyolabRedemption]]:
    found: dict[uuid.UUID, list[HoyolabRedemption]] = defaultdict(list)
    query = select(HoyolabRedemption).where(
        HoyolabRedemption.user_id.in_(user_ids), HoyolabRedemption.code.in_(codes)
    )
    for row in session.scalars(query):
        found[row.user_id].append(row)
    return found


def newest(session: Session, user_id: uuid.UUID, limit: int) -> list[HoyolabRedemption]:
    query = (
        select(HoyolabRedemption)
        .where(HoyolabRedemption.user_id == user_id)
        .order_by(HoyolabRedemption.tried_at.desc().nulls_first(), HoyolabRedemption.code)
        .limit(limit)
    )
    return list(session.scalars(query))


def retire_if_spent(session: Session, code: str, today: date) -> bool:
    reports = session.scalar(
        select(func.count())
        .select_from(HoyolabRedemption)
        .where(HoyolabRedemption.code == code, HoyolabRedemption.outcome.in_(SPENT_CODE))
    )
    if (reports or 0) < ACCOUNTS_TO_RETIRE:
        return False
    row = worker_row(session, lock=True)
    if code in row.retired_codes:
        return False
    row.retired_codes = {**row.retired_codes, code: today.isoformat()}
    return True
