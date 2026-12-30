from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Request
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    get_principal,
    require_actor,
    require_writer_request,
    write_limiter,
)
from app.services import code_reports, notify
from app.services.editing import Actor

router = APIRouter(prefix="/api/editor/codes", tags=["codes"])

CODE = Path(pattern=r"^[A-Za-z0-9]{1,32}$")


def _caller(request: Request) -> str:
    peer = request.client.host if request.client else "?"
    return request.headers.get("x-real-ip") or peer


@router.post("/{code}/report")
def report(
    request: Request,
    tasks: BackgroundTasks,
    code: str = CODE,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal is not None:
        check_csrf(request, principal)
        reporter = f"user:{principal.actor.user_id}"
    else:
        reporter = f"ip:{_caller(request)}"
    key = code_reports.reporter_hash(reporter)
    write_limiter.check(f"code-report:{key}", code_reports.REPORTS_PER_MINUTE)
    write_limiter.check(
        f"code-report-day:{key}",
        code_reports.REPORTS_PER_DAY,
        window=code_reports.DAY_SECONDS,
    )
    summary = code_reports.report(db, code, reporter=reporter)
    if summary["reports"] == 1:
        tasks.add_task(
            notify.send,
            notify.code_report_message(summary["code"], get_settings().frontend_url),
        )
    return {"reported": summary["code"]}


@router.get("/reports")
def reports(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return code_reports.open_reports(db, actor)


@router.post("/{code}/reports/clear")
def clear_reports(
    code: str = CODE,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    code_reports.clear(db, actor, code)
    return {"cleared": code.upper()}


@router.post("/{code}/expire")
def expire_code(
    code: str = CODE,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return code_reports.expire(db, actor, code)
