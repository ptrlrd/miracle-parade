import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.discord import DiscordClient
from app.models import ROLES, ApiKey, User, UserSession
from app.security import new_api_key, new_token, sha256
from app.services.editing import ALL_SCOPES, KNOWN_SCOPES


def _ids(value: str) -> set[str]:
    return {x.strip() for x in value.split(",") if x.strip()}


def role_for(discord_roles: list[str] | None, settings: Settings | None = None) -> str:
    settings = settings or get_settings()
    held = set(discord_roles or [])
    if held & _ids(settings.discord_role_admin):
        return "admin"
    if held & _ids(settings.discord_role_editor):
        return "editor"
    return "member"


def discord_account(session: Session, discord_id: str, username: str) -> User:
    new = insert(User).values(discord_id=discord_id, username=username)
    session.execute(new.on_conflict_do_nothing(index_elements=["discord_id"]))
    return session.scalars(select(User).where(User.discord_id == discord_id)).one()


def login_with_discord(session: Session, client: DiscordClient, code: str) -> tuple[User, str, str]:
    settings = get_settings()
    access_token = client.exchange_code(code)
    profile = client.fetch_user(access_token)
    roles = (
        client.fetch_member_roles(access_token, settings.discord_guild_id)
        if settings.discord_guild_id
        else None
    )
    discord_id = str(profile["id"])
    username = str(profile.get("username") or discord_id)
    user = discord_account(session, discord_id, username)
    user.username = username
    user.avatar = profile.get("avatar")
    user.role = role_for(roles, settings)
    user.last_login_at = datetime.now(UTC)
    session.flush()

    session.execute(delete(UserSession).where(UserSession.expires_at < datetime.now(UTC)))
    token, csrf = new_token(), new_token()
    session.add(
        UserSession(
            token_hash=sha256(token),
            user_id=user.id,
            csrf_token=csrf,
            expires_at=datetime.now(UTC) + timedelta(hours=settings.session_ttl_hours),
        )
    )
    session.flush()
    return user, token, csrf


def create_dev_session(session: Session, username: str, role: str = "editor") -> tuple[User, str]:
    if role not in ROLES:
        raise ValueError(f"unknown role '{role}'")
    discord_id = f"dev:{username}"
    user = session.scalar(select(User).where(User.discord_id == discord_id))
    if user is None:
        user = User(discord_id=discord_id, username=username)
        session.add(user)
    user.role = role
    user.last_login_at = datetime.now(UTC)
    session.flush()
    token = new_token()
    session.add(
        UserSession(
            token_hash=sha256(token),
            user_id=user.id,
            csrf_token=new_token(),
            expires_at=datetime.now(UTC) + timedelta(hours=get_settings().session_ttl_hours),
        )
    )
    session.flush()
    return user, token


def session_for_token(session: Session, token: str) -> UserSession | None:
    row = session.scalar(select(UserSession).where(UserSession.token_hash == sha256(token)))
    if row is None or row.expires_at <= datetime.now(UTC):
        return None
    return row


def logout(session: Session, session_id: uuid.UUID) -> None:
    session.execute(delete(UserSession).where(UserSession.id == session_id))


def api_key_for(session: Session, key: str) -> ApiKey | None:
    row = session.scalar(select(ApiKey).where(ApiKey.key_hash == sha256(key)))
    if row is None or row.revoked_at is not None:
        return None
    row.last_used_at = datetime.now(UTC)
    return row


def create_bot(
    session: Session, name: str, role: str = "editor", scopes: tuple[str, ...] = ALL_SCOPES
) -> tuple[User, str]:
    if role not in ROLES:
        raise ValueError(f"unknown role '{role}'")
    unknown = set(scopes) - set(KNOWN_SCOPES)
    if unknown:
        raise ValueError(f"unknown scopes: {', '.join(sorted(unknown))}")
    user = session.scalar(select(User).where(User.username == name, User.is_bot.is_(True)))
    if user is None:
        user = User(username=name, is_bot=True)
        session.add(user)
    user.role = role
    session.flush()
    key = new_api_key()
    session.add(
        ApiKey(
            owner_id=user.id, name=name, key_hash=sha256(key), prefix=key[:8], scopes=list(scopes)
        )
    )
    session.flush()
    return user, key


def revoke_keys(session: Session, name: str) -> int:
    user = session.scalar(select(User).where(User.username == name, User.is_bot.is_(True)))
    if user is None:
        return 0
    keys = session.scalars(
        select(ApiKey).where(ApiKey.owner_id == user.id, ApiKey.revoked_at.is_(None))
    ).all()
    for key in keys:
        key.revoked_at = datetime.now(UTC)
    return len(keys)
