import uuid
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from sqlalchemy.orm import Session

from app import metrics
from app.config import get_settings
from app.db import get_session
from app.deps import (
    create_limiter,
    read_limiter,
    require_actor,
    require_writer_request,
    write_limiter,
)
from app.routes.auth import PLANET_NAME_MAX, CharacterIn, PlayerIn
from app.services import collections, editing, insights, notify, players, stats, uid_import
from app.services.editing import Actor, Invalid

router = APIRouter(prefix="/api/editor", tags=["editor"])

Status = Literal["pending", "approved", "rejected", "reverted"]


def _count(action: str, revision: Any) -> Any:
    metrics.edits.labels(action=action, kind=metrics.kind_label(revision.entity.kind)).inc()
    return revision


def _sent(revision: Any) -> Any:
    return _count("published" if revision.status == "approved" else "submitted", revision)


def _announce(tasks: BackgroundTasks, revision: Any) -> dict[str, Any]:
    payload = editing.revision_payload(revision)
    if payload["status"] == "pending":
        message = notify.review_message(payload, get_settings().frontend_url)
        tasks.add_task(notify.send, message)
    return payload


def _announce_decision(tasks: BackgroundTasks, revision: Any) -> dict[str, Any]:
    payload = editing.revision_payload(revision)
    tasks.add_task(notify.send, notify.decision_message(payload))
    return payload


def _may_create(actor: Actor) -> None:
    create_limiter.check(
        str(actor.user_id), get_settings().create_rate_limit_per_minute, record=False
    )


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class EditIn(StrictModel):
    name: dict[str, str | None] | None = None
    description: dict[str, str | None] | None = None
    notes: dict[str, str | None] | None = None
    override: dict[str, Any] | None = None
    markers: dict[str, dict[str, Any] | None] | None = None
    comment: str = Field("", max_length=editing.MAX_COMMENT)


class NoteIn(StrictModel):
    note: str | None = Field(None, max_length=editing.MAX_COMMENT)


class CommentIn(StrictModel):
    comment: str = Field("", max_length=editing.MAX_COMMENT)


class VisibilityIn(StrictModel):
    visibility: Literal["public", "unnamed", "held", "dormant"]
    comment: str = Field("", max_length=editing.MAX_COMMENT)


PULSES_PER_MINUTE = 90


class PulseIn(StrictModel):
    kind: Literal["view", "search"]
    lang: str = Field("eng", max_length=8)
    path: str = Field("", max_length=300)
    query: str = Field("", max_length=200)
    results: int = Field(0, ge=0, le=100000)
    clicked: bool = False


@router.post(
    "/pulse",
    status_code=204,
    description="Anonymous usage counts: one page opened, or one search finished. "
    "Stored only as daily totals, with nothing that identifies the visitor.",
)
def pulse(body: PulseIn, request: Request, db: Session = Depends(get_session)) -> None:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|pulse", PULSES_PER_MINUTE)
    if body.kind == "view":
        insights.record_view(db, body.path, body.lang)
    else:
        insights.record_search(db, body.query, body.lang, body.results, body.clicked)


@router.get(
    "/collections/discord/{discord_id}",
    description="Collection totals for the account signed in with one Discord user. "
    "Only API keys with the collections:read scope may ask.",
)
def discord_collection(
    discord_id: str = Path(pattern=r"^[A-Za-z0-9_-]{2,40}$"),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    read_limiter.check(f"collections:{actor.user_id}", collections.LOOKUPS_PER_MINUTE)
    found = collections.collection_for_discord(db, actor, discord_id)
    if found is None:
        raise HTTPException(404, "No account for that Discord user.")
    return found


DISCORD_ID = r"^[A-Za-z0-9_-]{2,40}$"


class DiscordPlayerIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    username: str = Field("", max_length=players.USERNAME_MAX)
    player: PlayerIn = Field(default_factory=lambda: PlayerIn())
    planet_name: str | None = Field(None, alias="planetName", max_length=PLANET_NAME_MAX)
    friends: list[str] | None = Field(None, max_length=50)
    shape: Literal["wide", "tall"] | None = None
    theme: Literal["classic", "sunset", "night", "starsea", "paper"] | None = None

    @field_validator("planet_name")
    @classmethod
    def _trimmed(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


def _readable(wrong: ValidationError) -> str:
    first = wrong.errors()[0]
    message = str(first.get("msg", "")).removeprefix("Value error, ")
    field = ".".join(str(part) for part in first.get("loc", ()))
    return message if "ctx" in first and "error" in first["ctx"] else f"{field}: {message}"


@router.get(
    "/players/discord/{discord_id}",
    description="The in-game details one Discord user saved, with the passport image shape "
    "and theme they chose. "
    "Only API keys with the profile:write scope may ask.",
)
def discord_player(
    discord_id: str = Path(pattern=DISCORD_ID),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    players.require_profile_bot(actor)
    read_limiter.check(f"players:{actor.user_id}", players.LOOKUPS_PER_MINUTE)
    return players.player_for_discord(db, actor, discord_id)


@router.post(
    "/players/discord/{discord_id}",
    description="Save the in-game details of one Discord user, making their account when needed. "
    "An optional friends list of up to 3 public neighbor keys sets their best friends, replacing "
    "the list (empty clears it, leaving it out keeps it). An account with no MiniCorner profile "
    "gets one made from its saved in-game name; with no in-game name the details are still "
    "saved and the answer carries friendsRefused no-in-game-name. A friends list that is not "
    "valid answers 422 and nothing in the request is saved, so send the details again without "
    "friends. An optional shape (wide or tall) sets the passport image shape, leaving it out "
    "keeps it. An optional theme (classic, sunset, night, starsea or paper) sets the passport "
    "image look the same way. "
    "Only API keys with the profile:write scope may save.",
)
def save_discord_player(
    body: dict[str, Any],
    discord_id: str = Path(pattern=DISCORD_ID),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    players.require_profile_bot(actor)
    write_limiter.check(f"players:{discord_id}", players.SAVES_PER_MINUTE)
    try:
        checked = DiscordPlayerIn.model_validate(body)
    except ValidationError as wrong:
        raise Invalid(_readable(wrong)) from wrong
    username = checked.username.strip() or discord_id
    saved = players.save_for_discord(
        db,
        actor,
        discord_id,
        username=username,
        player=checked.player.model_dump(by_alias=True),
        planet_name=checked.planet_name,
        friends=checked.friends,
        shape=checked.shape,
        theme=checked.theme,
    )
    db.commit()
    return saved


class DiscordLookIn(StrictModel):
    uid: str = Field(pattern=r"^[0-9]{6,12}$")


@router.post(
    "/players/discord/{discord_id}/look",
    description="Look up an in-game UID and save the outfit that player is wearing as the saved "
    "look of the account signed in with one Discord user, so their passport card shows it. "
    "Only pieces the outfit studio knows are used, the body is never left bare, and the saved "
    "skin, hair and eye colors are kept. The answer says whether a look was saved, the pieces "
    "and colors saved, how many pieces were worn, how many were left out, how many shared a "
    "slot with another piece, and whether an earlier look was replaced. The account must "
    "exist (404 otherwise); an unknown UID answers 404, a lookup switched off answers 503 and "
    "too many tries for one Discord user or one API key answer 429. "
    "Only API keys with the profile:write scope may save.",
)
def save_discord_look(
    body: DiscordLookIn,
    discord_id: str = Path(pattern=DISCORD_ID),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    players.require_profile_bot(actor)
    if not uid_import.enabled():
        raise uid_import.UidImportOff("Importing from a UID is switched off.")
    user = uid_import.account_for_discord(db, discord_id)
    write_limiter.check(f"uid-look-key:{actor.user_id}", uid_import.KEY_LOOKUPS_PER_MINUTE)
    write_limiter.check(f"uid-look:{discord_id}", uid_import.LOOKUPS_PER_MINUTE)
    write_limiter.check(
        f"uid-look-hour:{discord_id}", uid_import.LOOKUPS_PER_HOUR, window=uid_import.HOUR_SECONDS
    )
    answer = uid_import.look_for_uid(db, body.uid, user)
    look = answer.pop("look")
    if look is None:
        db.rollback()
        return {**answer, "saved": False, "pieces": {}, "colors": {}}
    try:
        character = CharacterIn.model_validate(look).model_dump(exclude_none=True)
    except ValidationError as wrong:
        db.rollback()
        raise Invalid(_readable(wrong)) from wrong
    user.planet = {**(user.planet or {}), "character": character}
    db.commit()
    colors = {key: value for key, value in character.items() if key != "pieces"}
    return {**answer, "saved": True, "pieces": character["pieces"], "colors": colors}


class BotServerIn(StrictModel):
    name: str = Field(max_length=120)
    members: int = Field(0, ge=0, le=50_000_000)


class BotReportIn(StrictModel):
    servers: int = Field(ge=0, le=10_000_000)
    members: int = Field(0, ge=0, le=2_000_000_000)
    commands_day: int = Field(0, ge=0, le=100_000_000, alias="commandsDay")
    commands_week: int = Field(0, ge=0, le=1_000_000_000, alias="commandsWeek")
    top_commands: list[tuple[str, int]] = Field(
        default_factory=list, max_length=10, alias="topCommands"
    )
    largest_servers: list[BotServerIn] = Field(
        default_factory=list, max_length=10, alias="largestServers"
    )
    latency_ms: float = Field(0, ge=0, le=600_000, alias="latencyMs")
    started_at: str = Field("", max_length=40, alias="startedAt")
    version: str = Field("", max_length=64)


@router.post(
    "/bot-report",
    status_code=204,
    description="The Discord bot's own usage summary, shown to admins. "
    "Only API keys with the collections:read scope may send it.",
)
def bot_report(
    body: BotReportIn,
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> None:
    read_limiter.check(f"bot-report:{actor.user_id}", collections.REPORTS_PER_MINUTE)
    collections.save_report(db, actor, "mobai", body.model_dump(by_alias=True))
    db.commit()


@router.get("/site-stats")
def site_stats(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return stats.site_stats(db, actor)


@router.get("/naming-queue")
def naming_queue(
    kind: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return editing.naming_queue(db, actor, kind, limit, offset)


@router.get(
    "/islet-maps",
    description="Every public islet that has a map, with its name and how many stars and chests "
    "are marked on it, for the picker of the map tool. Editors and admins only.",
)
def islet_maps(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> list[dict[str, Any]]:
    return editing.islet_maps(db, actor)


@router.get("/entities/{key}")
def get_entity(
    key: str, actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return editing.get_entity(db, actor, key)


@router.post("/entities/{key}/edits", status_code=201)
def submit_edit(
    key: str,
    body: EditIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    raw = body.model_dump(exclude={"comment"}, exclude_none=True)
    return _announce(tasks, _sent(editing.submit_edit(db, actor, key, raw, body.comment)))


class NewEntryIn(EditIn):
    kind: str
    facts: dict[str, Any] | None = None


@router.post("/entries", status_code=201)
def create_entry(
    body: NewEntryIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    raw = body.model_dump(exclude={"comment", "kind", "facts"}, exclude_none=True)
    _may_create(actor)
    entity, revision = editing.create_entry(db, actor, body.kind, raw, body.facts, body.comment)
    create_limiter.record(str(actor.user_id))
    _count("created", _sent(revision))
    return {"key": entity.key, "revision": _announce(tasks, revision)}


@router.post("/guides", status_code=201)
def create_guide(
    body: EditIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    raw = body.model_dump(exclude={"comment"}, exclude_none=True)
    _may_create(actor)
    entity, revision = editing.create_guide(db, actor, raw, body.comment)
    create_limiter.record(str(actor.user_id))
    _count("created", _sent(revision))
    return {"key": entity.key, "revision": _announce(tasks, revision)}


@router.get("/entities/{key}/history")
def history(
    key: str, actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> list[dict[str, Any]]:
    return editing.history(db, actor, key)


@router.post("/entities/{key}/visibility")
def set_visibility(
    key: str,
    body: VisibilityIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    revision = editing.set_visibility(db, actor, key, body.visibility, body.comment)
    return editing.revision_payload(revision)


@router.get("/edits/mine")
def my_edits(
    status: Status | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    return editing.my_edits(db, actor, status, limit, offset)


@router.get("/review-queue")
def review_queue(
    kind: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    return editing.review_queue(db, actor, kind, limit, offset)


@router.post("/edits/{revision_id}/approve")
def approve(
    revision_id: uuid.UUID,
    tasks: BackgroundTasks,
    body: NoteIn | None = None,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    note = body.note if body else None
    return _announce_decision(
        tasks, _count("approved", editing.approve(db, actor, revision_id, note))
    )


@router.post("/edits/{revision_id}/reject")
def reject(
    revision_id: uuid.UUID,
    tasks: BackgroundTasks,
    body: NoteIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return _announce_decision(
        tasks, _count("rejected", editing.reject(db, actor, revision_id, body.note))
    )


@router.post("/revisions/{revision_id}/revert")
def revert(
    revision_id: uuid.UUID,
    body: CommentIn | None = None,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    comment = body.comment if body else ""
    return editing.revision_payload(
        _count("reverted", editing.revert(db, actor, revision_id, comment))
    )
