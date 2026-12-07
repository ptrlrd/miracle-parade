import uuid
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app import metrics
from app.config import get_settings
from app.db import get_session
from app.deps import create_limiter, require_actor, require_writer_request
from app.services import editing, notify, stats
from app.services.editing import Actor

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
    comment: str = Field("", max_length=editing.MAX_COMMENT)


class NoteIn(StrictModel):
    note: str | None = Field(None, max_length=editing.MAX_COMMENT)


class CommentIn(StrictModel):
    comment: str = Field("", max_length=editing.MAX_COMMENT)


class VisibilityIn(StrictModel):
    visibility: Literal["public", "unnamed", "held", "dormant"]
    comment: str = Field("", max_length=editing.MAX_COMMENT)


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
