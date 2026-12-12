import html
import re
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Dataset, Entity

SCHEDULE = "starsea-call-schedule"
NOTICE = (
    "https://sg-public-api-static.hoyoverse.com/content_v2_user/app/907f8382b1f64f32/getContent"
)
NOTICE_LANGUAGE = "en-us"
NOTICE_APP = 32
POOL_NOTICE = re.compile(r"limited[-\s]time\s+starsea\s+call", re.IGNORECASE)
LATEST_SERVER_OFFSET = -5
SERVER_TIME = "server"
FIXED_OFFSET = "offset"

_STAMP = r"(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?"
PERIOD = re.compile(
    _STAMP
    + r"\s*(?:[-~–—〜～]|to)\s*"
    + _STAMP
    + r"\s*[(（]\s*(?:(server\s+time)|(?:UTC|GMT)\s*([+-]\s*\d{1,2})(?::?(\d{2}))?)\s*[)）]",
    re.IGNORECASE,
)
PERIOD_HEADING = re.compile(r"event\s+period", re.IGNORECASE)


class PoolDatesError(Exception):
    pass


def notice_text(content: str) -> str:
    spaced = re.sub(r"<\s*(?:br|/p|/div|/li|/h\d)[^>]*>", "\n", content, flags=re.IGNORECASE)
    return html.unescape(re.sub(r"<[^>]+>", " ", spaced)).replace("\xa0", " ")


def _stamp(groups: tuple[str | None, ...]) -> tuple[str, bool]:
    year, month, day, hour, minute, second = groups
    date = f"{int(year):04d}-{int(month):02d}-{int(day):02d}"
    if hour is None:
        return date, False
    return f"{date}T{int(hour):02d}:{int(minute):02d}:{int(second or 0):02d}", True


def parse_period(content: str) -> dict[str, Any] | None:
    text = notice_text(content)
    heading = PERIOD_HEADING.search(text)
    found = PERIOD.search(text, heading.end()) if heading else None
    found = found or PERIOD.search(text)
    if found is None:
        return None
    groups = found.groups()
    start, _ = _stamp(groups[0:6])
    end, timed = _stamp(groups[6:12])
    if not timed:
        end = f"{end}T23:59:59"
    if groups[12]:
        return {"start": start, "end": end, "timeBasis": SERVER_TIME, "utcOffset": None}
    hours = int(groups[13].replace(" ", ""))
    minutes = int(groups[14] or 0)
    offset = hours + (minutes / 60 if hours >= 0 else -minutes / 60)
    offset_value: int | float = int(offset) if offset == int(offset) else offset
    return {"start": start, "end": end, "timeBasis": FIXED_OFFSET, "utcOffset": offset_value}


def ends_at(entry: dict[str, Any]) -> datetime:
    local = datetime.fromisoformat(entry["end"])
    offset = entry.get("utcOffset")
    if entry.get("timeBasis") != FIXED_OFFSET or offset is None:
        offset = LATEST_SERVER_OFFSET
    return (local - timedelta(hours=offset)).replace(tzinfo=UTC)


def names_pool(title: str, name: str) -> bool:
    if not name.strip():
        return False
    pattern = r"(?<!\w)" + r"\s+".join(map(re.escape, name.split())) + r"(?!\w)"
    return re.search(pattern, title, re.IGNORECASE) is not None


def match_notices(pools: dict[str, str], news: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    notices = [
        item
        for item in news
        if item.get("officialId") and POOL_NOTICE.search(item.get("officialTitle") or "")
    ]
    notices.sort(key=lambda item: (item.get("publishedAt") or item.get("date") or ""))
    matched: dict[str, dict[str, Any]] = {}
    for notice in notices:
        for key, name in pools.items():
            if names_pool(notice["officialTitle"], name):
                matched[key] = notice
    return matched


def fetch_notice(notice_id: str, client: httpx.Client) -> str:
    try:
        response = client.get(
            NOTICE,
            params={"iInfoId": notice_id, "sLangKey": NOTICE_LANGUAGE, "iAppId": NOTICE_APP},
        )
        response.raise_for_status()
        body = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise PoolDatesError(f"could not read notice {notice_id}: {exc}") from exc
    if body.get("retcode") != 0:
        raise PoolDatesError(f"notice {notice_id} answered retcode {body.get('retcode')}")
    return str((body.get("data") or {}).get("sContent") or "")


def _pools(session: Session) -> dict[str, str]:
    rows = session.scalars(select(Entity).where(Entity.kind == "banner"))
    return {row.key: (row.name or {}).get("eng") or "" for row in rows}


def load_schedule(session: Session) -> dict[str, dict[str, Any]]:
    row = session.get(Dataset, SCHEDULE)
    return dict(row.data) if row and isinstance(row.data, dict) else {}


def sync_pool_dates(session: Session, client: httpx.Client | None = None) -> dict[str, Any]:
    own = client is None
    client = client or httpx.Client(timeout=20, headers={"User-Agent": "Mozilla/5.0"})
    news_row = session.get(Dataset, "news")
    news = news_row.data if news_row and isinstance(news_row.data, list) else []
    matched = match_notices(_pools(session), news)
    schedule = load_schedule(session)
    periods: dict[str, dict[str, Any] | None] = {}
    failed: list[str] = []
    unparsed: list[str] = []
    try:
        for notice in {n["officialId"]: n for n in matched.values()}.values():
            notice_id = str(notice["officialId"])
            try:
                periods[notice_id] = parse_period(fetch_notice(notice_id, client))
            except PoolDatesError:
                failed.append(notice_id)
                continue
            if periods[notice_id] is None:
                unparsed.append(notice_id)
    finally:
        if own:
            client.close()
    dated = 0
    for key, notice in matched.items():
        period = periods.get(str(notice["officialId"]))
        if period is None:
            continue
        schedule[key] = {
            **period,
            "noticeId": str(notice["officialId"]),
            "noticeTitle": notice.get("officialTitle"),
            "noticeUrl": notice.get("sourceUrl"),
        }
        dated += 1
    row = session.get(Dataset, SCHEDULE)
    if row is None:
        session.add(Dataset(key=SCHEDULE, data=schedule))
    elif row.data != schedule:
        row.data = schedule
    session.flush()
    if matched and not dated and (failed or unparsed):
        raise PoolDatesError(f"no pool notice could be read (failed {failed}, unparsed {unparsed})")
    return {"matched": len(matched), "dated": dated, "failed": failed, "unparsed": unparsed}


def scheduled(payload: dict[str, Any], entry: dict[str, Any] | None) -> dict[str, Any]:
    if not entry or not entry.get("end"):
        return payload
    schedule = {
        "start": entry.get("start"),
        "end": entry["end"],
        "timeBasis": entry.get("timeBasis", SERVER_TIME),
        "utcOffset": entry.get("utcOffset"),
        "endsAt": ends_at(entry).isoformat(),
        "noticeId": entry.get("noticeId"),
        "noticeUrl": entry.get("noticeUrl"),
    }
    return {**payload, "schedule": schedule}


def status_now(payload: dict[str, Any], now: datetime | None = None) -> str:
    schedule = payload.get("schedule")
    if not isinstance(schedule, dict) or not schedule.get("endsAt"):
        return payload.get("status") or "current"
    now = now or datetime.now(UTC)
    return "past" if now >= datetime.fromisoformat(schedule["endsAt"]) else "current"


def dated(
    payload: dict[str, Any], entry: dict[str, Any] | None, now: datetime | None = None
) -> dict[str, Any]:
    out = scheduled(payload, entry)
    if out is payload:
        return payload
    return {**out, "status": status_now(out, now)}
