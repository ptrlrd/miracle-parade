import hashlib
import hmac
import uuid
from copy import deepcopy
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import CodeReport, Dataset
from app.services.code_feed import ended_stamp
from app.services.editing import Actor, Conflict, NotFound
from app.services.stats import require_admin

DATASET = "redeem-codes"
SECTION = "codes"
CODE_MAX = 32
REPORTS_PER_MINUTE = 5
REPORTS_PER_DAY = 20
DAY_SECONDS = 86400


def reporter_hash(key: str) -> str:
    secret = get_settings().secret_key.encode()
    return hmac.new(secret, f"code-report:{key}".encode(), hashlib.sha256).hexdigest()


def _code_rows(data: dict[str, Any] | None) -> list[dict[str, Any]]:
    return [
        row
        for section in (data or {}).get("sections", [])
        if isinstance(section, dict) and section.get("id") == SECTION
        for row in section.get("rows", [])
        if isinstance(row, dict) and isinstance(row.get("code"), str)
    ]


def known_codes(session: Session) -> set[str]:
    table = session.get(Dataset, DATASET)
    return {row["code"].upper() for row in _code_rows(table.data if table else None)}


def report(session: Session, code: str, *, reporter: str) -> dict[str, Any]:
    wanted = code.upper()
    if len(wanted) > CODE_MAX or wanted not in known_codes(session):
        raise NotFound("Unknown code.")
    key = reporter_hash(reporter)
    known = session.scalar(
        select(CodeReport.id).where(CodeReport.code == wanted, CodeReport.reporter_hash == key)
    )
    if known is not None:
        raise Conflict("You already reported this code.")
    session.add(
        CodeReport(id=uuid.uuid4(), code=wanted, reporter_hash=key, created_at=datetime.now(UTC))
    )
    session.flush()
    count = session.scalar(
        select(func.count()).select_from(CodeReport).where(CodeReport.code == wanted)
    )
    return {"code": wanted, "reports": count or 0}


def open_reports(session: Session, actor: Actor) -> dict[str, Any]:
    require_admin(actor)
    rows = session.execute(
        select(CodeReport.code, func.count(), func.max(CodeReport.created_at))
        .group_by(CodeReport.code)
        .order_by(func.max(CodeReport.created_at).desc())
    ).all()
    return {
        "codes": [
            {"code": code, "reports": count, "lastReportedAt": last.isoformat()}
            for code, count, last in rows
        ]
    }


def clear(session: Session, actor: Actor, code: str) -> None:
    require_admin(actor)
    gone = session.execute(delete(CodeReport).where(CodeReport.code == code.upper()))
    if not gone.rowcount:
        raise NotFound("No reports for that code.")


def _ends_by(until: Any, moment: str) -> bool:
    try:
        end = datetime.fromisoformat(until)
    except (TypeError, ValueError):
        return False
    return (end if end.tzinfo else end.replace(tzinfo=UTC)) <= datetime.fromisoformat(moment)


def expire(session: Session, actor: Actor, code: str) -> dict[str, str]:
    require_admin(actor)
    wanted = code.upper()
    table = session.get(Dataset, DATASET, with_for_update=True)
    data = deepcopy(table.data) if table else None
    row = next((row for row in _code_rows(data) if row["code"].upper() == wanted), None)
    if table is None or row is None:
        raise NotFound("Unknown code.")
    ended = ended_stamp(datetime.now(UTC))
    if not _ends_by(row.get("until"), ended):
        row["until"] = ended
        table.data = data
    session.execute(delete(CodeReport).where(CodeReport.code == wanted))
    return {"expired": wanted, "until": row["until"]}
