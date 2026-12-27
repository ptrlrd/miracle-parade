from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import HoyolabLink, User
from app.services import hoyolab_links, hoyolab_usage
from app.services.auth import discord_account
from app.services.editing import SCOPE_HOYOLAB_COOKIES, Actor, Forbidden
from app.services.hoyolab_consent import DISCORD_CONSENT_TEXT, DISCORD_CONSENT_VERSION
from app.services.hoyolab_cookies import CHECKIN_SETS, REFUSED_PREFIX, HoyolabCookies
from app.services.hoyolab_links import HoyolabRefusal
from app.services.hoyolab_states import LinkSource, Notify

LINKS_WINDOW = timedelta(hours=1)
LINKS_LOCK = 176_057
CHECKIN_NAMES = frozenset(name for names in CHECKIN_SETS for name in names)


def links_per_hour() -> int:
    return get_settings().hoyolab_discord_links_per_hour


def may_link(actor: Actor) -> bool:
    return actor.is_bot and SCOPE_HOYOLAB_COOKIES in actor.scopes


def require_cookie_bot(actor: Actor) -> None:
    if not may_link(actor):
        raise Forbidden("This API key lacks the hoyolab:link-cookies scope.")


def offer(actor: Actor, discord_id: str) -> dict[str, Any] | None:
    if not (may_link(actor) and hoyolab_links.available_to(discord_id)):
        return None
    return {"consentVersion": DISCORD_CONSENT_VERSION, "consentText": DISCORD_CONSENT_TEXT}


def too_many_links() -> HoyolabRefusal:
    return HoyolabRefusal(429, "link_limit", "Too many people are linking right now.")


def checkin_cookies(sent: Mapping[str, str]) -> HoyolabCookies:
    unexpected = [name for name in sent if name not in CHECKIN_NAMES]
    if unexpected and not any(name.lower().startswith(REFUSED_PREFIX) for name in unexpected):
        raise HoyolabRefusal(422, "extra_cookies", "Send only the cookies for the daily check-in.")
    if any("=" in value.strip().rstrip("=") for value in sent.values()):
        raise HoyolabRefusal(422, "invalid_value", hoyolab_links.COOKIE_MESSAGES["invalid_value"])
    return hoyolab_links.cookies_from(sent, redeem=False)


def _hold_a_place(session: Session, now: datetime) -> None:
    session.execute(select(func.pg_advisory_xact_lock(LINKS_LOCK)))
    recent = select(func.count()).where(
        HoyolabLink.source == LinkSource.DISCORD, HoyolabLink.consented_at > now - LINKS_WINDOW
    )
    if session.scalar(recent) >= links_per_hour():
        raise too_many_links()


def link(
    session: Session,
    discord_id: str,
    username: str,
    cookies: HoyolabCookies,
    agreed_version: int,
) -> User:
    now = datetime.now(UTC)
    _hold_a_place(session, now)
    user = discord_account(session, discord_id, username.strip() or discord_id)
    hoyolab_usage.lock(session, user.id, now)
    earlier = session.get(HoyolabLink, user.id, with_for_update=True, populate_existing=True)
    if earlier is not None and earlier.source == LinkSource.SITE:
        raise HoyolabRefusal(
            409,
            "linked_on_site",
            "You already linked on the website. Unlink first, or link again there.",
        )
    hoyolab_links.link_account(
        session,
        user,
        cookies,
        auto_checkin=True,
        auto_redeem=False,
        notify=Notify(earlier.notify) if earlier else Notify.PROBLEMS,
        agreed_version=agreed_version,
        source=LinkSource.DISCORD,
    )
    return user
