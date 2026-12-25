import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, Path, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import read_limiter, require_actor, require_writer_request, write_limiter
from app.services import records
from app.services.editing import Actor, Invalid

router = APIRouter(prefix="/api/editor/records", tags=["records"])

Category = Literal["fish", "bug", "critter"]
ENTITY_ID = r"^[a-z0-9][a-z0-9._-]{0,119}$"
DISCORD_ID = r"^[A-Za-z0-9_-]{2,40}$"


class RecordIn(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    creature: str = Field(pattern=ENTITY_ID)
    size_cm: float | str = Field(alias="sizeCm")
    anonymous: bool | None = None


class CreatureIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    creature: str = Field(pattern=ENTITY_ID)


class DiscordRecordIn(RecordIn):
    username: str = Field("", max_length=records.USERNAME_MAX)


def _limit_reads(request: Request) -> None:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|records", get_settings().read_rate_limit_per_minute)


@router.get(
    "/top",
    description="The biggest recorded catch of every creature that has one, "
    "optionally for fish, bugs or animals only.",
)
def top(
    request: Request, category: Category | None = None, db: Session = Depends(get_session)
) -> dict[str, Any]:
    _limit_reads(request)
    return records.top_records(db, category)


@router.get(
    "/creature/{creature}",
    description="The ten biggest recorded catches of one creature and its known size range.",
)
def creature(
    request: Request,
    creature: str = Path(pattern=ENTITY_ID),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return records.creature_records(db, creature)


@router.get("/mine")
def mine(actor: Actor = Depends(require_actor), db: Session = Depends(get_session)) -> dict:
    return records.my_records(db, actor)


@router.post("/mine")
def save(
    body: RecordIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    write_limiter.check(f"catch-record:{actor.user_id}", records.SAVES_PER_MINUTE)
    return records.save_own(
        db, actor, creature=body.creature, size_cm=body.size_cm, anonymous=body.anonymous
    )


@router.post("/mine/delete")
def delete_mine(
    body: CreatureIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    records.delete_own(db, actor, body.creature)
    return {"record": None}


@router.post(
    "/discord/{discord_id}",
    description="Record a catch for one Discord user, making their account when needed. "
    "Only API keys with the records:write scope may save.",
)
def save_for_discord(
    body: dict[str, Any],
    discord_id: str = Path(pattern=DISCORD_ID),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    records.require_records_bot(actor)
    write_limiter.check(f"catch-record:{discord_id}", records.SAVES_PER_MINUTE)
    try:
        checked = DiscordRecordIn.model_validate(body)
    except ValidationError as wrong:
        first = wrong.errors()[0]
        field = ".".join(str(part) for part in first.get("loc", ()))
        raise Invalid(f"{field}: {first.get('msg', 'not valid')}") from wrong
    saved = records.save_for_discord(
        db,
        actor,
        discord_id,
        username=checked.username.strip() or discord_id,
        creature=checked.creature,
        size_cm=checked.size_cm,
        anonymous=checked.anonymous,
    )
    db.commit()
    return saved


@router.post("/{record_id}/remove")
def remove(
    record_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    records.remove_record(db, actor, record_id)
    return {"removed": str(record_id)}
