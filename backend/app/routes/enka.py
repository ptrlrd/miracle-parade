from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.db import get_session
from app.deps import Principal, check_csrf, require_principal, write_limiter
from app.services import enka
from app.services.editing import Forbidden

router = APIRouter(prefix="/api/editor/enka", tags=["enka"])

LOOKUPS_PER_MINUTE = 6
LOOKUPS_PER_HOUR = 40
HOUR_SECONDS = 3600


class PreviewIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    uid: str = Field(pattern=r"^\d{6,12}$")


@router.get("/status")
def status(_principal: Principal = Depends(require_principal)) -> dict[str, Any]:
    return {"available": enka.enabled()}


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
    if not enka.enabled():
        raise enka.EnkaOff("Importing from a UID is switched off.")
    who = str(principal.actor.user_id)
    write_limiter.check(f"enka:{who}", LOOKUPS_PER_MINUTE)
    write_limiter.check(f"enka-hour:{who}", LOOKUPS_PER_HOUR, window=HOUR_SECONDS)
    return enka.preview(db, body.uid)
