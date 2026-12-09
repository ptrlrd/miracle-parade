from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import User
from app.services.editing import SCOPE_PROFILE, Actor, Forbidden

PLAYER_FIELDS = ("name", "uid", "server", "starCode")
SAVES_PER_MINUTE = 6
LOOKUPS_PER_MINUTE = 120
USERNAME_MAX = 80


def require_profile_bot(actor: Actor) -> None:
    if not actor.is_bot or SCOPE_PROFILE not in actor.scopes:
        raise Forbidden("This API key lacks the profile:write scope.")


def stored_player(planet: dict[str, Any] | None) -> dict[str, str] | None:
    player = (planet or {}).get("player")
    if not player or not any(player.get(key) for key in PLAYER_FIELDS):
        return None
    return {key: player.get(key, "") for key in PLAYER_FIELDS}


def with_player(planet: dict[str, Any] | None, player: dict[str, str] | None) -> dict[str, Any]:
    kept = {key: value for key, value in (planet or {}).items() if key != "player"}
    if player and any(player.get(key) for key in PLAYER_FIELDS):
        kept["player"] = {key: player.get(key, "") for key in PLAYER_FIELDS}
    return kept


def _person(session: Session, discord_id: str) -> User | None:
    return session.scalar(select(User).where(User.discord_id == discord_id, User.is_bot.is_(False)))


def _answer(user: User | None) -> dict[str, Any]:
    return {"exists": user is not None, "player": stored_player(user.planet) if user else None}


def player_for_discord(session: Session, actor: Actor, discord_id: str) -> dict[str, Any]:
    require_profile_bot(actor)
    return _answer(_person(session, discord_id))


def save_for_discord(
    session: Session, actor: Actor, discord_id: str, *, username: str, player: dict[str, str]
) -> dict[str, Any]:
    require_profile_bot(actor)
    user = _person(session, discord_id)
    if user is None:
        user = User(discord_id=discord_id, username=username, role="member", planet={})
        session.add(user)
    user.planet = with_player(user.planet, player)
    session.flush()
    return _answer(user)
