import re
from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse, Response
from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    StringConstraints,
    field_validator,
    model_validator,
)
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import ended, get_session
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
from app.models import PushSubscription, User
from app.security import new_token, same, sign_oauth_state, sign_session, unsign_oauth_state
from app.services import auth as auth_service
from app.services import cook_list, daily, friends, players, push, stars
from app.services.editing import Invalid
from app.services.search_text import has_controls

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


def _readable(text: str) -> str:
    if has_controls(text):
        raise ValueError("A task cannot hold control characters.")
    return text


TaskId = Annotated[str, StringConstraints(min_length=1, max_length=80), AfterValidator(_readable)]
OwnTask = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=60),
    AfterValidator(_readable),
]


class DailyChangesIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    day: date | None = None
    add: list[TaskId] = Field(default_factory=list, max_length=daily.MAX_DONE)
    remove: list[TaskId] = Field(default_factory=list, max_length=daily.MAX_DONE)
    add_custom: list[OwnTask] = Field(
        default_factory=list, alias="addCustom", max_length=daily.MAX_CUSTOM
    )
    remove_custom: list[OwnTask] = Field(
        default_factory=list, alias="removeCustom", max_length=daily.MAX_CUSTOM
    )

    @model_validator(mode="after")
    def _ticks_need_a_day(self) -> "DailyChangesIn":
        if self.day is None and (self.add or self.remove):
            raise ValueError("Say which day the tasks belong to.")
        return self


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


PushTopic = Literal["reset", "market"]


class PushIn(BaseModel):
    endpoint: str = Field(min_length=10, max_length=1000, pattern=r"^https://")
    p256dh: str = Field(min_length=10, max_length=200)
    auth: str = Field(min_length=4, max_length=100)
    locale: str = Field("eng", max_length=8)
    reset_hour: int = Field(11, alias="resetHour")
    topic: PushTopic = "reset"

    @field_validator("endpoint")
    @classmethod
    def _a_browser_push_service(cls, value: str) -> str:
        if not push.allowed_endpoint(value):
            raise ValueError("Unknown push service.")
        return value

    @field_validator("reset_hour")
    @classmethod
    def _a_server_reset(cls, value: int) -> int:
        if value not in push.RESET_HOURS_UTC:
            raise ValueError("Unknown reset hour.")
        return value


class PushOut(BaseModel):
    endpoint: str = Field(max_length=1000)
    topic: PushTopic = "reset"


PLANET_NAME_MAX = 40
MAX_DAILY_CHANGES = daily.MAX_DAYS + 1


class PlanetIn(BaseModel):
    name: str = Field("", max_length=PLANET_NAME_MAX)
    galaxy: str = Field("", max_length=MAX_ID)
    found: dict[str, str] | None = None
    daily: "DailyIn" = Field(default_factory=lambda: DailyIn())
    daily_changes: list[DailyChangesIn] | None = Field(
        None, alias="dailyChanges", max_length=MAX_DAILY_CHANGES
    )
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
        "daily": daily.stored(stored),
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


def daily_after(planet: dict[str, Any] | None, body: DailyIn | DailyChangesIn) -> dict[str, Any]:
    current = daily.stored(planet)
    if isinstance(body, DailyIn):
        return daily.replaced(current, day=body.day, done=body.done, custom=body.custom)
    return daily.changed(
        current,
        day=body.day.isoformat() if body.day else None,
        add=body.add,
        remove=body.remove,
        add_custom=body.add_custom,
        remove_custom=body.remove_custom,
    )


def _daily_from_site(stored: dict[str, Any], body: PlanetIn) -> tuple[dict[str, Any], list[str]]:
    if body.daily_changes is None:
        return daily_after(stored, body.daily), []
    saved = daily.stored(stored)
    refused = []
    for changes in body.daily_changes:
        if changes.day and not daily.keeps(changes.day.isoformat()):
            refused.append(changes.day.isoformat())
            changes = changes.model_copy(update={"day": None, "add": [], "remove": []})
        saved = daily_after({"daily": saved}, changes)
    return saved, refused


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
    saved, refused_days = _daily_from_site(stored, body)
    planet = {
        **body.model_dump(exclude={"character", "player", "daily", "daily_changes"}),
        "daily": saved,
        "found": stored.get("found", {}) if body.found is None else body.found,
        **({"stars": stored["stars"]} if stored.get("stars") else {}),
        **cook_list.carried(stored),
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
    refused = {"refusedDays": refused_days} if refused_days else {}
    return {**_planet(principal.user.planet), **refused}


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
    return {"stars": save_stars(db, principal.user, body)}


def save_stars(db: Session, user: User, body: StarChangesIn) -> dict[str, dict[str, Any]]:
    if len(body.set) + len(body.merge) > stars.MAX_STAR_CHANGES:
        raise HTTPException(422, "Too many changes at once.")
    db.refresh(user, with_for_update=True)
    stored = dict(user.planet or {})
    marked = stars.changed(
        stars.stored(stored),
        {entry: stars.clean(value.model_dump()) or {} for entry, value in body.set.items()},
        {entry: stars.clean(value.model_dump()) or {} for entry, value in body.merge.items()},
    )
    if len(marked) > stars.MAX_STAR_ENTRIES:
        raise HTTPException(422, "Too many entries.")
    user.planet = {**stored, "stars": marked}
    db.commit()
    return marked


MAX_DEVICES = 10
SUBSCRIBE_TRIES = 3


@router.get(
    "/auth/push",
    description="Whether notifications are set up, the public key for subscribing, and the "
    "caller's devices: `endpoints` get the daily reset notice, `marketEndpoints` get market "
    "alerts.",
)
def push_state(
    principal: Principal = Depends(require_principal), db: Session = Depends(get_session)
) -> dict[str, Any]:
    devices = [
        sub
        for sub in db.scalars(
            select(PushSubscription).where(PushSubscription.user_id == principal.user.id)
        ).all()
        if push.allowed_endpoint(sub.endpoint)
    ]
    return {
        "available": push.enabled(),
        "publicKey": get_settings().vapid_public_key,
        "endpoints": [sub.endpoint for sub in devices if sub.wants_reset],
        "marketEndpoints": [sub.endpoint for sub in devices if sub.wants_market],
    }


@router.post(
    "/auth/push",
    description="Turns one notification topic on for a device, `reset` unless `topic` says "
    "`market`, and leaves the other topic as it is. The endpoint must belong to a browser push "
    "service.",
)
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
    user_id = principal.user.id
    locale = body.locale if body.locale in get_settings().locale_list else "eng"
    with ended(db):
        db.refresh(principal.user, with_for_update=True)
        sub = None
        for _ in range(SUBSCRIBE_TRIES):
            mine = db.scalars(
                select(PushSubscription.endpoint).where(PushSubscription.user_id == user_id)
            ).all()
            if body.endpoint not in mine:
                if sum(push.allowed_endpoint(endpoint) for endpoint in mine) >= MAX_DEVICES:
                    raise HTTPException(
                        409, "Too many devices. Turn notifications off on one first."
                    )
                db.execute(
                    insert(PushSubscription)
                    .values(
                        endpoint=body.endpoint,
                        user_id=user_id,
                        p256dh=body.p256dh,
                        auth=body.auth,
                        wants_reset=False,
                        wants_market=False,
                    )
                    .on_conflict_do_nothing(index_elements=["endpoint"])
                )
            sub = db.scalar(
                select(PushSubscription)
                .where(PushSubscription.endpoint == body.endpoint)
                .with_for_update()
                .execution_options(populate_existing=True)
            )
            if sub is not None:
                break
        if sub is None:
            raise HTTPException(409, "This device changed just now. Try again.")
        if sub.user_id != user_id:
            sub.user_id = user_id
            sub.wants_reset = sub.wants_market = False
        sub.p256dh, sub.auth, sub.locale = body.p256dh, body.auth, locale
        if body.topic == "reset":
            sub.wants_reset, sub.reset_hour = True, body.reset_hour
        else:
            sub.wants_market = True
    return {"subscribed": True}


@router.post(
    "/auth/push/remove",
    description="Turns one notification topic off for a device, `reset` unless `topic` says "
    "`market`. The device is forgotten when no topic is left, and `subscribed` tells whether "
    "one is.",
)
def push_unsubscribe(
    body: PushOut,
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    check_csrf(request, principal)
    user_id = principal.user.id
    write_limiter.check(f"push-remove:{user_id}", get_settings().write_rate_limit_per_minute)
    mine = select(PushSubscription).where(
        PushSubscription.endpoint == body.endpoint, PushSubscription.user_id == user_id
    )
    with ended(db):
        if db.scalar(select(mine.exists())) is not True:
            return {"subscribed": False}
        db.refresh(principal.user, with_for_update=True)
        sub = db.scalar(mine.with_for_update().execution_options(populate_existing=True))
        if sub is None:
            return {"subscribed": False}
        if body.topic == "reset":
            sub.wants_reset = False
        else:
            sub.wants_market = False
        still_wanted = sub.wants_reset or sub.wants_market
        if not still_wanted:
            db.delete(sub)
    return {"subscribed": still_wanted}
