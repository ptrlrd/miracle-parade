from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import Principal, check_csrf, get_principal, read_limiter, require_actor
from app.services import ask
from app.services.editing import Actor

router = APIRouter(prefix="/api/editor/ask", tags=["ask"])


class QuestionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(max_length=2000)
    lang: str = Field("eng", max_length=8)


def _locale(lang: str) -> str:
    return lang if lang in get_settings().locale_list else "eng"


def _visitor(request: Request, principal: Principal | None) -> str:
    if principal is not None:
        return f"user:{principal.actor.user_id}"
    return f"ip:{request.client.host if request.client else '?'}"


@router.get("/status", description="Whether the question box is switched on, and its limits.")
def status(db: Session = Depends(get_session)) -> dict[str, Any]:
    on = ask.enabled()
    return {
        "enabled": on,
        "maxLength": ask.QUESTION_MAX,
        "cooldown": ask.cooldown(),
        **(ask.helper(db) if on else {"helper": None, "examples": {}, "starters": []}),
    }


@router.post(
    "/question",
    description="Ask a question about the game. The answer is written by an automated helper "
    "from pages of this site, which are returned as sources.",
)
def question(
    body: QuestionIn,
    request: Request,
    tasks: BackgroundTasks,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> Any:
    if not ask.enabled():
        return JSONResponse({"detail": "The question box is switched off."}, status_code=503)
    if principal is not None:
        check_csrf(request, principal)
    visitor = _visitor(request, principal)
    read_limiter.check(f"{visitor}|ask", get_settings().read_rate_limit_per_minute)
    reply = ask.answer(db, body.question, _locale(body.lang), visitor)
    if ask.needs_warming(db):
        tasks.add_task(ask.warm_popular)
    if reply["kind"] == "wait":
        return JSONResponse(
            {"detail": "Wait a little before asking again.", "wait": reply["cooldown"]},
            status_code=429,
            headers={"Retry-After": str(reply["cooldown"])},
        )
    return reply


@router.get("/top")
def top(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return ask.most_asked(db, actor)
