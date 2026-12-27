import uuid
from collections.abc import Collection
from datetime import datetime
from typing import Any

from sqlalchemy import and_, not_, or_, select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import HoyolabLink, HoyolabNotice, User
from app.services import hoyolab_schedule
from app.services.hoyolab_access import has_access
from app.services.hoyolab_states import (
    HOLDS_THE_WHOLE_LINK,
    Feature,
    FeatureStatus,
    NoticeKind,
    Notify,
    Result,
)

FEED_LIMIT = 50
ACCOUNT_PAGE = "/account/hoyolab"
WHOLE_LINK = "link"
RESUME = "press Resume in `/hoyolab status`"
RESULT_KINDS = (NoticeKind.CHECKIN_RESULT, NoticeKind.CODE_RESULT)

STOPPED = {
    Feature.CHECKIN: "I stopped automatic check-in for your account",
    Feature.REDEEM: "I stopped redeeming codes for your account",
    WHOLE_LINK: "your link is on hold",
}
CAPTCHA = {
    Feature.CHECKIN: "Check in once yourself on HoYoLAB",
    Feature.REDEEM: "Redeem one code yourself on the official website",
    WHOLE_LINK: "Open HoYoLAB once yourself",
}
CODE_RESULTS = {
    Result.OK: "Redeemed `{code}`. Check your in-game mail.",
    Result.ALREADY_DONE: "`{code}` was already redeemed on your account.",
    Result.EXPIRED: "`{code}` has expired.",
    Result.USED_UP: "`{code}` has been used up.",
    Result.WRONG_REGION: "`{code}` does not work on your server.",
    Result.INVALID_CODE: "HoYoLAB does not know the code `{code}`.",
}


def text(kind: str, details: dict[str, Any]) -> str:
    feature = details.get("feature", WHOLE_LINK)
    stopped = STOPPED.get(feature, STOPPED[WHOLE_LINK])
    page = get_settings().frontend_url.rstrip("/") + ACCOUNT_PAGE
    match kind:
        case NoticeKind.CAPTCHA:
            advice = CAPTCHA.get(feature, CAPTCHA[WHOLE_LINK])
            return f"HoYoLAB asked for a captcha, so {stopped}. {advice}, then {RESUME}."
        case NoticeKind.COOKIES_REJECTED:
            return (
                f"HoYoLAB no longer accepts the cookies you linked, so {stopped}. "
                f"Link your account again to go on: {page}"
            )
        case NoticeKind.LINKED_ELSEWHERE:
            return (
                "The HoYoLAB account you linked is already linked to another account here, so I "
                "removed your new link and its cookies. Unlink it there first, then link again: "
                f"{page}"
            )
        case NoticeKind.CONSENT_OUTDATED:
            return (
                "The terms for HoYoLAB links have changed, so nothing runs for you right now. "
                f"Please review them and link again: {page}"
            )
        case NoticeKind.STOPPED_TOO_OFTEN:
            return (
                "HoYoLAB stopped your account three times in one day, so nothing runs for you "
                f"right now. To go on, link again the next day or later: {page}"
            )
        case NoticeKind.ACCESS_WITHDRAWN:
            return (
                "HoYoLAB links aren't open to your account right now, so nothing runs for you. If "
                "that doesn't change, I delete your link and its cookies on "
                f"<t:{details.get('deletion', 0)}:D>. You don't have to do anything."
            )
        case NoticeKind.NO_COOKIES if feature == WHOLE_LINK:
            return (
                f"Some cookies for the daily check-in are missing, so {stopped}. "
                f"Link again with all of them: {page}"
            )
        case NoticeKind.NO_COOKIES:
            return (
                f"Your link has no cookies for codes, so {stopped}. Link again to add them: {page}"
            )
        case NoticeKind.TOO_FREQUENT:
            return (
                f"HoYoLAB kept answering that there were too many requests, so {stopped}. "
                f"To try again, {RESUME}."
            )
        case NoticeKind.UNKNOWN_ANSWER:
            return (
                f"HoYoLAB gave three answers I do not understand, so {stopped}. "
                f"To try again, {RESUME}."
            )
        case NoticeKind.NO_ACCOUNT:
            return (
                f"HoYoLAB found no Petit Planet account for you, so {stopped}. "
                f"Once you have one, {RESUME}."
            )
        case NoticeKind.UNREACHABLE:
            return f"I could not reach HoYoLAB to check your link. To try again, {RESUME}."
        case NoticeKind.CHECKIN_SKIPPED:
            return (
                "We've reached what we can do for everyone in one day, so I couldn't check you in "
                f"today. Check in yourself on HoYoLAB before <t:{details.get('reset', 0)}:f>. "
                "Tomorrow you're near the front of the line."
            )
        case NoticeKind.LINK_CHECKED:
            return (
                "Your HoYoLAB link is checked, and what you turned on now runs by itself. "
                "See `/hoyolab status`."
            )
        case NoticeKind.CHECKIN_RESULT:
            if details.get("result") == Result.ALREADY_DONE:
                return "You were already checked in on HoYoLAB today."
            return "Checked in on HoYoLAB for today."
        case NoticeKind.CODE_RESULT:
            sentence = CODE_RESULTS.get(details.get("result"), "I tried the code `{code}`.")
            return sentence.format(code=details.get("code", ""))
    return "Something changed with your HoYoLAB link. See `/hoyolab status`."


def add(session: Session, link: HoyolabLink, kind: NoticeKind, now: datetime, **details) -> None:
    if link.notify == Notify.OFF or (kind in RESULT_KINDS and link.notify != Notify.ALL):
        return
    session.add(HoyolabNotice(user_id=link.user_id, kind=kind, details=details, created_at=now))


def problems(statuses: dict[Feature, str], *, verified: bool) -> list[dict[str, str]]:
    quiet = {FeatureStatus.PENDING, FeatureStatus.ACTIVE}
    if verified and statuses[Feature.CHECKIN] not in HOLDS_THE_WHOLE_LINK:
        shown = statuses
        quiet.add(FeatureStatus.NO_COOKIES)
    else:
        shown = {WHOLE_LINK: statuses[Feature.CHECKIN]}
    return [
        {"feature": feature, "status": status, "text": text(status, {"feature": feature})}
        for feature, status in shown.items()
        if status not in quiet
    ]


def undelivered(session: Session, now: datetime) -> list[dict[str, Any]]:
    today = hoyolab_schedule.day_start(hoyolab_schedule.day_of(now))
    withdrawn = HoyolabNotice.kind == NoticeKind.ACCESS_WITHDRAWN
    query = (
        select(HoyolabNotice, User.discord_id)
        .join(User, User.id == HoyolabNotice.user_id)
        .where(
            HoyolabNotice.delivered_at.is_(None),
            User.discord_id.is_not(None),
            or_(and_(has_access(), not_(withdrawn)), and_(not_(has_access()), withdrawn)),
            or_(
                HoyolabNotice.kind != NoticeKind.CHECKIN_SKIPPED, HoyolabNotice.created_at >= today
            ),
        )
        .order_by(HoyolabNotice.created_at, HoyolabNotice.id)
        .limit(FEED_LIMIT)
    )
    return [
        {
            "id": str(notice.id),
            "discordId": discord_id,
            "kind": notice.kind,
            "details": notice.details,
            "text": text(notice.kind, notice.details),
            "createdAt": notice.created_at.isoformat(),
        }
        for notice, discord_id in session.execute(query)
    ]


def mark_delivered(session: Session, ids: Collection[uuid.UUID], now: datetime) -> int:
    result = session.execute(
        update(HoyolabNotice)
        .where(HoyolabNotice.id.in_(ids), HoyolabNotice.delivered_at.is_(None))
        .values(delivered_at=now)
    )
    return result.rowcount
