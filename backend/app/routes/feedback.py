from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_session
from app.deps import require_actor, write_limiter
from app.services import uninstall
from app.services.editing import Actor

router = APIRouter(prefix="/api", tags=["feedback"])

SUBMISSIONS_PER_MINUTE = 5


class UninstallIn(BaseModel):
    reason: str | None = Field(None, max_length=40)
    reason_detail: str | None = Field(None, alias="reasonDetail", max_length=2000)
    rating: int | None = None
    improvement: str | None = Field(None, max_length=4000)
    would_return: str | None = Field(None, alias="wouldReturn", max_length=10)
    app_version: str | None = Field(None, alias="appVersion", max_length=80)
    lang: str | None = Field(None, max_length=16)


def _caller(request: Request) -> str:
    peer = request.client.host if request.client else "-"
    return request.headers.get("x-real-ip") or peer


@router.post("/editor/uninstall-feedback")
def submit(body: UninstallIn, request: Request, db: Session = Depends(get_session)) -> Response:
    write_limiter.check(f"uninstall:{_caller(request)}", SUBMISSIONS_PER_MINUTE)
    uninstall.save(
        db,
        reason=body.reason,
        reason_detail=body.reason_detail,
        rating=body.rating,
        improvement=body.improvement,
        would_return=body.would_return,
        app_version=body.app_version,
        lang=body.lang,
    )
    db.commit()
    return Response(status_code=204)


@router.get("/editor/uninstall-feedback")
def results(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return uninstall.summary(db, actor)
