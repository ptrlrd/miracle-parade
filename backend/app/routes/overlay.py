from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import Principal, check_csrf, require_principal, write_limiter
from app.models import User
from app.routes.auth import DailyIn
from app.services import overlay

site_router = APIRouter(prefix="/api/auth/overlay", tags=["overlay"])
app_router = APIRouter(prefix="/v1/overlay", tags=["overlay"])

NO_STORE = {"Cache-Control": "no-store"}
LINKS_PER_MINUTE = 10
POLLS_PER_MINUTE = 60


class PollIn(BaseModel):
    link_id: str = Field(alias="linkId", min_length=1, max_length=64)
    poll_secret: str = Field(alias="pollSecret", min_length=1, max_length=128)


class ApproveIn(BaseModel):
    code: str | None = Field(None, max_length=20)


class StartIn(BaseModel):
    port: int | None = None


class RedeemIn(PollIn):
    grant: str = Field(min_length=1, max_length=128)


class FoundIn(BaseModel):
    add: dict[str, str] = Field(default_factory=dict)
    remove: list[str] = Field(default_factory=list)


def _caller(request: Request) -> str:
    peer = request.client.host if request.client else "-"
    return request.headers.get("x-real-ip") or peer


def _bearer(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" else ""


def overlay_user(request: Request, db: Session = Depends(get_session)) -> User:
    user = overlay.user_for_token(db, _bearer(request))
    if user is None:
        raise HTTPException(401, "Sign in again from the overlay.", headers=NO_STORE)
    return user


def _profile(user: User) -> dict[str, Any]:
    return {
        "user": {"username": user.username},
        "found": (user.planet or {}).get("found") or {},
        "daily": _daily(user),
    }


def _daily(user: User) -> dict[str, Any]:
    return {"day": "", "done": [], "custom": [], **((user.planet or {}).get("daily") or {})}


@site_router.get("/tokens")
def token_count(
    principal: Principal = Depends(require_principal), db: Session = Depends(get_session)
) -> JSONResponse:
    if principal.session is None:
        raise HTTPException(403, "Only available on the website.")
    return JSONResponse({"active": overlay.active_tokens(db, principal.user)}, headers=NO_STORE)


@site_router.post("/revoke-all")
def revoke_all(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> Response:
    if principal.session is None:
        raise HTTPException(403, "Only available on the website.")
    check_csrf(request, principal)
    overlay.revoke_all(db, principal.user)
    db.commit()
    return Response(status_code=204)


@site_router.get("/{link_id}")
def link_state(link_id: str, db: Session = Depends(get_session)) -> JSONResponse:
    return JSONResponse(overlay.link_view(db, link_id), headers=NO_STORE)


@site_router.post("/{link_id}/approve")
def approve_link(
    link_id: str,
    body: ApproveIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> Response:
    if principal.session is None:
        raise HTTPException(403, "Approve the link from the website while signed in.")
    check_csrf(request, principal)
    write_limiter.check(f"overlay-approve:{principal.user.id}", 20)
    approved, handoff = overlay.approve(db, link_id, principal.user, body.code)
    db.commit()
    if not approved:
        raise HTTPException(422, "That code doesn't match the one in your overlay.")
    return JSONResponse({"handoff": handoff}, headers=NO_STORE)


@app_router.post("/link")
def start_link(
    request: Request, body: StartIn | None = None, db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"overlay-link:{_caller(request)}", LINKS_PER_MINUTE)
    link, secret = overlay.start_link(db, body.port if body else None)
    db.commit()
    login_url = f"{get_settings().frontend_url.rstrip('/')}/overlay-link?link={link.id}"
    return JSONResponse(
        {
            "linkId": str(link.id),
            "pollSecret": secret,
            "code": link.code,
            "loginUrl": login_url,
            "expiresIn": int(overlay.LINK_LIFETIME.total_seconds()),
        },
        headers=NO_STORE,
    )


@app_router.post("/poll")
def poll_link(body: PollIn, db: Session = Depends(get_session)) -> JSONResponse:
    write_limiter.check(f"overlay-poll:{body.link_id}", POLLS_PER_MINUTE)
    status, token, user = overlay.poll(db, body.link_id, body.poll_secret)
    db.commit()
    payload: dict[str, Any] = {"status": status}
    if token and user:
        payload.update({"token": token, **_profile(user)})
    return JSONResponse(payload, headers=NO_STORE)


@app_router.post("/redeem")
def redeem_grant(body: RedeemIn, db: Session = Depends(get_session)) -> JSONResponse:
    write_limiter.check(f"overlay-poll:{body.link_id}", POLLS_PER_MINUTE)
    status, token, user = overlay.redeem(db, body.link_id, body.poll_secret, body.grant)
    db.commit()
    payload: dict[str, Any] = {"status": status}
    if token and user:
        payload.update({"token": token, **_profile(user)})
    return JSONResponse(payload, headers=NO_STORE)


@app_router.post("/me")
def me(user: User = Depends(overlay_user), db: Session = Depends(get_session)) -> JSONResponse:
    db.commit()
    return JSONResponse(_profile(user), headers=NO_STORE)


@app_router.post("/found")
def save_found(
    body: FoundIn, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"overlay-found:{user.id}", get_settings().write_rate_limit_per_minute)
    found = overlay.update_found(db, user, body.add, body.remove)
    db.commit()
    return JSONResponse({"found": found}, headers=NO_STORE)


@app_router.post("/daily")
def save_daily(
    body: DailyIn, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"overlay-daily:{user.id}", get_settings().write_rate_limit_per_minute)
    db.refresh(user, with_for_update=True)
    user.planet = {**(user.planet or {}), "daily": body.model_dump()}
    db.commit()
    return JSONResponse({"daily": _daily(user)}, headers=NO_STORE)


@app_router.post("/signout")
def sign_out(request: Request, db: Session = Depends(get_session)) -> Response:
    overlay.revoke(db, _bearer(request))
    db.commit()
    return Response(status_code=204, headers=NO_STORE)
