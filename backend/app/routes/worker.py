from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_session
from app.security import same
from app.services import planet_lookup

router = APIRouter(prefix="/api/market/worker")


def require_worker(request: Request) -> None:
    expected = get_settings().worker_key
    scheme, _, sent = request.headers.get("authorization", "").partition(" ")
    if not expected or scheme.lower() != "bearer" or not same(sent.strip(), expected):
        raise HTTPException(401, "Wrong or missing worker key.")


@router.get("/next", dependencies=[Depends(require_worker)])
def next_job(db: Session = Depends(get_session)) -> Any:
    job = planet_lookup.next_job(db)
    if job is None:
        return Response(status_code=204)
    return planet_lookup.worker_job(job)


@router.post("/jobs/{job_id}", dependencies=[Depends(require_worker)])
def answer_job(job_id: int, body: Any = Body(None), db: Session = Depends(get_session)) -> Any:
    if not 0 < job_id < 2**31:
        raise HTTPException(404, "No such job is being worked on.")
    try:
        job = planet_lookup.answer(db, job_id, body)
    except planet_lookup.BadAnswer as problem:
        return JSONResponse({"detail": str(problem)}, status_code=422)
    if job is None:
        raise HTTPException(404, "No such job is being worked on.")
    return {"taken": job.id, "status": job.status}
