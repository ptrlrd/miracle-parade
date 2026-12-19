from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import BlueprintCreator, Entity, User
from app.serialize import public_condition
from app.services.blueprint_social import (
    NEEDS_IN_GAME_NAME,
    NeedsInGameName,
    checked_neighbors,
    creator_from_game_profile,
)
from app.services.editing import SCOPE_PROFILE, Actor, Forbidden, Invalid
from app.services.friends import clean_star_code
from app.services.market import shown_shape, shown_theme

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


def _creator(session: Session, user: User | None) -> BlueprintCreator | None:
    return session.get(BlueprintCreator, user.id) if user else None


def _friends(session: Session, creator: BlueprintCreator | None) -> list[dict[str, str]]:
    keys = list(creator.neighbors) if creator else []
    if not keys:
        return []
    names = dict(session.execute(select(Entity.key, Entity.name).where(Entity.key.in_(keys))).all())
    return [{"key": key, "name": (names.get(key) or {}).get("eng", "")} for key in keys]


def _answer(session: Session, user: User | None) -> dict[str, Any]:
    planet = (user.planet or {}) if user else {}
    creator = _creator(session, user)
    return {
        "exists": user is not None,
        "player": stored_player(planet),
        "planetName": planet.get("name") or "",
        "hasCreatorProfile": creator is not None,
        "friends": _friends(session, creator),
        "shape": shown_shape(session, user),
        "theme": shown_theme(user),
    }


def player_for_discord(session: Session, actor: Actor, discord_id: str) -> dict[str, Any]:
    require_profile_bot(actor)
    return _answer(session, _person(session, discord_id))


def save_for_discord(
    session: Session,
    actor: Actor,
    discord_id: str,
    *,
    username: str,
    player: dict[str, str],
    planet_name: str | None = None,
    friends: list[str] | None = None,
    shape: str | None = None,
    theme: str | None = None,
) -> dict[str, Any]:
    require_profile_bot(actor)
    check_neighbor(session, player)
    chosen = checked_neighbors(session, friends) if friends is not None else None
    user = _person(session, discord_id)
    player = check_star_code(player, stored_player((user.planet or {}) if user else {}))
    if user is None:
        user = User(discord_id=discord_id, username=username, role="member", planet={})
        session.add(user)
    planet = with_player(user.planet, player)
    if planet_name is not None:
        planet["name"] = planet_name
    user.planet = planet
    if shape is not None:
        user.passport_shape = shape
    if theme is not None:
        user.passport_theme = theme
    session.flush()
    refused = None
    if chosen is not None:
        try:
            creator_from_game_profile(session, Actor(user.id, user.role)).neighbors = chosen
        except NeedsInGameName:
            refused = NEEDS_IN_GAME_NAME
        session.flush()
    answer = _answer(session, user)
    if refused:
        answer["friendsRefused"] = refused
    return answer
