import uuid
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    get_principal,
    read_limiter,
    require_writer_request,
    write_limiter,
)
from app.services import notify, questions
from app.services.editing import Actor
from app.services.search_text import TypedQuery

router = APIRouter(prefix="/api/editor/questions", tags=["questions"])


class QuestionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(max_length=400)
    body: str = Field(max_length=4000)


class ReplyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    body: str = Field(max_length=4000)


def _limit_reads(request: Request) -> None:
    peer = request.client.host if request.client else "?"
    caller = request.headers.get("x-real-ip") or peer
    read_limiter.check(f"{caller}|questions", get_settings().read_rate_limit_per_minute)


def _limit_posts(actor: Actor, kind: str, per_day: int) -> None:
    write_limiter.check(f"question-post:{actor.user_id}", questions.POSTS_PER_MINUTE)
    write_limiter.check(
        f"question-{kind}-day:{actor.user_id}", per_day, window=questions.DAY_SECONDS
    )


@router.get(
    "/list",
    description="Questions with the newest activity first, thirty at a time, "
    "optionally only those whose title has the given words.",
)
def listing(
    request: Request,
    q: Annotated[TypedQuery | None, Query(max_length=120)] = None,
    offset: int = Query(0, ge=0, le=5000),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return questions.list_questions(db, q, offset)


@router.post("/ask")
def ask(
    body: QuestionIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_posts(actor, "ask", questions.QUESTIONS_PER_DAY)
    asked = questions.ask(db, actor, title=body.title, body=body.body)
    tasks.add_task(notify.send, notify.question_message(asked, get_settings().frontend_url))
    return {"question": asked}


@router.post("/replies/{reply_id}/delete")
def delete_reply(
    reply_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return {"deleted": str(reply_id), "questionId": questions.delete_reply(db, actor, reply_id)}


@router.get("/{question_id}", description="One question with its replies, oldest reply first.")
def read(
    question_id: uuid.UUID,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_reads(request)
    return questions.read_question(db, question_id, principal.actor if principal else None)


@router.post("/{question_id}/replies")
def reply(
    question_id: uuid.UUID,
    body: ReplyIn,
    tasks: BackgroundTasks,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    _limit_posts(actor, "reply", questions.REPLIES_PER_DAY)
    answered = questions.reply(db, actor, question_id, body=body.body)
    tasks.add_task(
        notify.send, notify.question_reply_message(answered, get_settings().frontend_url)
    )
    return {"reply": answered}


@router.post("/{question_id}/delete")
def delete_question(
    question_id: uuid.UUID,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    questions.delete_question(db, actor, question_id)
    return {"deleted": str(question_id)}
