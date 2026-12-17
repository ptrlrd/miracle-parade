import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    client_address,
    get_principal,
    require_same_site_json,
    write_limiter,
)
from app.routes.blueprint_social import LOCALES, picture_bytes
from app.services import blueprint_scan
from app.services.editing import Actor, Forbidden

router = APIRouter(prefix="/api/editor/studio", tags=["studio"])

MEMBER_SCANS_PER_MINUTE = 5
MEMBER_SCANS_PER_HOUR = 30
VISITOR_SCANS_PER_WINDOW = 3
VISITOR_WINDOW_SECONDS = 600
VISITOR_SCANS_PER_HOUR = 10
HOUR_SECONDS = 3600
SCAN_DATA_CHARS_MAX = 2_500_000


class StudioScanIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: str = Field(max_length=SCAN_DATA_CHARS_MAX)
    locale: str = Field("eng", max_length=3)


@router.post("/scan")
def scan(
    body: StudioScanIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal is not None and principal.actor.is_bot:
        raise Forbidden("Scans are for people, not bots.")
    if principal is None:
        require_same_site_json(request)
        caller = client_address(request)
        write_limiter.check(
            f"studio-scan:{caller}", VISITOR_SCANS_PER_WINDOW, window=VISITOR_WINDOW_SECONDS
        )
        write_limiter.check(
            f"studio-scan-hour:{caller}", VISITOR_SCANS_PER_HOUR, window=HOUR_SECONDS
        )
        actor = Actor(uuid.uuid4(), "visitor")
    else:
        check_csrf(request, principal)
        actor = principal.actor
        write_limiter.check(f"blueprint-scan:{actor.user_id}", MEMBER_SCANS_PER_MINUTE)
        write_limiter.check(
            f"blueprint-scan-hour:{actor.user_id}", MEMBER_SCANS_PER_HOUR, window=HOUR_SECONDS
        )
    raw = picture_bytes(body.data)
    locale = body.locale if body.locale in LOCALES else "eng"
    try:
        return blueprint_scan.scan(db, actor, raw, locale, "outfit")
    except blueprint_scan.ScanUnavailable as off:
        raise HTTPException(503, "Scanning is not available right now.") from off
