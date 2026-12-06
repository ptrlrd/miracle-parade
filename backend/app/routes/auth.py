from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    SESSION_COOKIE,
    Principal,
    check_csrf,
    require_principal,
    write_limiter,
)
from app.discord import DiscordClient, DiscordError, get_discord_client
from app.security import new_token, same, sign_oauth_state, sign_session, unsign_oauth_state
from app.services import auth as auth_service

router = APIRouter(prefix="/api", tags=["auth"])

STATE_COOKIE = "mp_oauth_state"


def _safe_next(value: str | None) -> str:
    if value and value.startswith("/") and not value.startswith("//") and "\\" not in value:
        return value
    return "/"


@router.get("/auth/login")
def login(
    request: Request,
    next: str | None = None,
    client: DiscordClient = Depends(get_discord_client),
) -> Response:
    settings = get_settings()
    if not settings.discord_client_id or not settings.discord_client_secret:
        raise HTTPException(503, "Discord sign-in is not configured.")
    write_limiter.check(f"login:{request.client.host if request.client else '-'}", 20)
    state = new_token()
    response = RedirectResponse(client.authorize_url(state), status_code=302)
    response.set_cookie(
        STATE_COOKIE,
        sign_oauth_state({"state": state, "next": _safe_next(next)}),
        max_age=600,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/api/auth",
    )
    return response


@router.get("/auth/callback")
def callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    db: Session = Depends(get_session),
    client: DiscordClient = Depends(get_discord_client),
) -> Response:
    settings = get_settings()
    saved = unsign_oauth_state(request.cookies.get(STATE_COOKIE, ""))
    if not code or not state or not saved or not same(str(saved.get("state", "")), state):
        raise HTTPException(400, "Sign-in could not be verified. Start again.")
    try:
        _user, token, _csrf = auth_service.login_with_discord(db, client, code)
    except (DiscordError, KeyError) as exc:
        raise HTTPException(502, "Discord sign-in failed. Try again.") from exc

    target = settings.frontend_url.rstrip("/") + _safe_next(saved.get("next"))
    response = RedirectResponse(target, status_code=302)
    response.delete_cookie(STATE_COOKIE, path="/api/auth")
    response.set_cookie(
        SESSION_COOKIE,
        sign_session(token),
        max_age=settings.session_ttl_hours * 3600,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
    )
    return response


@router.post("/auth/logout")
def logout(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> Response:
    check_csrf(request, principal)
    if principal.session is not None:
        auth_service.logout(db, principal.session.id)
    response = Response(status_code=204)
    response.delete_cookie(SESSION_COOKIE, path="/")
    return response


@router.get("/me")
def me(principal: Principal = Depends(require_principal)) -> dict[str, Any]:
    user, actor = principal.user, principal.actor
    return {
        "user": {
            "id": str(user.id),
            "discordId": user.discord_id,
            "username": user.username,
            "avatar": user.avatar,
            "role": user.role,
            "isBot": actor.is_bot,
        },
        "permissions": {
            "edit": actor.role in ("editor", "senior_editor", "admin"),
            "publishDirectly": actor.is_senior,
            "review": actor.is_senior,
        },
        "csrfToken": principal.session.csrf_token if principal.session else None,
    }
