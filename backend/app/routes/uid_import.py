from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.db import get_session
from app.deps import Principal, check_csrf, require_principal, write_limiter
from app.services import uid_import
from app.services.editing import Forbidden

router = APIRouter(prefix="/api/editor/uid-import", tags=["uid-import"])


class PreviewIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    uid: str = Field(pattern=r"^[0-9]{6,12}$")


@router.get("/status")
def status(_principal: Principal = Depends(require_principal)) -> dict[str, Any]:
    return {"available": uid_import.enabled()}


@router.post("/preview")
def preview(
    body: PreviewIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal.actor.is_bot:
        raise Forbidden("Importing a player is for people, not bots.")
    check_csrf(request, principal)
    if not uid_import.enabled():
        raise uid_import.UidImportOff("Importing from a UID is switched off.")
    who = str(principal.actor.user_id)
    write_limiter.check(f"uid-import:{who}", uid_import.LOOKUPS_PER_MINUTE)
    write_limiter.check(
        f"uid-import-hour:{who}", uid_import.LOOKUPS_PER_HOUR, window=uid_import.HOUR_SECONDS
    )
    return uid_import.preview(db, body.uid)
