import uuid

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import HoyolabLink
from app.services import hoyolab_vault
from app.services.hoyolab_vault import SealedCookies, VaultError

EVERYONE = "*"


def available_to(discord_id: str | None) -> bool:
    settings = get_settings()
    if not (settings.hoyolab_enabled and settings.hoyolab_public_key and discord_id):
        return False
    allowed = settings.hoyolab_allowed_list
    return EVERYONE in allowed or discord_id in allowed


def unlink(session: Session, user_id: uuid.UUID) -> bool:
    result = session.execute(delete(HoyolabLink).where(HoyolabLink.user_id == user_id))
    return result.rowcount > 0


def rewrap_all(session: Session) -> dict[str, int]:
    report = {"rewrapped": 0, "failed": 0}
    stale = (
        select(HoyolabLink)
        .where(HoyolabLink.key_id != hoyolab_vault.current_key_id())
        .order_by(HoyolabLink.user_id)
        .with_for_update()
    )
    for link in session.scalars(stale):
        try:
            sealed = hoyolab_vault.rewrap(link.user_id, SealedCookies(link.key_id, link.secret))
        except VaultError:
            report["failed"] += 1
            continue
        link.key_id, link.secret = sealed.key_id, sealed.secret
        report["rewrapped"] += 1
    return report
