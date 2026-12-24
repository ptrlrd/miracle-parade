import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse, Response
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    field_validator,
    model_validator,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    SESSION_COOKIE,
    Principal,
    check_csrf,
    read_limiter,
    require_principal,
    write_limiter,
)
from app.discord import DiscordClient, DiscordError, get_discord_client
from app.kinds import ENTITY_KINDS
from app.models import PushSubscription
from app.security import new_token, same, sign_oauth_state, sign_session, unsign_oauth_state
from app.services import auth as auth_service
from app.services import friends, players, push, stars
from app.services.editing import Invalid

router = APIRouter(prefix="/api", tags=["auth"])

STATE_COOKIE = "mp_oauth_state"
SIGNED_IN_MARKER_COOKIE = "mp_signed_in"
SIGNED_IN_MARKER_SECONDS = 120
MAX_FOUND = 10_000
MAX_ID = 120
MAX_SLOTS = 24
MAX_PIECE_ID = 999_999_999
CHOICE = r"^[A-Za-z0-9_-]+$"
CHARACTER_CHOICES = ("skin", "hair_color", "eye_color")
SLOT_NAME = re.compile(r"[a-z][a-z0-9_-]{0,23}")


class DailyIn(BaseModel):
    day: str = Field("", max_length=10)
    done: list[str] = Field(default_factory=list, max_length=80)
    custom: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("done")
    @classmethod
    def _short_ids(cls, value: list[str]) -> list[str]:
        if any(not item or len(item) > 80 for item in value):
            raise ValueError("Bad task id.")
        return value

    @field_validator("custom")
    @classmethod
    def _short_tasks(cls, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value]
        if any(not item or len(item) > 60 for item in cleaned):
            raise ValueError("A task needs 1 to 60 characters.")
        return cleaned


class CharacterIn(BaseModel):
    pieces: dict[str, StrictInt] = Field(default_factory=dict)
    skin: str | None = Field(None, min_length=1, max_length=24, pattern=CHOICE)
    hair_color: str | None = Field(None, min_length=1, max_length=24, pattern=CHOICE)
    eye_color: str | None = Field(None, min_length=1, max_length=24, pattern=CHOICE)

    @field_validator("pieces")
    @classmethod
    def _worn_pieces(cls, value: dict[str, int]) -> dict[str, int]:
        if len(value) > MAX_SLOTS:
            raise ValueError("Too many slots.")
        for slot, piece in value.items():
            if not SLOT_NAME.fullmatch(slot):
                raise ValueError("Unknown slot.")
            if not 0 < piece <= MAX_PIECE_ID:
                raise ValueError("Unknown piece.")
        return value


PLAYER_NAME_MAX = 24
PLAYER_UID = re.compile(r"\d{6,12}")


class PlayerIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str = Field("", max_length=80)
    uid: str = Field("", max_length=20)
    server: str = Field("", max_length=20)
    star_code: str = Field("", alias="starCode", max_length=60)
    neighbor: str = Field("", max_length=MAX_ID)

    @field_validator("neighbor")
    @classmethod
    def _an_id(cls, value: str) -> str:
        return value.strip()

    @field_validator("name")
    @classmethod
    def _a_short_name(cls, value: str) -> str:
        try:
            return friends.clean_text(value, PLAYER_NAME_MAX, "player name")
        except Invalid as wrong:
            raise ValueError(str(wrong)) from wrong

    @field_validator("uid")
    @classmethod
    def _digits(cls, value: str) -> str:
        uid = value.strip()
        if uid and not PLAYER_UID.fullmatch(uid):
            raise ValueError("A UID is 6 to 12 digits.")
        return uid

    @field_validator("server")
    @classmethod
    def _a_server(cls, value: str) -> str:
        if value and value not in friends.SERVERS:
            raise ValueError("Unknown server.")
        return value


class PushIn(BaseModel):
    endpoint: str = Field(min_length=10, max_length=1000, pattern=r"^https://")
    p256dh: str = Field(min_length=10, max_length=200)
    auth: str = Field(min_length=4, max_length=100)
    locale: str = Field("eng", max_length=8)
    reset_hour: int = Field(11, alias="resetHour")

    @field_validator("reset_hour")
    @classmethod
    def _a_server_reset(cls, value: int) -> int:
        if value not in push.RESET_HOURS_UTC:
            raise ValueError("Unknown reset hour.")
        return value


class PushOut(BaseModel):
    endpoint: str = Field(max_length=1000)


PLANET_NAME_MAX = 40


class PlanetIn(BaseModel):
    name: str = Field("", max_length=PLANET_NAME_MAX)
    galaxy: str = Field("", max_length=MAX_ID)
    found: dict[str, str] | None = None
    daily: "DailyIn" = Field(default_factory=lambda: DailyIn())
    character: CharacterIn | None = None
    player: PlayerIn | None = None

    @field_validator("name", "galaxy")
    @classmethod
    def _trimmed(cls, value: str) -> str:
        return value.strip()

    @field_validator("found", mode="before")
    @classmethod
    def _few_enough(cls, value: Any) -> Any:
        if isinstance(value, dict) and len(value) > MAX_FOUND:
            raise ValueError("Too many entries.")
        return value

    @field_validator("found")
    @classmethod
    def _known_kinds(cls, value: dict[str, str] | None) -> dict[str, str] | None:
        if value is None:
            return None
        if len(value) > MAX_FOUND:
            raise ValueError("Too many entries.")
        _check_found(value)
        return value


def _check_found(value: dict[str, str]) -> None:
    for entry, kind in value.items():
        if not entry or len(entry) > MAX_ID or kind not in ENTITY_KINDS:
            raise ValueError("Unknown entry.")


class FoundChangesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    add: dict[str, str] = Field(default_factory=dict)
    remove: list[str] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _few_changes(cls, data: Any) -> Any:
        if isinstance(data, dict) and _count(data, "add", "remove") > MAX_FOUND_CHANGES:
            raise ValueError("Too many changes at once.")
        return data

    @field_validator("add")
    @classmethod
    def _known_adds(cls, value: dict[str, str]) -> dict[str, str]:
        _check_found(value)
        return value

    @field_validator("remove")
    @classmethod
    def _short_removes(cls, value: list[str]) -> list[str]:
        if any(not entry or len(entry) > MAX_ID for entry in value):
            raise ValueError("Unknown entry.")
        return value


def _count(data: dict[str, Any], *names: str) -> int:
    return sum(len(data[name]) for name in names if isinstance(data.get(name), dict | list))


STAR_ENTRY = re.compile(r"([a-z-]+)\.[A-Za-z0-9._-]+", re.ASCII)


def _star_entry_ok(entry: str) -> bool:
    found = STAR_ENTRY.fullmatch(entry)
    return found is not None and len(entry) <= MAX_ID and found.group(1) in ENTITY_KINDS


class StarLevelIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    level: StrictInt = Field(ge=0, le=stars.MAX_STARS)
    radiant: StrictBool = False


class StarChangesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    set: dict[str, StarLevelIn] = Field(default_factory=dict)
    merge: dict[str, StarLevelIn] = Field(default_factory=dict)

    @model_validator(mode="before")
    @classmethod
    def _few_changes(cls, data: Any) -> Any:
        if isinstance(data, dict) and _count(data, "set", "merge") > stars.MAX_STAR_CHANGES:
            raise ValueError("Too many changes at once.")
        return data

    @field_validator("set", "merge")
    @classmethod
    def _short_ids(cls, value: dict[str, StarLevelIn]) -> dict[str, StarLevelIn]:
        if not all(_star_entry_ok(entry) for entry in value):
            raise ValueError("Unknown entry.")
        return value


def _planet(stored: dict[str, Any]) -> dict[str, Any]:
    profile = {
        "name": stored.get("name", ""),
        "galaxy": stored.get("galaxy", ""),
        "found": stored.get("found", {}),
        "daily": {"day": "", "done": [], "custom": [], **(stored.get("daily") or {})},
    }
    marked = stars.stored(stored)
    if marked:
        profile["stars"] = marked
    character = stored.get("character")
    choices = {key: character[key] for key in CHARACTER_CHOICES if (character or {}).get(key)}
    if character and (character.get("pieces") or choices):
        profile["character"] = {"pieces": character.get("pieces") or {}, **choices}
    player = players.stored_player(stored)
    if player:
        profile["player"] = player
    return profile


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
    response.set_cookie(
        SIGNED_IN_MARKER_COOKIE,
        "1",
        max_age=SIGNED_IN_MARKER_SECONDS,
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
    response.delete_cookie(SIGNED_IN_MARKER_COOKIE, path="/")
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
            "edit": True,
            "publishDirectly": actor.is_reviewer,
            "review": actor.is_reviewer,
        },
        "csrfToken": principal.session.csrf_token if principal.session else None,
    }


@router.get("/auth/planet")
def planet(principal: Principal = Depends(require_principal)) -> dict[str, Any]:
    read_limiter.check(
        f"planet-read:{principal.user.id}", get_settings().read_rate_limit_per_minute
    )
    return {"user": str(principal.user.id), **_planet(principal.user.planet or {})}


@router.post("/auth/planet")
def save_planet(
    body: PlanetIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    check_csrf(request, principal)
    write_limiter.check(f"planet:{principal.user.id}", get_settings().write_rate_limit_per_minute)
    db.refresh(principal.user, with_for_update=True)
    stored = principal.user.planet or {}
    planet = {
        **body.model_dump(exclude={"character", "player"}),
        "found": stored.get("found", {}) if body.found is None else body.found,
        **({"stars": stored["stars"]} if stored.get("stars") else {}),
        "character": (
            body.character.model_dump(exclude_none=True)
            if body.character
            else stored.get("character")
        ),
    }
    player = body.player.model_dump(by_alias=True) if body.player else stored.get("player")
    if body.player:
        players.check_neighbor(db, player)
        player = players.check_star_code(player, stored.get("player"))
    principal.user.planet = players.with_player(planet, player)
    db.commit()
    return _planet(principal.user.planet)


MAX_FOUND_CHANGES = 2_000


@router.post("/auth/planet/found")
def change_found(
    body: FoundChangesIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    check_csrf(request, principal)
    write_limiter.check(f"planet:{principal.user.id}", get_settings().write_rate_limit_per_minute)
    if len(body.add) + len(body.remove) > MAX_FOUND_CHANGES:
        raise HTTPException(422, "Too many changes at once.")
    db.refresh(principal.user, with_for_update=True)
    stored = dict(principal.user.planet or {})
    found = dict(stored.get("found") or {})
    for entry in body.remove:
        found.pop(entry, None)
    found.update(body.add)
    if len(found) > MAX_FOUND:
        raise HTTPException(422, "Too many entries.")
    principal.user.planet = {**stored, "found": found}
    db.commit()
    return {"found": found}


@router.post("/auth/planet/stars")
def change_stars(
    body: StarChangesIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    check_csrf(request, principal)
    write_limiter.check(f"planet:{principal.user.id}", get_settings().write_rate_limit_per_minute)
    if len(body.set) + len(body.merge) > stars.MAX_STAR_CHANGES:
        raise HTTPException(422, "Too many changes at once.")
    db.refresh(principal.user, with_for_update=True)
    stored = dict(principal.user.planet or {})
    marked = stars.changed(
        stars.stored(stored),
        {entry: stars.clean(value.model_dump()) or {} for entry, value in body.set.items()},
        {entry: stars.clean(value.model_dump()) or {} for entry, value in body.merge.items()},
    )
    if len(marked) > stars.MAX_STAR_ENTRIES:
        raise HTTPException(422, "Too many entries.")
    principal.user.planet = {**stored, "stars": marked}
    db.commit()
    return {"stars": marked}


MAX_DEVICES = 10


@router.get("/auth/push")
def push_state(
    principal: Principal = Depends(require_principal), db: Session = Depends(get_session)
) -> dict[str, Any]:
    endpoints = db.scalars(
        select(PushSubscription.endpoint).where(PushSubscription.user_id == principal.user.id)
    ).all()
    return {
        "available": push.enabled(),
        "publicKey": get_settings().vapid_public_key,
        "endpoints": list(endpoints),
    }


@router.post("/auth/push")
def push_subscribe(
    body: PushIn,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    check_csrf(request, principal)
    write_limiter.check(f"push:{principal.user.id}", get_settings().write_rate_limit_per_minute)
    if not push.enabled():
        raise HTTPException(503, "Notifications are not set up.")
    existing = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    mine = db.scalars(
        select(PushSubscription).where(PushSubscription.user_id == principal.user.id)
    ).all()
    if existing is None and len(mine) >= MAX_DEVICES:
        raise HTTPException(409, "Too many devices. Turn notifications off on one first.")
    locale = body.locale if body.locale in get_settings().locale_list else "eng"
    if existing is None:
        db.add(
            PushSubscription(
                user_id=principal.user.id,
                endpoint=body.endpoint,
                p256dh=body.p256dh,
                auth=body.auth,
                locale=locale,
                reset_hour=body.reset_hour,
            )
        )
    else:
        existing.user_id = principal.user.id
        existing.p256dh, existing.auth, existing.locale = body.p256dh, body.auth, locale
        existing.reset_hour = body.reset_hour
    db.commit()
    return {"subscribed": True}


@router.post("/auth/push/remove")
def push_unsubscribe(
    body: PushOut,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    check_csrf(request, principal)
    sub = db.scalar(
        select(PushSubscription).where(
            PushSubscription.endpoint == body.endpoint,
            PushSubscription.user_id == principal.user.id,
        )
    )
    if sub is not None:
        db.delete(sub)
        db.commit()
    return {"subscribed": False}
