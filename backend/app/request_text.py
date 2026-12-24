import re
from urllib.parse import parse_qsl

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.services.search_text import has_controls

CLEANED_LATER = frozenset({"q"})
_RAW_BYTES = re.compile(rb"[\x80-\xff]")


def _percent_encoded(query: bytes) -> bytes:
    return _RAW_BYTES.sub(lambda found: b"%%%02X" % ord(found[0]), query)


def _refusal(scope: Scope) -> JSONResponse | None:
    if has_controls(scope["path"]):
        return JSONResponse({"detail": "Not found."}, status_code=404)
    query = scope["query_string"].decode("ascii")
    for name, value in parse_qsl(query, keep_blank_values=True):
        if has_controls(name) or (name not in CLEANED_LATER and has_controls(value)):
            return JSONResponse(
                {"detail": "A query parameter holds a control character."}, status_code=400
            )
    return None


class ReadableRequests:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        scope["query_string"] = _percent_encoded(scope["query_string"])
        await (_refusal(scope) or self.app)(scope, receive, send)
