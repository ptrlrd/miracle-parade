import ipaddress
import threading
import time
from collections import deque
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import ended, get_session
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
        with ended(db):
            api_key = (
                auth_service.api_key_for(db, key.strip()) if scheme.lower() == "bearer" else None
            )
            if api_key is None:
                raise HTTPException(401, "Invalid API key.")
            owner = api_key.owner
            scopes = frozenset(api_key.scopes or [])
        return Principal(owner, Actor(owner.id, owner.role, is_bot=True, scopes=scopes))

    cookie = request.cookies.get(SESSION_COOKIE)
    token = unsign_session(cookie) if cookie else None
    with ended(db):
        row = auth_service.session_for_token(db, token) if token else None
        if row is None:
            return None
        user = row.user
    return Principal(user, Actor(user.id, user.role, is_bot=user.is_bot), row)


def _trusted_peer(peer: str) -> bool:
    if peer in get_settings().trusted_proxy_list:
        return True
    try:
        address = ipaddress.ip_address(peer)
    except ValueError:
        return False
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        address = address.ipv4_mapped
    return address.is_loopback or address.is_private


def rate_key(address: str) -> str:
    try:
        parsed = ipaddress.ip_address(address.strip())
    except ValueError:
        return address
    if isinstance(parsed, ipaddress.IPv6Address):
        if parsed.ipv4_mapped:
            return str(parsed.ipv4_mapped)
        return str(ipaddress.ip_network(f"{parsed}/64", strict=False))
    return str(parsed)


def client_address(request: Request) -> str:
    peer = request.client.host if request.client else "?"
    forwarded = request.headers.get("x-real-ip") if _trusted_peer(peer) else None
    return rate_key(forwarded or peer)


def site_origins() -> set[str]:
    settings = get_settings()
    found = [settings.frontend_url, settings.site_url, *settings.cors_origin_list]
    return {origin.strip().rstrip("/").lower() for origin in found if origin.strip()}


def require_same_site_json(request: Request) -> None:
    if request.headers.get("sec-fetch-site", "").lower() == "cross-site":
        raise HTTPException(403, "This request has to come from the site.")
    origin = request.headers.get("origin")
    if origin is not None and origin.strip().rstrip("/").lower() not in site_origins():
        raise HTTPException(403, "This request has to come from the site.")
    kind = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if kind != "application/json":
        raise HTTPException(415, "Send JSON.")


def require_principal(principal: Principal | None = Depends(get_principal)) -> Principal:
    if principal is None:
        raise HTTPException(401, "Sign in first.")
    return principal


def require_actor(principal: Principal = Depends(require_principal)) -> Actor:
    return principal.actor


class RateLimiter:
    MAX_KEYS = 50_000
    SWEEP_SECONDS = 60
    DEFAULT_WINDOW = 86_400

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._windows: dict[str, int] = {}
        self._swept = time.monotonic()
        self._lock = threading.Lock()

    def _drop_if_empty(self, key: str) -> None:
        if key in self._hits and not self._hits[key]:
            del self._hits[key]
            self._windows.pop(key, None)

    def _sweep(self, now: float) -> None:
        if now - self._swept >= self.SWEEP_SECONDS:
            self._swept = now
            for key in list(self._hits):
                hits = self._hits[key]
                window = self._windows.get(key, self.DEFAULT_WINDOW)
                while hits and now - hits[0] > window:
                    hits.popleft()
                self._drop_if_empty(key)
        if len(self._hits) > self.MAX_KEYS:
            oldest = sorted(self._hits, key=lambda key: self._hits[key][-1])
            for key in oldest[: len(self._hits) - self.MAX_KEYS * 9 // 10]:
                del self._hits[key]
                self._windows.pop(key, None)

    def check(self, key: str, limit: int, window: int = 60, record: bool = True) -> None:
        now = time.monotonic()
        with self._lock:
            self._sweep(now)
            hits = self._hits.get(key)
            if hits is not None:
                while hits and now - hits[0] > window:
                    hits.popleft()
                if len(hits) >= limit:
                    retry = max(1, int(window - (now - hits[0])) + 1)
                    raise HTTPException(
                        429,
                        "Too many requests. Slow down.",
                        headers={"Retry-After": str(retry)},
                    )
            if record:
                self._hits.setdefault(key, deque()).append(now)
                self._windows[key] = max(window, self._windows.get(key, 0))
            else:
                self._drop_if_empty(key)

    def check_all(self, keys: tuple[str, ...], limit: int, window: int = 60) -> None:
        charged: list[str] = []
        try:
            for key in keys:
                self.check(key, limit, window)
                charged.append(key)
        except HTTPException:
            for key in charged:
                self.refund(key)
            raise

    def refund(self, key: str) -> None:
        with self._lock:
            hits = self._hits.get(key)
            if hits:
                hits.pop()
                self._drop_if_empty(key)

    def record(self, key: str) -> None:
        with self._lock:
            self._hits.setdefault(key, deque()).append(time.monotonic())
            self._windows.setdefault(key, self.DEFAULT_WINDOW)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
            self._windows.clear()

    def size(self) -> int:
        with self._lock:
            return len(self._hits)


SCAN_REFUNDS_PER_HOUR = 3
HOUR_SECONDS = 3600

write_limiter = RateLimiter()
read_limiter = RateLimiter()
export_limiter = RateLimiter()
create_limiter = RateLimiter()


def refund_scan(failure: Exception, keys: list[str], who: str) -> None:
    if not getattr(failure, "transient", False):
        return
    try:
        write_limiter.check(f"scan-refund:{who}", SCAN_REFUNDS_PER_HOUR, window=HOUR_SECONDS)
    except HTTPException:
        return
    for key in keys:
        write_limiter.refund(key)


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
