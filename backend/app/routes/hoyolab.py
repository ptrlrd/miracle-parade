import uuid
from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy.orm import Session

from app.db import ended, get_session
from app.deps import (
    HOUR_SECONDS,
    Principal,
    check_csrf,
    read_limiter,
    require_actor,
    require_principal,
    require_writer_request,
    write_limiter,
)
from app.models import User
from app.services import hoyolab_discord, hoyolab_links, hoyolab_notices
from app.services.editing import Actor, Forbidden
from app.services.hoyolab_states import JobSource, Notify

DISCORD_ID = Path(pattern=r"^[0-9]{17,20}$")
SCOPE_NOTE = "Only API keys with the hoyolab:link scope may ask."
DISCORD_LINKS = "hoyolab-discord-links"


def _never_stored(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(
    prefix="/api/editor/hoyolab", tags=["hoyolab"], dependencies=[Depends(_never_stored)]
)


class LooseModel(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)


class LinkIn(LooseModel):
    cookies: SecretStr = Field(max_length=20_000)
    understood: Literal[True]
    own_account: Literal[True] = Field(alias="ownAccount")
    consent_version: int = Field(alias="consentVersion")
    auto_checkin: bool = Field(False, alias="autoCheckin")
    auto_redeem: bool = Field(False, alias="autoRedeem")
    notify: Notify = Notify.PROBLEMS


class DiscordLinkIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cookies: dict[str, SecretStr] = Field(max_length=3)
    understood: Literal[True]
    own_account: Literal[True] = Field(alias="ownAccount")
    consent_version: int = Field(alias="consentVersion")
    source: Literal["discord"]
    username: str = Field("", max_length=100)


class SettingsIn(LooseModel):
    auto_checkin: bool | None = Field(None, alias="autoCheckin")
    auto_redeem: bool | None = Field(None, alias="autoRedeem")
    notify: Notify | None = None


class RedeemIn(LooseModel):
    code: str | None = Field(None, max_length=40)


class DeliveredIn(LooseModel):
    ids: list[uuid.UUID] = Field(max_length=hoyolab_notices.FEED_LIMIT)


def _signed_in(principal: Principal = Depends(require_principal)) -> User:
    if principal.session is None:
        raise Forbidden("Sign in on the site for this.")
    return principal.user


def _writer(
    _actor: Actor = Depends(require_writer_request), user: User = Depends(_signed_in)
) -> User:
    return user


def _leaver(
    request: Request,
    principal: Principal = Depends(require_principal),
    user: User = Depends(_signed_in),
) -> User:
    check_csrf(request, principal)
    return user


def _jobs(session: Session, jobs: list) -> dict[str, Any]:
    answer = [hoyolab_links.job_payload(job) for job in jobs]
    session.commit()
    return {"jobs": answer}


def _saved(session: Session, user: User | None) -> dict[str, Any]:
    answer = hoyolab_links.status(session, user)
    session.commit()
    return answer


@router.get(
    "",
    description="Whether the signed-in user may link a HoYoLAB account, and the state of their "
    "link: switches, last check-in, the newest 50 tried codes, recent jobs and anything paused.",
)
def my_status(
    user: User = Depends(_signed_in), db: Session = Depends(get_session)
) -> dict[str, Any]:
    read_limiter.check(f"hoyolab-status:{user.id}", hoyolab_links.SITE_LOOKUPS_PER_MINUTE)
    return hoyolab_links.status(db, user)


@router.post(
    "/link",
    description="Link or relink the signed-in user's own HoYoLAB account. Only the cookies that "
    "check-in and codes need are kept, sealed. The answer never repeats them.",
)
def link(
    body: LinkIn, user: User = Depends(_writer), db: Session = Depends(get_session)
) -> dict[str, Any]:
    hoyolab_links.require_available(user)
    cookies = hoyolab_links.cookies_from(body.cookies.get_secret_value(), redeem=body.auto_redeem)
    hoyolab_links.link_account(
        db,
        user,
        cookies,
        auto_checkin=body.auto_checkin,
        auto_redeem=body.auto_redeem,
        notify=body.notify,
        agreed_version=body.consent_version,
    )
    return _saved(db, user)


@router.post(
    "/settings",
    description="Turn the daily check-in and new codes on or off, and choose which messages the "
    "Discord bot sends. A field that is left out stays as it is.",
)
def settings(
    body: SettingsIn, user: User = Depends(_writer), db: Session = Depends(get_session)
) -> dict[str, Any]:
    hoyolab_links.change_settings(db, user, **body.model_dump())
    return _saved(db, user)


@router.post("/checkin", description="Ask for a check-in now. Answers with the queued job.")
def checkin(user: User = Depends(_writer), db: Session = Depends(get_session)) -> dict[str, Any]:
    return _jobs(db, hoyolab_links.request_checkin(db, user, JobSource.SITE))


@router.post(
    "/redeem",
    description="Ask for one code, or with no code for every usable code this account has not "
    "tried. Answers with one queued job per code.",
)
def redeem(
    body: RedeemIn, user: User = Depends(_writer), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return _jobs(db, hoyolab_links.request_redeem(db, user, JobSource.SITE, body.code))


@router.post("/resume", description="Go on after a captcha or another pause.")
def resume(user: User = Depends(_writer), db: Session = Depends(get_session)) -> dict[str, Any]:
    hoyolab_links.resume(db, user, JobSource.SITE)
    return _saved(db, user)


@router.post(
    "/unlink",
    description="Delete the signed-in user's cookies, check-in history and code history. Works "
    "even while the feature is switched off. Only the counts behind the daily limits stay, until "
    "the day is over.",
)
def unlink(user: User = Depends(_leaver), db: Session = Depends(get_session)) -> dict[str, Any]:
    unlinked = hoyolab_links.unlink(db, user.id)
    db.commit()
    return {"unlinked": unlinked}


def _bot(actor: Actor = Depends(require_actor)) -> Actor:
    hoyolab_links.require_link_bot(actor)
    read_limiter.check(f"hoyolab-bot:{actor.user_id}", hoyolab_links.BOT_REQUESTS_PER_MINUTE)
    return actor


def _found(
    discord_id: str = DISCORD_ID,
    _actor: Actor = Depends(_bot),
    db: Session = Depends(get_session),
) -> User | None:
    read_limiter.check(f"hoyolab-lookup:{discord_id}", hoyolab_links.BOT_LOOKUPS_PER_MINUTE)
    with ended(db):
        return hoyolab_links.person(db, discord_id)


def _acting(discord_id: str = DISCORD_ID, user: User | None = Depends(_found)) -> User | None:
    write_limiter.check(f"hoyolab:{discord_id}", hoyolab_links.BOT_ACTIONS_PER_MINUTE)
    return user


def _cookie_bot(actor: Actor = Depends(_bot)) -> Actor:
    hoyolab_discord.require_cookie_bot(actor)
    return actor


def _require_room_for_a_link() -> None:
    try:
        write_limiter.check(
            DISCORD_LINKS, hoyolab_discord.links_per_hour(), window=HOUR_SECONDS, record=False
        )
    except HTTPException as full:
        raise hoyolab_discord.too_many_links() from full


@router.get(
    "/discord/{discord_id}",
    description=f"The link of one Discord user, in the shape the site gets. {SCOPE_NOTE}",
)
def discord_status(
    discord_id: str = DISCORD_ID,
    actor: Actor = Depends(_bot),
    user: User | None = Depends(_found),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    answer = hoyolab_links.status(db, user)
    return {
        **answer,
        "available": hoyolab_links.available_to(discord_id),
        "discordLink": hoyolab_discord.offer(actor, discord_id),
    }


@router.post(
    "/discord/{discord_id}/link",
    description="Link one Discord user's own HoYoLAB account for the daily check-in only, making "
    "their account when needed. Takes the three check-in cookies by name and refuses any other. "
    "A link made on the site is never replaced. The answer never repeats the cookies. Only API "
    "keys that have the hoyolab:link-cookies scope next to hoyolab:link may ask.",
)
def discord_link(
    body: DiscordLinkIn,
    discord_id: str = DISCORD_ID,
    _actor: Actor = Depends(_cookie_bot),
    _user: User | None = Depends(_acting),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _require_room_for_a_link()
    if not hoyolab_links.available_to(discord_id):
        raise hoyolab_links.not_available()
    cookies = hoyolab_discord.checkin_cookies(
        {name: value.get_secret_value() for name, value in body.cookies.items()}
    )
    user = hoyolab_discord.link(db, discord_id, body.username, cookies, body.consent_version)
    answer = _saved(db, user)
    write_limiter.record(DISCORD_LINKS)
    return answer


@router.get(
    "/discord/{discord_id}/jobs",
    description="Up to 50 jobs of one Discord user by id, in the order asked for, however many "
    "newer ones there are. An id that is not theirs, or whose job ended over a week ago, is left "
    f"out. {SCOPE_NOTE}",
)
def discord_jobs(
    ids: list[uuid.UUID] = Query(max_length=hoyolab_links.JOBS_PER_LOOKUP),
    user: User | None = Depends(_found),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return {"jobs": hoyolab_links.jobs(db, user, ids)}


@router.post(
    "/discord/{discord_id}/settings",
    description=f"Change one Discord user's switches and messages. {SCOPE_NOTE}",
)
def discord_settings(
    body: SettingsIn, user: User | None = Depends(_acting), db: Session = Depends(get_session)
) -> dict[str, Any]:
    hoyolab_links.change_settings(db, user, **body.model_dump())
    return _saved(db, user)


@router.post(
    "/discord/{discord_id}/checkin",
    description="Queue a check-in for one Discord user. Ask for the job by id for the "
    f"result. {SCOPE_NOTE}",
)
def discord_checkin(
    user: User | None = Depends(_acting), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return _jobs(db, hoyolab_links.request_checkin(db, user, JobSource.DISCORD))


@router.post(
    "/discord/{discord_id}/redeem",
    description="Queue one code, or every usable code, for one Discord user. Ask for the "
    f"jobs by id for the results. {SCOPE_NOTE}",
)
def discord_redeem(
    body: RedeemIn, user: User | None = Depends(_acting), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return _jobs(db, hoyolab_links.request_redeem(db, user, JobSource.DISCORD, body.code))


@router.post(
    "/discord/{discord_id}/resume",
    description=f"Go on after a captcha or another pause for one Discord user. {SCOPE_NOTE}",
)
def discord_resume(
    user: User | None = Depends(_acting), db: Session = Depends(get_session)
) -> dict[str, Any]:
    hoyolab_links.resume(db, user, JobSource.DISCORD)
    return _saved(db, user)


@router.post(
    "/discord/{discord_id}/unlink",
    description="Delete everything kept for one Discord user's link. Works even while the "
    f"feature is switched off. {SCOPE_NOTE}",
)
def discord_unlink(
    user: User | None = Depends(_acting), db: Session = Depends(get_session)
) -> dict[str, Any]:
    unlinked = user is not None and hoyolab_links.unlink(db, user.id)
    db.commit()
    return {"unlinked": unlinked}


@router.get(
    "/notices",
    description=f"Direct messages waiting to be sent, oldest first, with their text. {SCOPE_NOTE}",
)
def notices(_actor: Actor = Depends(_bot), db: Session = Depends(get_session)) -> dict[str, Any]:
    return {"notices": hoyolab_notices.undelivered(db, datetime.now(UTC))}


@router.post(
    "/notices/delivered",
    description="Mark direct messages as handled, also when a player's messages are closed. "
    f"{SCOPE_NOTE}",
)
def delivered(
    body: DeliveredIn, _actor: Actor = Depends(_bot), db: Session = Depends(get_session)
) -> dict[str, Any]:
    marked = hoyolab_notices.mark_delivered(db, body.ids, datetime.now(UTC))
    db.commit()
    return {"delivered": marked}
