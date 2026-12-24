from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    client_address,
    require_principal,
    require_same_site_json,
    write_limiter,
)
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


@router.get("/anonymous/status")
def anonymous_status() -> dict[str, Any]:
    return {"available": uid_import.enabled() and get_settings().uid_import_anonymous_enabled}


@router.post("/anonymous/preview")
def anonymous_preview(
    body: PreviewIn,
    request: Request,
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    require_same_site_json(request)
    if not uid_import.enabled() or not get_settings().uid_import_anonymous_enabled:
        raise uid_import.UidImportOff("Importing from a UID is switched off.")
    who = client_address(request)
    windows = (
        (
            f"uid-import-anon-day:{who}",
            uid_import.ANONYMOUS_LOOKUPS_PER_DAY,
            uid_import.DAY_SECONDS,
        ),
        (
            f"uid-import-anon-hour:{who}",
            uid_import.ANONYMOUS_LOOKUPS_PER_HOUR,
            uid_import.HOUR_SECONDS,
        ),
        (f"uid-import-anon:{who}", uid_import.ANONYMOUS_LOOKUPS_PER_MINUTE, 60),
    )
    for key, limit, window in windows:
        write_limiter.check(key, limit, window=window, record=False)
    for key, limit, window in windows:
        write_limiter.check(key, limit, window=window)

    def count_lookup() -> None:
        write_limiter.check(
            "uid-import-anon-total",
            uid_import.ANONYMOUS_LOOKUPS_PER_DAY_TOTAL,
            window=uid_import.DAY_SECONDS,
        )

    return uid_import.preview(db, body.uid, on_lookup=count_lookup)
