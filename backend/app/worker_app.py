from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routes import worker
from app.services.editing import ServiceError


def create_worker_app() -> FastAPI:
    get_settings().check_production()
    app = FastAPI(
        title="Miracle Parade lookup worker",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @app.exception_handler(ServiceError)
    def service_error(_request: Request, exc: ServiceError) -> JSONResponse:
        return JSONResponse({"detail": exc.message}, status_code=exc.status)

    app.include_router(worker.router)
    return app


app = create_worker_app()
