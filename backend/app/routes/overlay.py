from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Discriminator,
    Field,
    StrictInt,
    Tag,
    field_validator,
    model_validator,
)
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    client_address,
    read_limiter,
    require_principal,
    write_limiter,
)
from app.models import User
from app.routes import ask as ask_routes
from app.routes import market as market_routes
from app.routes import planet_scan as scan_routes
from app.routes.auth import DailyChangesIn, DailyIn, StarChangesIn, daily_after, save_stars
from app.routes.records import CreatureIn, RecordIn
from app.services import ask, asklog, cook_list, daily, market, overlay, records, stars
from app.services.editing import Actor

site_router = APIRouter(prefix="/api/auth/overlay", tags=["overlay"])
app_router = APIRouter(prefix="/v1/overlay", tags=["overlay"])

NO_STORE = {"Cache-Control": "no-store"}
LINKS_PER_MINUTE = 10
POLLS_PER_MINUTE = 60
QUESTIONS_PER_MINUTE = 10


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


class CookPickIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    servings: StrictInt = Field(ge=1, le=cook_list.MAX_SERVINGS)
    name: str = Field("", max_length=cook_list.MAX_NAME_SENT)

    @field_validator("name")
    @classmethod
    def _shown_name(cls, value: str) -> str:
        return cook_list.clean_name(value)


def _recipe_key(key: str) -> str:
    if not cook_list.is_recipe_key(key):
        raise ValueError("Unknown recipe.")
    return key


RecipeKey = Annotated[str, AfterValidator(_recipe_key)]


class CookChangesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    set: dict[RecipeKey, CookPickIn] = Field(default_factory=dict)
    remove: list[RecipeKey] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _few_changes(cls, data: Any) -> Any:
        if isinstance(data, dict):
            sent = [data.get(name) for name in ("set", "remove")]
            if sum(len(each) for each in sent if isinstance(each, dict | list)) > (
                cook_list.MAX_CHANGES
            ):
                raise ValueError("Too many changes at once.")
        return data


class WholeDailyIn(DailyIn):
    done: list[str] = Field(max_length=daily.MAX_DONE)
    custom: list[str] = Field(max_length=daily.MAX_CUSTOM)


DAILY_CHANGE_KEYS = frozenset({"add", "remove", "addCustom", "removeCustom"})
WHOLE_DAILY_KEYS = frozenset({"done", "custom"})


def _daily_form(body: Any) -> str:
    keys = body.keys() if isinstance(body, dict) else frozenset()
    return "whole" if WHOLE_DAILY_KEYS & keys and not DAILY_CHANGE_KEYS & keys else "changes"


DailyBody = Annotated[
    Annotated[WholeDailyIn, Tag("whole")] | Annotated[DailyChangesIn, Tag("changes")],
    Body(discriminator=Discriminator(_daily_form)),
]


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


def overlay_guest(request: Request, db: Session = Depends(get_session)) -> User | None:
    return overlay_user(request, db) if request.headers.get("authorization") else None


def _server(user: User) -> str | None:
    return ((user.planet or {}).get("player") or {}).get("server") or None


def _profile(user: User) -> dict[str, Any]:
    return {
        "user": {"id": str(user.id), "username": user.username},
        "found": (user.planet or {}).get("found") or {},
        "daily": daily.stored(user.planet),
        "stars": stars.stored(user.planet),
        "server": _server(user),
    }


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


@app_router.post(
    "/stars",
    description="Change the star levels of the signed-in player. `set` replaces a level and "
    "`merge` only raises it. A level of 0 without radiant in `set` clears the mark.",
)
def change_stars(
    body: StarChangesIn, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"overlay-stars:{user.id}", get_settings().write_rate_limit_per_minute)
    return JSONResponse({"stars": save_stars(db, user, body)}, headers=NO_STORE)


@app_router.post(
    "/daily",
    description="Change the signed-in player's daily list. Send only what changed: `add` and "
    "`remove` tick and untick task ids on `day` (YYYY-MM-DD), `addCustom` and `removeCustom` "
    "edit their own tasks. Each day keeps its own ticks, because servers start a new day at "
    "different hours: `day` and `done` are the day changed last and `otherDays` holds the ones "
    "before it, so show the ticks of the day the player's server is on. A day that has not "
    "started on any server is refused, and ticks for days before yesterday are not stored. "
    "Sending `day`, `done` and `custom` instead replaces "
    "that day's ticks and the own tasks.",
)
def save_daily(
    body: DailyBody, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"overlay-daily:{user.id}", get_settings().write_rate_limit_per_minute)
    db.refresh(user, with_for_update=True)
    user.planet = {**(user.planet or {}), "daily": daily_after(user.planet, body)}
    db.commit()
    return JSONResponse({"daily": daily.stored(user.planet)}, headers=NO_STORE)


def _actor(user: User) -> Actor:
    return Actor(user.id, user.role, is_bot=user.is_bot)


@app_router.get(
    "/catches",
    description="The signed-in player's own catch records, one per creature, newest first.",
)
def my_catches(
    user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    return JSONResponse(records.my_records(db, _actor(user)), headers=NO_STORE)


@app_router.post(
    "/catches",
    description="Put one catch of the signed-in player on the public records board. Only their "
    "biggest catch of a creature is kept, and the size must fit the creature's known range. "
    "`anonymous` hides their name on the board, or shows it when false. To change only that, "
    "send the size already on record. Left out, or sent with a smaller size, it changes nothing.",
)
def save_catch(
    body: RecordIn, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"catch-record:{user.id}", records.SAVES_PER_MINUTE)
    saved = records.save_own(
        db, _actor(user), creature=body.creature, size_cm=body.size_cm, anonymous=body.anonymous
    )
    db.commit()
    return JSONResponse(saved, headers=NO_STORE)


@app_router.post(
    "/catches/delete",
    description="Remove the signed-in player's own record for one creature.",
)
def delete_catch(
    body: CreatureIn, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"overlay-catches:{user.id}", get_settings().write_rate_limit_per_minute)
    records.delete_own(db, _actor(user), body.creature)
    db.commit()
    return JSONResponse({"record": None}, headers=NO_STORE)


@app_router.get(
    "/cooklist",
    description="The signed-in player's cooking list: `picks` maps a recipe's key, its id "
    "without the leading `recipe.`, to its `servings` and the `name` it was added under.",
)
def my_cook_list(
    user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    return JSONResponse({"picks": cook_list.stored(user.planet)}, headers=NO_STORE)


@app_router.post(
    "/cooklist",
    description="Change the signed-in player's cooking list. `remove` drops recipes, then `set` "
    "adds recipes or replaces their servings and name. Recipes not named are left alone. "
    "Answers with the whole list.",
)
def save_cook_list(
    body: CookChangesIn, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    write_limiter.check(f"overlay-cooklist:{user.id}", get_settings().write_rate_limit_per_minute)
    picks = cook_list.change(
        db, user, {key: pick.model_dump() for key, pick in body.set.items()}, body.remove
    )
    db.commit()
    return JSONResponse({"picks": picks}, headers=NO_STORE)


HEADERS_FOR_SITE_ROUTES = frozenset({b"content-type", b"x-real-ip"})


class OwnListingIn(market_routes.ListingIn):
    owner_ref: None = Field(None, alias="ownerRef")


class OwnPlanetScanIn(scan_routes.PlanetScanIn):
    owner_ref: None = Field(None, alias="ownerRef")


class OwnKeepIn(scan_routes.KeepIn):
    owner_ref: None = Field(None, alias="ownerRef")


class OwnIn(market_routes.OwnerIn):
    owner_ref: None = Field(None, alias="ownerRef")


def _member(user: User) -> Principal:
    return Principal(user, _actor(user))


def _without_other_identities(request: Request) -> Request:
    kept = [pair for pair in request.scope["headers"] if pair[0] in HEADERS_FOR_SITE_ROUTES]
    return Request({**request.scope, "headers": kept})


def _saved(db: Session, answer: dict[str, Any]) -> JSONResponse:
    db.commit()
    return JSONResponse(answer, headers=NO_STORE)


@app_router.get(
    "/market/mine",
    description="The signed-in player's own live Market listing or null, and `planetScan`: whether "
    "scanning is `available`, for how many days a planet can be kept listed (`keepDays`), their "
    "`scan` that is under way or just finished, and the planet they `keep` listed.",
)
def my_listing(
    request: Request, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    answer = market_routes.mine(
        _without_other_identities(request), owner_ref=None, principal=_member(user), db=db
    )
    return _saved(db, answer)


@app_router.post(
    "/market/mine",
    description="Save the signed-in player's own Market listing under the rules and limits of the "
    "Market page. `crops` and `shop` replace what was listed. `token` is always null.",
)
def save_my_listing(
    body: OwnListingIn,
    request: Request,
    user: User = Depends(overlay_user),
    db: Session = Depends(get_session),
) -> JSONResponse:
    answer = market_routes.save(body, _without_other_identities(request), _member(user), db)
    return _saved(db, answer)


@app_router.post(
    "/market/mine/delete",
    description="Remove the signed-in player's own Market listing, stop a scan under way and stop "
    "keeping their planet listed.",
)
def delete_my_listing(
    request: Request,
    _body: OwnIn | None = None,
    user: User = Depends(overlay_user),
    db: Session = Depends(get_session),
) -> JSONResponse:
    answer = market_routes.delete_mine(_without_other_identities(request), None, _member(user), db)
    return _saved(db, answer)


@app_router.get(
    "/market/catalog",
    description="What a listing may contain: the released crops the Greenmarket buys with their "
    "price ranges, the released items in the Glenn's Goods pools with their shop prices, the "
    "limits of a listing, and the crops each server wants now.",
)
def market_catalog(
    request: Request, _user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    read_limiter.check(
        f"{client_address(request)}|market", get_settings().read_rate_limit_per_minute
    )
    return _saved(db, market.public_catalog(db))


@app_router.get(
    "/market/planet-scan",
    description="The signed-in player's scan, looked up once more while it is under way: poll "
    "every three seconds. Answers with whether scanning is `available`, `keepDays`, the `scan` or "
    "null, the planet they `keep` listed or null, and their `listing`.",
)
def my_planet_scan(
    request: Request, user: User = Depends(overlay_user), db: Session = Depends(get_session)
) -> JSONResponse:
    answer = scan_routes.current(
        _without_other_identities(request), owner_ref=None, principal=_member(user), db=db
    )
    return _saved(db, answer)


@app_router.post(
    "/market/planet-scan",
    description="Scan the signed-in player's planet and put its crop prices on the Market. Send "
    "the `starCode`, optionally the player `name` for a new listing, and `keep` to scan the planet "
    "again after every price change. Scans started here and on the Market page share one "
    "allowance. The `scan` in the answer has a `reason` and `retryAt` when it failed. "
    "`token` is always null.",
)
def start_my_planet_scan(
    body: OwnPlanetScanIn,
    request: Request,
    user: User = Depends(overlay_user),
    db: Session = Depends(get_session),
) -> JSONResponse:
    answer = scan_routes.start(body, _without_other_identities(request), _member(user), db)
    return _saved(db, answer)


@app_router.post(
    "/market/planet-scan/stop",
    description="Stop the signed-in player's scan, or put away one that finished. `stopped` says "
    "whether a scan was under way. The listing stays as it is.",
)
def stop_my_planet_scan(
    body: OwnIn,
    request: Request,
    user: User = Depends(overlay_user),
    db: Session = Depends(get_session),
) -> JSONResponse:
    answer = scan_routes.stop(body, _without_other_identities(request), _member(user), db)
    return _saved(db, answer)


@app_router.post(
    "/market/planet-scan/keep",
    description="Turn scanning the signed-in player's planet again after every price change on or "
    "off with `keep`. Turning it on needs a scanned listing and lasts for `keepDays`.",
)
def keep_my_planet(
    body: OwnKeepIn,
    request: Request,
    user: User = Depends(overlay_user),
    db: Session = Depends(get_session),
) -> JSONResponse:
    answer = scan_routes.keep(body, _without_other_identities(request), _member(user), db)
    return _saved(db, answer)


class AskIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(max_length=2000)
    lang: str = Field("eng", max_length=8)


def _not_stored(reply: Any) -> Response:
    response = reply if isinstance(reply, Response) else JSONResponse(reply)
    response.headers.update(NO_STORE)
    return response


@app_router.get(
    "/ask",
    description="Whether the question box is switched on, its limits, who answers and questions to "
    "start with. `signInRequired` says whether a question needs the signed-in player's token.",
)
def ask_status(
    _user: User | None = Depends(overlay_guest), db: Session = Depends(get_session)
) -> JSONResponse:
    status = {
        **ask_routes.box_status(db),
        "signInRequired": get_settings().ask_overlay_sign_in,
    }
    return JSONResponse(status, headers=NO_STORE)


@app_router.post(
    "/ask",
    description="Ask a question about the game from the overlay. The answer is written by an "
    "automated helper from pages of this site, which are returned as sources. Signing in is "
    "optional unless `signInRequired` is set. A `429` says in `wait` how many seconds to wait.",
)
def ask_question(
    body: AskIn,
    request: Request,
    tasks: BackgroundTasks,
    user: User | None = Depends(overlay_guest),
    db: Session = Depends(get_session),
) -> Response:
    if user is None and get_settings().ask_overlay_sign_in:
        raise HTTPException(401, "Sign in to ask from the overlay.", headers=NO_STORE)
    if not ask.enabled():
        return _not_stored(ask_routes.switched_off())
    callers = ask_routes.caller_keys(request, Principal(user, _actor(user)) if user else None)
    try:
        write_limiter.check_all(
            tuple(f"overlay-ask:{caller}" for caller in callers), QUESTIONS_PER_MINUTE
        )
    except HTTPException as limited:
        return _not_stored(ask_routes.wait_reply(int((limited.headers or {})["Retry-After"])))
    reply = ask_routes.answer_question(
        db,
        tasks,
        question=body.question,
        lang=body.lang,
        callers=callers,
        source=asklog.OVERLAY,
    )
    return _not_stored(reply)


@app_router.post("/signout")
def sign_out(request: Request, db: Session = Depends(get_session)) -> Response:
    overlay.revoke(db, _bearer(request))
    db.commit()
    return Response(status_code=204, headers=NO_STORE)
