import time
from typing import Annotated, Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.deps import (
    Principal,
    check_csrf,
    client_address,
    get_principal,
    read_limiter,
    require_actor,
    require_writer_request,
    write_limiter,
)
from app.services import ask, asklog
from app.services.editing import Actor, Forbidden
from app.services.search_text import TypedQuery

router = APIRouter(prefix="/api/editor/ask", tags=["ask"])

ASKER = r"^[A-Za-z0-9_-]{1,64}$"
LOG_SOURCE = r"^(site|discord|overlay)$"
Entry = Literal["command", "dm", "mention"]


class QuestionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(max_length=2000)
    lang: str = Field("eng", max_length=8)
    chat: str | None = Field(None, max_length=64)
    asker: str | None = Field(None, pattern=ASKER)
    entry: Entry | None = None


class SupportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lang: str = Field("eng", max_length=8)
    chat: str | None = Field(None, max_length=64)
    asker: str | None = Field(None, pattern=ASKER)
    entry: Entry | None = None


class StickerIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sticker: str = Field(max_length=32)
    lang: str = Field("eng", max_length=8)


class ReportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(max_length=64)
    reason: str | None = Field(None, max_length=16)
    note: str = Field("", max_length=300)


class HandledIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    handled: bool = True


def _locale(lang: str) -> str:
    return lang if lang in get_settings().locale_list else "eng"


def visitor_key(request: Request, principal: Principal | None) -> str:
    if principal is not None:
        return f"user:{principal.actor.user_id}"
    return f"ip:{client_address(request)}"


def caller_keys(request: Request, principal: Principal | None) -> tuple[str, ...]:
    if principal is None or _by_bot(principal):
        return (visitor_key(request, principal),)
    return (visitor_key(request, principal), visitor_key(request, None))


def _by_bot(principal: Principal | None) -> bool:
    return principal is not None and principal.actor.is_bot


def _asker(principal: Principal | None, asker: str | None, entry: str | None) -> str | None:
    if asker is None and entry is None:
        return None
    if principal is None or not _by_bot(principal):
        raise Forbidden("Only API keys send an asker or an entry.")
    return None if asker is None else f"ref:{ask.asker_ref(principal.actor.user_id, asker)}"


def box_status(db: Session) -> dict[str, Any]:
    on = ask.enabled()
    return {
        "enabled": on,
        "maxLength": ask.QUESTION_MAX,
        "cooldown": ask.cooldown(),
        **(ask.helper(db) if on else {"helper": None, "examples": {}, "starters": []}),
    }


def switched_off() -> JSONResponse:
    return JSONResponse({"detail": "The question box is switched off."}, status_code=503)


def wait_reply(seconds: int) -> JSONResponse:
    return JSONResponse(
        {"detail": "Wait a little before asking again.", "wait": seconds},
        status_code=429,
        headers={"Retry-After": str(seconds)},
    )


def answer_question(
    db: Session,
    tasks: BackgroundTasks,
    *,
    question: str,
    lang: str,
    callers: tuple[str, ...],
    source: str,
    chat: str | None = None,
    entry: str | None = None,
) -> Any:
    locale = _locale(lang)
    trace: dict[str, Any] = {}
    started = time.monotonic()
    try:
        reply = ask.answer(db, question, locale, callers, trace)
    except Exception as wrong:
        if not isinstance(wrong, ask.Invalid):
            db.rollback()
            asklog.record(
                db,
                question=question,
                locale=locale,
                kind="error",
                via="none",
                ms=round((time.monotonic() - started) * 1000),
                chat=chat,
                trace=trace,
                source=source,
                entry=entry,
            )
            db.commit()
        raise
    if reply["kind"] != "wait":
        token = asklog.record(
            db,
            question=question,
            locale=locale,
            kind=reply["kind"],
            via=reply["via"] or ("model" if reply["kind"] == "resting" else "none"),
            answer=reply["answer"] if reply["kind"] in ("answer", "declined") else "",
            sources=reply["sources"],
            ms=round((time.monotonic() - started) * 1000),
            chat=chat,
            trace=trace,
            source=source,
            entry=entry,
        )
        reply = {**reply, "report": str(token) if token else None}
    if ask.needs_warming(db):
        tasks.add_task(ask.warm_popular)
    return wait_reply(reply["cooldown"]) if reply["kind"] == "wait" else reply


@router.get("/status", description="Whether the question box is switched on, and its limits.")
def status(db: Session = Depends(get_session)) -> dict[str, Any]:
    return box_status(db)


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
        return switched_off()
    asker = _asker(principal, body.asker, body.entry)
    if principal is not None:
        check_csrf(request, principal)
    callers = (asker,) if asker else caller_keys(request, principal)
    read_limiter.check(f"{callers[0]}|ask", get_settings().read_rate_limit_per_minute)
    return answer_question(
        db,
        tasks,
        question=body.question,
        lang=body.lang,
        callers=callers,
        source="discord" if _by_bot(principal) else "site",
        chat=body.chat,
        entry=body.entry,
    )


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
        return switched_off()
    asker = _asker(principal, body.asker, body.entry)
    if principal is not None:
        check_csrf(request, principal)
    visitor = asker or visitor_key(request, principal)
    read_limiter.check(f"{visitor}|ask", get_settings().read_rate_limit_per_minute)
    asklog.record(
        db,
        question="",
        locale=_locale(body.lang),
        kind="support",
        via="none",
        chat=body.chat,
        source="discord" if _by_bot(principal) else "site",
        entry=body.entry,
    )
    return {"counted": True}


@router.post(
    "/sticker",
    description="Counts one sticker sent to the helper in the chat. Only a daily count per "
    "sticker is kept, nothing about the visitor.",
)
def sticker(
    body: StickerIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> dict[str, bool]:
    if principal is not None:
        check_csrf(request, principal)
    visitor = visitor_key(request, principal)
    write_limiter.check(f"{visitor}|sticker", asklog.STICKERS_PER_MINUTE)
    asklog.count_sticker(db, body.sticker)
    return {"counted": True}


@router.post(
    "/report",
    description="Flags one answer as wrong or unhelpful, with an optional reason and note. "
    "Nothing about the visitor is kept.",
)
def report(
    body: ReportIn,
    request: Request,
    principal: Principal | None = Depends(get_principal),
    db: Session = Depends(get_session),
) -> Any:
    if principal is not None:
        check_csrf(request, principal)
    try:
        asklog.report(
            db,
            token=body.token,
            reason=body.reason,
            note=body.note,
            visitor=visitor_key(request, principal),
        )
    except asklog.TooManyReports:
        return JSONResponse({"detail": "Too many reports. Try again later."}, status_code=429)
    except asklog.UnknownAnswer:
        return JSONResponse({"detail": "Unknown answer."}, status_code=404)
    except asklog.AlreadyReported:
        return JSONResponse({"detail": "Already reported."}, status_code=409)
    return {"reported": True}


@router.get("/log/reports/count")
def log_reports_count(
    actor: Actor = Depends(require_actor), db: Session = Depends(get_session)
) -> dict[str, int]:
    return {"open": asklog.open_reports(db, actor)}


@router.post("/log/report/{row_id}/handled")
def log_report_handled(
    row_id: str,
    body: HandledIn,
    actor: Actor = Depends(require_writer_request),
    db: Session = Depends(get_session),
) -> Any:
    try:
        return asklog.set_handled(db, actor, row_id, body.handled)
    except asklog.UnknownAnswer:
        return JSONResponse({"detail": "Unknown report."}, status_code=404)


@router.get("/log")
def log(
    days: int = Query(7),
    q: Annotated[TypedQuery, Query(max_length=100)] = "",
    kind: str = Query("", max_length=16),
    via: str = Query("", max_length=16),
    lang: str = Query("", max_length=8),
    reported: bool = Query(False),
    offset: int = Query(0, ge=0, le=100_000),
    source: str = Query(asklog.SITE, pattern=LOG_SOURCE),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return asklog.dashboard(
        db,
        actor,
        days=days,
        q=q,
        kind=kind,
        via=via,
        locale=lang,
        reported=reported,
        offset=offset,
        source=source,
    )


@router.get("/log/stickers")
def log_stickers(
    days: int = Query(asklog.ALL_TIME),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> dict[str, Any]:
    return asklog.stickers_sent(db, actor, days=days)


@router.get("/log.csv")
def log_csv(
    days: int = Query(7),
    q: Annotated[TypedQuery, Query(max_length=100)] = "",
    kind: str = Query("", max_length=16),
    via: str = Query("", max_length=16),
    lang: str = Query("", max_length=8),
    reported: bool = Query(False),
    source: str = Query(asklog.SITE, pattern=LOG_SOURCE),
    actor: Actor = Depends(require_actor),
    db: Session = Depends(get_session),
) -> Response:
    text = asklog.export(
        db,
        actor,
        days=days,
        q=q,
        kind=kind,
        via=via,
        locale=lang,
        reported=reported,
        source=source,
    )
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
