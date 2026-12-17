import threading
import time
from collections import defaultdict, deque
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.models import User, UserSession
from app.security import same, unsign_session
from app.services import auth as auth_service
from app.services.editing import Actor

SESSION_COOKIE = "mp_session"
CSRF_HEADER = "x-csrf-token"


@dataclass
class Principal:
    user: User
    actor: Actor
    session: UserSession | None = None


def get_principal(request: Request, db: Session = Depends(get_session)) -> Principal | None:
    header = request.headers.get("authorization", "")
    if header:
        scheme, _, key = header.partition(" ")
        api_key = auth_service.api_key_for(db, key.strip()) if scheme.lower() == "bearer" else None
        if api_key is None:
            raise HTTPException(401, "Invalid API key.")
        owner = api_key.owner
        actor = Actor(owner.id, owner.role, is_bot=True, scopes=frozenset(api_key.scopes or []))
        return Principal(owner, actor)

    cookie = request.cookies.get(SESSION_COOKIE)
    token = unsign_session(cookie) if cookie else None
    row = auth_service.session_for_token(db, token) if token else None
    if row is None:
        return None
    user = row.user
    return Principal(user, Actor(user.id, user.role, is_bot=user.is_bot), row)


def client_address(request: Request) -> str:
    peer = request.client.host if request.client else "?"
    return request.headers.get("x-real-ip") or peer


def require_principal(principal: Principal | None = Depends(get_principal)) -> Principal:
    if principal is None:
        raise HTTPException(401, "Sign in first.")
    return principal


def require_actor(principal: Principal = Depends(require_principal)) -> Actor:
    return principal.actor


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, limit: int, window: int = 60, record: bool = True) -> None:
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] > window:
                hits.popleft()
            if len(hits) >= limit:
                retry = max(1, int(window - (now - hits[0])) + 1)
                raise HTTPException(
                    429, "Too many requests. Slow down.", headers={"Retry-After": str(retry)}
                )
            if record:
                hits.append(now)

    def record(self, key: str) -> None:
        with self._lock:
            self._hits[key].append(time.monotonic())

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


write_limiter = RateLimiter()
read_limiter = RateLimiter()
export_limiter = RateLimiter()
create_limiter = RateLimiter()


def check_csrf(request: Request, principal: Principal) -> None:
    if principal.session is None:
        return
    sent = request.headers.get(CSRF_HEADER, "")
    if not sent or not same(sent, principal.session.csrf_token):
        raise HTTPException(403, "Missing or wrong CSRF token.")


def require_writer_request(
    request: Request, principal: Principal = Depends(require_principal)
) -> Actor:
    check_csrf(request, principal)
    write_limiter.check(str(principal.actor.user_id), get_settings().write_rate_limit_per_minute)
    return principal.actor
