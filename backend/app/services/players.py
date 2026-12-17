from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Entity, User
from app.serialize import public_condition
from app.services.editing import SCOPE_PROFILE, Actor, Forbidden, Invalid
from app.services.friends import clean_star_code

PLAYER_FIELDS = ("name", "uid", "server", "starCode", "neighbor")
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


def check_neighbor(session: Session, player: dict[str, str] | None) -> None:
    key = (player or {}).get("neighbor")
    if not key:
        return
    known = session.scalar(
        select(Entity.id).where(Entity.key == key, Entity.kind == "neighbor", public_condition())
    )
    if known is None:
        raise Invalid("Pick a neighbor from the list.")


def check_star_code(player: dict[str, str], stored: dict[str, str] | None = None) -> dict[str, str]:
    code = (player.get("starCode") or "").strip()
    if not code:
        return {**player, "starCode": ""}
    kept = (stored or {}).get("starCode") or None
    return {
        **player,
        "starCode": clean_star_code(code, player.get("server") or None, kept),
    }


def _person(session: Session, discord_id: str) -> User | None:
    return session.scalar(select(User).where(User.discord_id == discord_id, User.is_bot.is_(False)))


def _answer(user: User | None) -> dict[str, Any]:
    planet = (user.planet or {}) if user else {}
    return {
        "exists": user is not None,
        "player": stored_player(planet),
        "planetName": planet.get("name") or "",
    }


def player_for_discord(session: Session, actor: Actor, discord_id: str) -> dict[str, Any]:
    require_profile_bot(actor)
    return _answer(_person(session, discord_id))


def save_for_discord(
    session: Session,
    actor: Actor,
    discord_id: str,
    *,
    username: str,
    player: dict[str, str],
    planet_name: str | None = None,
) -> dict[str, Any]:
    require_profile_bot(actor)
    check_neighbor(session, player)
    user = _person(session, discord_id)
    player = check_star_code(player, stored_player((user.planet or {}) if user else {}))
    if user is None:
        user = User(discord_id=discord_id, username=username, role="member", planet={})
        session.add(user)
    planet = with_player(user.planet, player)
    if planet_name is not None:
        planet["name"] = planet_name
    user.planet = planet
    session.flush()
    return _answer(user)
