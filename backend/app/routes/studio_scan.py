import time
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy.orm import Session

from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    client_address,
    get_principal,
    refund_scan,
    require_same_site_json,
    write_limiter,
)
from app.routes.blueprint_social import LOCALES, picture_bytes
from app.services import dress_up_scan, scan_stats
from app.services.editing import Actor, Forbidden

router = APIRouter(prefix="/api/editor/studio", tags=["studio"])

MEMBER_SCANS_PER_MINUTE = 5
MEMBER_SCANS_PER_HOUR = 30
VISITOR_SCANS_PER_WINDOW = 3
VISITOR_WINDOW_SECONDS = 600
VISITOR_SCANS_PER_HOUR = 10
HOUR_SECONDS = 3600
OUTCOMES_PER_MINUTE = 20
PICTURE_CHARS_MAX = 1_000_000
Picture = Annotated[str, StringConstraints(max_length=PICTURE_CHARS_MAX)]


class StudioScanIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pictures: list[Picture] = Field(min_length=1, max_length=dress_up_scan.PICTURES_MAX)
    locale: str = Field("eng", max_length=3)


def charge(request: Request, principal: Principal | None) -> tuple[Actor, list[str]]:
    if principal is None:
        require_same_site_json(request)
        caller = client_address(request)
        write_limiter.check(
            f"studio-scan:{caller}", VISITOR_SCANS_PER_WINDOW, window=VISITOR_WINDOW_SECONDS
        )
        write_limiter.check(
            f"studio-scan-hour:{caller}", VISITOR_SCANS_PER_HOUR, window=HOUR_SECONDS
        )
        return Actor(uuid.uuid4(), "visitor"), [
            f"studio-scan:{caller}",
            f"studio-scan-hour:{caller}",
        ]
    check_csrf(request, principal)
    actor = principal.actor
    write_limiter.check(f"blueprint-scan:{actor.user_id}", MEMBER_SCANS_PER_MINUTE)
    write_limiter.check(
        f"blueprint-scan-hour:{actor.user_id}", MEMBER_SCANS_PER_HOUR, window=HOUR_SECONDS
    )
    return actor, [f"blueprint-scan:{actor.user_id}", f"blueprint-scan-hour:{actor.user_id}"]


@router.post("/scan")
def scan(
    body: StudioScanIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    if principal is not None and principal.actor.is_bot:
        raise Forbidden("Scans are for people, not bots.")
    signed_in = principal is not None
    try:
        actor, keys = charge(request, principal)
    except HTTPException as refused:
        if refused.status_code == 429:
            scan_stats.record_now(db, "dresser", signed_in, "limited")
        raise
    raws = [picture_bytes(picture) for picture in body.pictures]
    locale = body.locale if body.locale in LOCALES else "eng"
    started = time.monotonic()
    try:
        found = dress_up_scan.scan(db, actor, raws, locale)
    except dress_up_scan.ScanUnavailable as off:
        refund_scan(off, keys, str(actor.user_id) if signed_in else client_address(request))
        scan_stats.record_now(db, "dresser", signed_in, "error")
        raise HTTPException(503, "Scanning is not available right now.") from off
    event = scan_stats.record(
        db,
        "dresser",
        signed_in,
        "shown",
        scan_stats.summarize(found),
        round((time.monotonic() - started) * 1000),
    )
    return {**found, "id": str(event) if event else None}


class ScanOutcomeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID
    outcome: Literal["applied", "dismissed"]
    changed: int = Field(0, ge=0, le=1000)


@router.post("/scan/outcome", status_code=204)
def scan_outcome(
    body: ScanOutcomeIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> None:
    if principal is None:
        require_same_site_json(request)
    else:
        check_csrf(request, principal)
    write_limiter.check(f"studio-outcome:{client_address(request)}", OUTCOMES_PER_MINUTE)
    scan_stats.answer(db, body.id, body.outcome, body.changed)
