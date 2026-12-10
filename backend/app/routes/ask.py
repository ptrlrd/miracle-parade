import time
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import Principal, check_csrf, get_principal, read_limiter, require_actor
from app.services import ask, asklog
from app.services.editing import Actor

router = APIRouter(prefix="/api/editor/ask", tags=["ask"])


class QuestionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(max_length=2000)
    lang: str = Field("eng", max_length=8)
    chat: str | None = Field(None, max_length=64)


class SupportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lang: str = Field("eng", max_length=8)
    chat: str | None = Field(None, max_length=64)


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
    locale = _locale(body.lang)
    trace: dict[str, Any] = {}
    started = time.monotonic()
    try:
        reply = ask.answer(db, body.question, locale, visitor, trace)
    except Exception as wrong:
        if not isinstance(wrong, ask.Invalid):
            db.rollback()
            asklog.record(
                db,
                question=body.question,
                locale=locale,
                kind="error",
                via="none",
                ms=round((time.monotonic() - started) * 1000),
                chat=body.chat,
                trace=trace,
            )
            db.commit()
        raise
    if reply["kind"] != "wait":
        asklog.record(
            db,
            question=body.question,
            locale=locale,
            kind=reply["kind"],
            via=reply["via"] or ("model" if reply["kind"] == "resting" else "none"),
            answer=reply["answer"] if reply["kind"] in ("answer", "declined") else "",
            sources=reply["sources"],
            ms=round((time.monotonic() - started) * 1000),
            chat=body.chat,
            trace=trace,
        )
    if ask.needs_warming(db):
        tasks.add_task(ask.warm_popular)
    if reply["kind"] == "wait":
        return JSONResponse(
            {"detail": "Wait a little before asking again.", "wait": reply["cooldown"]},
            status_code=429,
            headers={"Retry-After": str(reply["cooldown"])},
        )
    return reply


@router.post(
    "/support",
    description="Counts a tap on the technical support box. Nothing about the visitor is kept.",
)
def support(
    body: SupportIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> Any:
    if not ask.enabled():
        return JSONResponse({"detail": "The question box is switched off."}, status_code=503)
    if principal is not None:
        check_csrf(request, principal)
    visitor = _visitor(request, principal)
    read_limiter.check(f"{visitor}|ask", get_settings().read_rate_limit_per_minute)
    asklog.record(
        db, question="", locale=_locale(body.lang), kind="support", via="none", chat=body.chat
    )
    return {"counted": True}


@router.get("/log")
def log(
    days: int = Query(7),
    q: str = Query("", max_length=100),
    kind: str = Query("", max_length=16),
    via: str = Query("", max_length=16),
    lang: str = Query("", max_length=8),
    offset: int = Query(0, ge=0, le=100_000),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return asklog.dashboard(
        db, actor, days=days, q=q, kind=kind, via=via, locale=lang, offset=offset
    )


@router.get("/log.csv")
def log_csv(
    days: int = Query(7),
    q: str = Query("", max_length=100),
    kind: str = Query("", max_length=16),
    via: str = Query("", max_length=16),
    lang: str = Query("", max_length=8),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> Response:
    text = asklog.export(db, actor, days=days, q=q, kind=kind, via=via, locale=lang)
    return Response(
        text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="ask-log.csv"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/log/chat/{chat_id}")
def log_chat(
    chat_id: str, actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return asklog.chat(db, actor, chat_id)


@router.get("/top")
def top(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, Any]:
    return ask.most_asked(db, actor)
