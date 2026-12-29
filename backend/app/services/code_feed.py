import re
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Dataset, Entity
from app.serialize import public_condition

FEED = "https://hoyo-codes.seria.moe/codes"
GAME = "hyg"
TABLE = "redeem-codes"
SECTION = "codes"
MEMORY = "redeem-codes-feed"
CODE = re.compile(r"^[A-Z0-9]{4,32}$")
REWARD_KINDS = ("currency", "item", "forage", "crop", "critter", "furniture", "clothing")
NUMBER_WORDS = {
    "a": 1,
    "an": 1,
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
    "fifteen": 15,
    "twenty": 20,
    "thirty": 30,
    "fifty": 50,
}
PART = re.compile(r"^\s*(\d[\d,]*|[a-z]+)\s+(.+?)\s*$", re.IGNORECASE)
SPLIT = re.compile(r"\s*(?:,|\band\b|&|\+)\s*", re.IGNORECASE)


class CodesSyncError(Exception):
    pass


def fetch_feed(client: httpx.Client | None = None) -> list[dict[str, Any]]:
    own = client is None
    client = client or httpx.Client(
        timeout=20, headers={"User-Agent": "MiracleParade/1.0 (+https://miracleparade.com)"}
    )
    try:
        response = client.get(FEED, params={"game": GAME})
        response.raise_for_status()
        body = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise CodesSyncError(f"could not read the codes feed: {exc}") from exc
    finally:
        if own:
            client.close()
    codes = body.get("codes") if isinstance(body, dict) else None
    if not isinstance(codes, list):
        raise CodesSyncError("the codes feed had no code list")
    return [c for c in codes if isinstance(c, dict)]


def _amount(word: str) -> int | None:
    word = word.lower().replace(",", "")
    if word.isdigit():
        return int(word)
    return NUMBER_WORDS.get(word)


def _singular_forms(name: str) -> list[str]:
    name = re.sub(r"\s+", " ", name.strip().lower())
    forms = [name]
    if name.endswith("ies"):
        forms.append(name[:-3] + "y")
    if name.endswith("es"):
        forms.append(name[:-2])
    if name.endswith("s"):
        forms.append(name[:-1])
    return forms


def parse_reward(text: str) -> list[tuple[int, str]] | None:
    text = (text or "").strip().rstrip(".")
    if not text:
        return None
    parts = [p for p in SPLIT.split(text) if p.strip()]
    found: list[tuple[int, str]] = []
    for part in parts:
        match = PART.match(part)
        if not match:
            return None
        amount = _amount(match.group(1))
        if amount is None:
            return None
        found.append((amount, match.group(2)))
    return found


def reward_names(session: Session) -> dict[str, dict[str, str]]:
    rows = session.execute(
        select(Entity.name, Entity.kind)
        .where(public_condition(), Entity.kind.in_(REWARD_KINDS))
        .order_by(Entity.catalog_no)
    ).all()
    names: dict[str, dict[str, str]] = {}
    for kind in REWARD_KINDS:
        for name, row_kind in rows:
            english = (name or {}).get("eng")
            if row_kind == kind and english:
                names.setdefault(english.strip().lower(), dict(name))
    return names


def localize_reward(
    text: str, names: dict[str, dict[str, str]]
) -> tuple[dict[str, str] | None, bool]:
    parts = parse_reward(text)
    if not parts:
        return (None, True) if not (text or "").strip() else ({"eng": text.strip()}, False)
    resolved: list[tuple[int, dict[str, str]]] = []
    for amount, raw in parts:
        name = next((names[f] for f in _singular_forms(raw) if f in names), None)
        if name is None:
            return {"eng": text.strip()[:1].upper() + text.strip()[1:]}, False
        resolved.append((amount, name))
    locales = set().union(*(name.keys() for _, name in resolved))
    reward = {
        locale: ", ".join(
            f"{name.get(locale) or name['eng']} ×{amount}" for amount, name in resolved
        )
        for locale in sorted(locales)
    }
    return reward, True


def _code_rows(table: dict[str, Any]) -> list[dict[str, Any]] | None:
    for section in table.get("sections", []):
        if isinstance(section, dict) and section.get("id") == SECTION:
            rows = section.setdefault("rows", [])
            return rows if isinstance(rows, list) else None
    return None


def ended_stamp(now: datetime) -> str:
    day_before = (now.astimezone(UTC) - timedelta(days=1)).date().isoformat()
    return f"{day_before}T23:59:59+00:00"


def merge_feed(
    table: dict[str, Any],
    memory: dict[str, Any],
    feed: list[dict[str, Any]],
    names: dict[str, dict[str, str]],
    now: datetime,
) -> dict[str, Any]:
    rows = _code_rows(table)
    if rows is None:
        raise CodesSyncError("the redeem codes table has no codes section")
    today = now.date().isoformat()
    stamp = now.astimezone(UTC).isoformat(timespec="seconds")
    ended = ended_stamp(now)
    seen: dict[str, Any] = memory.setdefault("seen", {})
    by_code = {
        str(row.get("code", "")).upper(): row
        for row in rows
        if isinstance(row, dict) and row.get("code")
    }
    added: list[dict[str, Any]] = []
    expired: list[str] = []
    for entry in feed:
        code = str(entry.get("code") or "").strip().upper()
        if not CODE.match(code):
            continue
        working = str(entry.get("status") or "").upper() == "OK"
        known = seen.get(code)
        first_time = known is None
        if first_time:
            known = seen[code] = {"firstSeen": today}
        row = by_code.get(code)
        if row is None:
            if not working:
                continue
            reward, matched = localize_reward(str(entry.get("rewards") or ""), names)
            row = {
                "code": code,
                "state": "reported",
                "status": {"eng": "Reported, not yet verified"},
                "firstSeen": known["firstSeen"],
                "checked": today,
                "source": "feed",
            }
            if reward:
                row["reward"] = reward
            rows.insert(0, row)
            by_code[code] = row
            if first_time:
                added.append(
                    {"code": code, "reward": str(entry.get("rewards") or ""), "matched": matched}
                )
            continue
        if working:
            if row.get("source") == "feed":
                row["checked"] = today
            continue
        if row.get("until") and row.get("source") != "feed":
            continue
        until = row.get("until")
        if not until or str(until) > stamp:
            row["until"] = known.setdefault("expiredAt", ended)
            if not known.get("expiredNotified"):
                known["expiredNotified"] = today
                expired.append(code)
    return {"added": added, "expired": expired}


def sync_codes(
    session: Session, client: httpx.Client | None = None, now: datetime | None = None
) -> dict[str, Any]:
    feed = fetch_feed(client)
    if not feed:
        raise CodesSyncError("the codes feed came back empty; nothing was changed")
    table_row = session.get(Dataset, TABLE)
    if table_row is None or not isinstance(table_row.data, dict):
        raise CodesSyncError("there is no redeem codes table yet")
    memory_row = session.get(Dataset, MEMORY)
    memory = dict(memory_row.data) if memory_row and isinstance(memory_row.data, dict) else {}
    memory["seen"] = {k: dict(v) for k, v in (memory.get("seen") or {}).items()}
    table = _copy(table_row.data)
    report = merge_feed(table, memory, feed, reward_names(session), now or datetime.now(UTC))
    if table != table_row.data:
        table_row.data = table
    if memory_row is None:
        session.add(Dataset(key=MEMORY, data=memory))
    elif memory != memory_row.data:
        memory_row.data = memory
    session.flush()
    return report


def _copy(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _copy(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_copy(v) for v in value]
    return value
