import logging
from inspect import iscoroutinefunction
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from fastapi.routing import APIRoute
from prometheus_fastapi_instrumentator import Instrumentator

from app import metrics
from app.config import get_settings
from app.db import ending
from app.deps import export_limiter, rate_key, read_limiter
from app.kinds import ENTITY_KINDS
from app.request_text import ReadableRequests
from app.routes import (
    ask,
    auth,
    blueprint_social,
    blueprints,
    codes,
    editor,
    feedback,
    friends,
    hoyolab,
    market,
    overlay,
    planet_scan,
    posts,
    public,
    questions,
    records,
    studio_cards,
    studio_scan,
    trades,
    uid_import,
)
from app.services.editing import ServiceError
from app.services.hoyolab_links import who_can_link

DESCRIPTION = """
Read-only game data for Petit Planet, as shown on miracleparade.com.

* No key and no sign-in. Any origin may call it from a browser.
* Rate limited per address and per endpoint (a `429` carries `Retry-After`);
  `/v1/rate-limits` returns the limits in force. For the whole data set, call
  `/v1/export` once instead of paging through lists.
* Text fields are objects keyed by locale, for example
  `{"eng": "...", "jpn": "...", "fra": "..."}`. The index at `/v1` lists the
  locale codes. A locale that is missing from a field has no text of its own
  yet: use `eng` in its place.
* `id` is the permanent key of an entry; `slug` can change when a name does
  (old slugs answer with a redirect).
* Only content that is released in the game is served.

Miracle Parade is an unofficial fan project, not affiliated with HoYoverse.
Please credit miracleparade.com when you use this data.
"""


PRIVATE_HEADERS = frozenset({"x-market-token", "x-csrf-token"})


def without_private_headers(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            key: "[Filtered]"
            if str(key).lower().replace("_", "-").removeprefix("http-") in PRIVATE_HEADERS
            else without_private_headers(held)
            for key, held in value.items()
        }
    if isinstance(value, list | tuple):
        parts = [without_private_headers(held) for held in value]
        if len(parts) == 2 and str(parts[0]).lower() in PRIVATE_HEADERS:
            return [parts[0], "[Filtered]"]
        return parts
    return value


def scrub_report(event: Any, _hint: Any) -> Any:
    return without_private_headers(event)


def _start_error_reporting(dsn: str, environment: str) -> None:
    if not dsn:
        return
    import sentry_sdk
    from sentry_sdk.integrations.httpx import HttpxIntegration

    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        send_default_pii=False,
        include_local_variables=False,
        max_request_body_size="never",
        traces_sample_rate=0.05,
        disabled_integrations=[HttpxIntegration()],
        before_send=scrub_report,
        before_send_transaction=scrub_report,
    )


MAX_ERRORS_SHOWN = 20
MAX_LOC_TEXT = 64


def _short_part(part: Any) -> Any:
    if isinstance(part, str) and len(part) > MAX_LOC_TEXT:
        return part[:MAX_LOC_TEXT] + "..."
    return part


FIXED_ENDPOINTS = (
    "health",
    "slugs",
    "entities",
    "search",
    "search-index",
    "name-index",
    "updates",
    "news",
    "official-posts",
    "community-sections",
    "export",
    "datasets",
    "rate-limits",
    "market",
)


def endpoint_bucket(path: str) -> str:
    parts = [part for part in path.split("/") if part][1:]
    if not parts:
        return "index"
    head = parts[0]
    if head in FIXED_ENDPOINTS:
        return head
    if head not in ENTITY_KINDS:
        return "other"
    return f"{head}:{min(len(parts), 3)}"


NO_STORE = {"Cache-Control": "no-store"}


def is_overlay(path: str) -> bool:
    return path.startswith("/v1/overlay/")


def create_app() -> FastAPI:
    settings = get_settings()
    settings.check_startup()
    _start_error_reporting(settings.sentry_dsn, settings.environment)
    logging.getLogger("uvicorn.error").info(who_can_link())
    app = FastAPI(
        title="Miracle Parade API",
        version="1.0.0",
        description=DESCRIPTION,
        redoc_url=None,
    )
    app.add_middleware(ReadableRequests)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST"],
        allow_headers=["content-type", "x-csrf-token", "authorization"],
    )

    @app.middleware("http")
    async def public_api(request: Request, call_next):
        path = request.url.path
        if not (path == "/v1" or path.startswith("/v1/")):
            return await call_next(request)
        if request.method == "OPTIONS":
            return Response(
                status_code=204,
                headers={
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Methods": "GET, POST",
                    "Access-Control-Allow-Headers": "authorization, content-type",
                    "Access-Control-Max-Age": "600",
                },
            )
        peer = request.client.host if request.client else "?"
        caller = rate_key(request.headers.get("x-real-ip") or peer)
        try:
            read_limiter.check(
                f"{caller}|{endpoint_bucket(path)}", settings.read_rate_limit_per_minute
            )
            if path.rstrip("/") == "/v1/export":
                export_limiter.check(caller, settings.export_rate_limit_per_hour, window=3600)
        except HTTPException as exc:
            metrics.rate_limited.labels(surface="read").inc()
            response = JSONResponse({"detail": exc.detail}, status_code=429, headers=exc.headers)
        else:
            response = await call_next(request)
            if (
                response.status_code == 200
                and "cache-control" not in response.headers
                and not is_overlay(path)
            ):
                cache = f"public, max-age={settings.public_cache_seconds}"
                response.headers["Cache-Control"] = cache
        if is_overlay(path):
            response.headers.setdefault("Cache-Control", "no-store")
        response.headers["Access-Control-Allow-Origin"] = "*"
        if "access-control-allow-credentials" in response.headers:
            del response.headers["access-control-allow-credentials"]
        return response

    @app.exception_handler(RequestValidationError)
    def invalid_request(_request: Request, exc: RequestValidationError) -> JSONResponse:
        detail = [
            {
                "type": error["type"],
                "loc": [_short_part(part) for part in error["loc"]],
                "msg": error["msg"],
            }
            for error in exc.errors()[:MAX_ERRORS_SHOWN]
        ]
        return JSONResponse({"detail": jsonable_encoder(detail)}, status_code=422)

    @app.exception_handler(Exception)
    def unexpected(_request: Request, _exc: Exception) -> PlainTextResponse:
        return PlainTextResponse("Internal Server Error", status_code=500, headers=NO_STORE)

    @app.exception_handler(ServiceError)
    def service_error(_request: Request, exc: ServiceError) -> JSONResponse:
        return JSONResponse(
            {"detail": exc.message, **exc.details()},
            status_code=exc.status,
            headers=exc.headers(),
        )

    app.include_router(auth.router, include_in_schema=False)
    app.include_router(editor.router, include_in_schema=False)
    app.include_router(friends.router, include_in_schema=False)
    app.include_router(hoyolab.router, include_in_schema=False)
    app.include_router(market.router, include_in_schema=False)
    app.include_router(planet_scan.router, include_in_schema=False)
    app.include_router(codes.router, include_in_schema=False)
    app.include_router(posts.router, include_in_schema=False)
    app.include_router(blueprint_social.router, include_in_schema=False)
    app.include_router(studio_scan.router, include_in_schema=False)
    app.include_router(uid_import.router, include_in_schema=False)
    app.include_router(blueprints.router, include_in_schema=False)
    app.include_router(records.router, include_in_schema=False)
    app.include_router(trades.router, include_in_schema=False)
    app.include_router(questions.router, include_in_schema=False)
    app.include_router(ask.router, include_in_schema=False)
    app.include_router(feedback.router, include_in_schema=False)
    app.include_router(studio_cards.router, include_in_schema=False)
    app.include_router(overlay.site_router, include_in_schema=False)
    app.include_router(overlay.app_router, include_in_schema=False)
    app.include_router(market.v1_router)
    app.include_router(public.router, prefix="/api", include_in_schema=False)
    app.include_router(public.router, prefix="/v1")

    for route in app.routes:
        if isinstance(route, APIRoute) and not iscoroutinefunction(route.dependant.call):
            route.dependant.call = ending(route.dependant.call)

    Instrumentator(
        excluded_handlers=["/metrics", "/api/health", "/v1/health", "/docs", "/openapi.json"],
    ).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)
    return app


app = create_app()
