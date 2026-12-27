from sqlalchemy import ColumnElement, and_, false

from app.config import get_settings
from app.models import User


def has_access() -> ColumnElement[bool]:
    settings = get_settings()
    if not (settings.hoyolab_enabled and settings.hoyolab_public_key):
        return false()
    known = User.discord_id.is_not(None)
    allowed = settings.hoyolab_access
    return known if allowed.everybody else and_(known, User.discord_id.in_(allowed.discord_ids))
