import logging
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import plaintext
from app.models import Question, QuestionReply, User
from app.services.editing import Actor, Forbidden, Invalid, NotFound
from app.services.friends import clean_text

logger = logging.getLogger("miracleparade.questions")

TITLE_MAX = 100
BODY_MAX = 1000
PAGE = 30
REPLIES_MAX = 200
SEARCH_MAX = 60
POSTS_PER_MINUTE = 5
QUESTIONS_PER_DAY = 10
REPLIES_PER_DAY = 60
DAY_SECONDS = 86_400


def _require_person(actor: Actor) -> None:
    if actor.is_bot:
        raise Forbidden("Questions are for people, not bots.")


def clean_body(value: str, label: str) -> str:
    lines = [
        plaintext.tidy(line) for line in value.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    ]
    kept: list[str] = []
    for line in lines:
        if line or (kept and kept[-1]):
            kept.append(line)
    while kept and not kept[-1]:
        kept.pop()
    text = "\n".join(kept)
    if not text:
        raise Invalid(f"Write the {label}.")
    if any(plaintext.has_unusable_characters(line) for line in kept):
        raise Invalid(f"The {label} has characters that cannot be used.")
    if len(text) > BODY_MAX:
        raise Invalid(f"The {label} can be up to {BODY_MAX} characters.")
    if objection := plaintext.contact_objection(text):
        raise Invalid(f"The {label} {objection}.")
    return text


def _stamp(moment: datetime) -> str:
    return moment.astimezone(UTC).isoformat(timespec="seconds")


def question_payload(question: Question, author: str, replies: int) -> dict[str, Any]:
    return {
        "id": str(question.id),
        "title": question.title,
        "author": author,
        "askedAt": _stamp(question.created_at),
        "activeAt": _stamp(question.active_at),
        "replies": replies,
    }


def reply_payload(reply: QuestionReply, author: str, viewer: Actor | None) -> dict[str, Any]:
    return {
        "id": str(reply.id),
        "body": reply.body,
        "author": author,
        "postedAt": _stamp(reply.created_at),
        "mine": viewer is not None and reply.user_id == viewer.user_id,
    }


def list_questions(session: Session, search: str | None, offset: int) -> dict[str, Any]:
    counted = (
        select(QuestionReply.question_id, func.count().label("replies"))
        .group_by(QuestionReply.question_id)
        .subquery()
    )
    query = (
        select(Question, User.username, func.coalesce(counted.c.replies, 0))
        .join(User, User.id == Question.user_id)
        .outerjoin(counted, counted.c.question_id == Question.id)
    )
    words = " ".join((search or "").split())[:SEARCH_MAX]
    if words:
        escaped = words.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(Question.title.ilike(f"%{escaped}%", escape="\\"))
    rows = session.execute(
        query.order_by(Question.active_at.desc(), Question.id).offset(offset).limit(PAGE + 1)
    ).all()
    return {
        "questions": [
            question_payload(question, author, replies) for question, author, replies in rows[:PAGE]
        ],
        "more": len(rows) > PAGE,
        "page": PAGE,
    }


def _question(session: Session, question_id: uuid.UUID) -> Question:
    question = session.get(Question, question_id)
    if question is None:
        raise NotFound("No such question.")
    return question


def read_question(session: Session, question_id: uuid.UUID, viewer: Actor | None) -> dict[str, Any]:
    question = _question(session, question_id)
    author = session.scalar(select(User.username).where(User.id == question.user_id)) or ""
    rows = session.execute(
        select(QuestionReply, User.username)
        .join(User, User.id == QuestionReply.user_id)
        .where(QuestionReply.question_id == question.id)
        .order_by(QuestionReply.created_at, QuestionReply.id)
        .limit(REPLIES_MAX)
    ).all()
    return {
        "question": {
            **question_payload(question, author, len(rows)),
            "body": question.body,
            "mine": viewer is not None and question.user_id == viewer.user_id,
        },
        "replies": [reply_payload(reply, name, viewer) for reply, name in rows],
        "full": len(rows) >= REPLIES_MAX,
    }


def ask(session: Session, actor: Actor, *, title: str, body: str) -> dict[str, Any]:
    _require_person(actor)
    cleaned = clean_text(title, TITLE_MAX, "question")
    if not cleaned:
        raise Invalid("Write the question.")
    now = datetime.now(UTC)
    question = Question(
        id=uuid.uuid4(),
        user_id=actor.user_id,
        title=cleaned,
        body=clean_body(body, "details"),
        created_at=now,
        active_at=now,
    )
    session.add(question)
    session.flush()
    author = session.scalar(select(User.username).where(User.id == actor.user_id)) or ""
    return {**question_payload(question, author, 0), "body": question.body}


def reply(session: Session, actor: Actor, question_id: uuid.UUID, *, body: str) -> dict[str, Any]:
    _require_person(actor)
    question = _question(session, question_id)
    cleaned = clean_body(body, "reply")
    count = session.scalar(
        select(func.count())
        .select_from(QuestionReply)
        .where(QuestionReply.question_id == question.id)
    )
    if (count or 0) >= REPLIES_MAX:
        raise Invalid("This question has as many replies as it can hold.")
    now = datetime.now(UTC)
    answer = QuestionReply(
        id=uuid.uuid4(),
        question_id=question.id,
        user_id=actor.user_id,
        body=cleaned,
        created_at=now,
    )
    session.add(answer)
    question.active_at = now
    session.flush()
    author = session.scalar(select(User.username).where(User.id == actor.user_id)) or ""
    return {
        **reply_payload(answer, author, actor),
        "questionId": str(question.id),
        "questionTitle": question.title,
    }


def _may_remove(actor: Actor, owner: uuid.UUID, what: str, row_id: uuid.UUID) -> None:
    if actor.is_bot:
        raise Forbidden("Questions are for people, not bots.")
    if owner == actor.user_id:
        return
    if actor.role != "admin":
        raise Forbidden("Only the person who wrote it or an admin can delete this.")
    logger.warning(
        "%s %s of account %s removed by admin %s at %s",
        what,
        row_id,
        owner,
        actor.user_id,
        datetime.now(UTC).isoformat(timespec="seconds"),
    )


def delete_question(session: Session, actor: Actor, question_id: uuid.UUID) -> None:
    question = _question(session, question_id)
    _may_remove(actor, question.user_id, "question", question.id)
    session.delete(question)
    session.flush()


def delete_reply(session: Session, actor: Actor, reply_id: uuid.UUID) -> str:
    answer = session.get(QuestionReply, reply_id)
    if answer is None:
        raise NotFound("No such reply.")
    _may_remove(actor, answer.user_id, "reply", answer.id)
    question_id = answer.question_id
    session.delete(answer)
    session.flush()
    return str(question_id)
