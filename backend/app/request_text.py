import json
import re
from urllib.parse import parse_qsl

from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.services.search_text import has_controls

CLEANED_LATER = frozenset({"q"})
_RAW_BYTES = re.compile(rb"[\x80-\xff]")

NUL_ESCAPE = re.compile(r"(?<!\\)(?:\\\\)*\\u0000")
NUL_REFUSAL = "The request body holds a null character (U+0000)."
LONE_SURROGATE = re.compile(
    r"\\u[dD][89abAB][0-9a-fA-F]{2}\\u[dD][c-fC-F][0-9a-fA-F]{2}"
    r"|(?P<lone>\\u[dD][89a-fA-F][0-9a-fA-F]{2}|[\ud800-\udfff])"
    r"|\\.",
    re.DOTALL,
)
SURROGATE_REFUSAL = "The request body holds half of a character (an unpaired surrogate)."
REFUSED_MARKS = (b"\x00", b"\\u0000", b"\\ud", b"\\uD", b"\xed")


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


def _reads_as_json(scope: Scope) -> bool:
    kind = Headers(scope=scope).get("content-type", "").split(";")[0].strip().lower()
    return not kind or kind == "application/json" or kind.endswith("+json")


def _holds_lone_surrogate(text: str) -> bool:
    return any(found["lone"] for found in LONE_SURROGATE.finditer(text))


def _body_refusal(body: bytes) -> str | None:
    if not any(mark in body for mark in REFUSED_MARKS):
        return None
    try:
        text = body.decode(json.detect_encoding(body), "surrogatepass")
    except ValueError:
        return None
    if NUL_ESCAPE.search(text) is not None:
        return NUL_REFUSAL
    return SURROGATE_REFUSAL if _holds_lone_surrogate(text) else None


def _readable_json(receive: Receive) -> Receive:
    body = bytearray()

    async def checked() -> Message:
        message = await receive()
        if message["type"] == "http.request":
            body.extend(message.get("body", b""))
            if not message.get("more_body", False):
                refusal = _body_refusal(bytes(body))
                body.clear()
                if refusal:
                    raise HTTPException(400, refusal)
        return message

    return checked


class ReadableRequests:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        scope["query_string"] = _percent_encoded(scope["query_string"])
        read = _readable_json(receive) if _reads_as_json(scope) else receive
        await (_refusal(scope) or self.app)(scope, read, send)
