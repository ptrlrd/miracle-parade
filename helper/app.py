import asyncio
import hmac
import json
import logging
import os
import re
import time
from dataclasses import dataclass, field
from typing import Any

import aiohttp
from aiohttp import web

logger = logging.getLogger("miracleparade.helper")

THINK_BLOCK = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
ROLES = ("system", "user", "assistant")
RETRY_STATUSES = (500, 502, 503, 504)
THINKING_FIELDS = ("reasoning_effort", "thinking")
MAX_ATTEMPTS = 4
SETTINGS: web.AppKey["Settings"] = web.AppKey("settings")
CLIENT: web.AppKey[aiohttp.ClientSession] = web.AppKey("client")
GATE: web.AppKey["Gate"] = web.AppKey("gate")
REFUSED_FIELDS: web.AppKey[set[str]] = web.AppKey("refused_fields")


@dataclass(frozen=True)
class Settings:
    api_key: str = ""
    api_base: str = "https://api.z.ai/api/paas/v4"
    model: str = "glm-5.3-flash"
    vision_model: str = "glm-5.3-flash"
    thinking: str = "disabled"
    reasoning_effort: str = "minimal"
    token: str = ""
    port: int = 8010
    max_concurrent: int = 2
    max_queue: int = 6
    queue_wait: float = 10.0
    timeout: float = 45.0
    max_body_bytes: int = 6 * 1024 * 1024
    min_tokens: int = 2048
    max_tokens: int = 4096

    @classmethod
    def from_env(cls) -> "Settings":
        env = os.environ.get
        megabytes = float(env("HELPER_MAX_BODY_MB", "6"))
        return cls(
            api_key=env("GLM_API_KEY", ""),
            api_base=env("GLM_API_BASE", "") or cls.api_base,
            model=env("GLM_MODEL", "") or cls.model,
            vision_model=env("GLM_VISION_MODEL", "") or env("GLM_MODEL", "") or cls.vision_model,
            thinking=env("GLM_THINKING", cls.thinking),
            reasoning_effort=env("GLM_REASONING_EFFORT", cls.reasoning_effort),
            token=env("HELPER_TOKEN", ""),
            port=int(env("HELPER_PORT", "8010")),
            max_concurrent=int(env("HELPER_MAX_CONCURRENT", "2")),
            max_queue=int(env("HELPER_MAX_QUEUE", "6")),
            queue_wait=float(env("HELPER_QUEUE_WAIT", "10")),
            timeout=float(env("HELPER_TIMEOUT", "45")),
            max_body_bytes=int(megabytes * 1024 * 1024),
            min_tokens=int(env("HELPER_MIN_TOKENS", str(cls.min_tokens))),
        )


@dataclass
class Gate:
    slots: asyncio.Semaphore
    waiting: int = 0
    running: int = 0
    served: int = field(default=0)


class Refused(Exception):
    def __init__(self, status: int, message: str, retry_after: int | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.retry_after = retry_after


def log(event: str, **fields: Any) -> None:
    logger.info(json.dumps({"event": event, **fields}, separators=(",", ":")))


def failure(status: int, message: str, retry_after: int | None = None) -> web.Response:
    headers = {"Retry-After": str(retry_after)} if retry_after else None
    body = {"error": {"message": message, "type": "helper_error", "code": status}}
    return web.json_response(body, status=status, headers=headers)


def has_image(messages: list[Any]) -> bool:
    for message in messages:
        content = message.get("content") if isinstance(message, dict) else None
        if isinstance(content, list) and any(
            isinstance(part, dict) and part.get("type") == "image_url" for part in content
        ):
            return True
    return False


def checked_messages(body: Any) -> list[dict[str, Any]]:
    messages = body.get("messages") if isinstance(body, dict) else None
    if not isinstance(messages, list) or not messages or len(messages) > 20:
        raise Refused(400, "'messages' must be a list of 1 to 20 messages.")
    cleaned: list[dict[str, Any]] = []
    for message in messages:
        if not isinstance(message, dict) or message.get("role") not in ROLES:
            raise Refused(400, "Each message needs a role of system, user or assistant.")
        content = message.get("content")
        if isinstance(content, str):
            cleaned.append({"role": message["role"], "content": content})
            continue
        if not isinstance(content, list) or not content:
            raise Refused(400, "Message content must be text or a list of parts.")
        parts: list[dict[str, Any]] = []
        for part in content:
            kind = part.get("type") if isinstance(part, dict) else None
            if kind == "text" and isinstance(part.get("text"), str):
                parts.append({"type": "text", "text": part["text"]})
            elif kind == "image_url":
                image = part.get("image_url")
                url = image.get("url") if isinstance(image, dict) else None
                if not isinstance(url, str) or not url.startswith("data:image/"):
                    raise Refused(400, "Images must be sent as data:image/ URLs.")
                parts.append({"type": "image_url", "image_url": {"url": url}})
            else:
                raise Refused(400, "Unknown content part.")
        cleaned.append({"role": message["role"], "content": parts})
    return cleaned


def upstream_payload(body: dict[str, Any], settings: Settings) -> dict[str, Any]:
    messages = checked_messages(body)
    vision = has_image(messages)
    asked = body.get("max_tokens")
    wanted = asked if isinstance(asked, int) and not isinstance(asked, bool) and asked > 0 else 0
    temperature = body.get("temperature")
    payload: dict[str, Any] = {
        "model": settings.vision_model if vision else settings.model,
        "messages": messages,
        "max_tokens": min(max(wanted, settings.min_tokens), settings.max_tokens),
        "stream": False,
    }
    if isinstance(temperature, int | float) and not isinstance(temperature, bool):
        payload["temperature"] = max(0.0, min(float(temperature), 1.0))
    if settings.thinking in ("enabled", "disabled"):
        payload["thinking"] = {"type": settings.thinking}
    if settings.reasoning_effort:
        payload["reasoning_effort"] = settings.reasoning_effort
    return payload


def final_answer(data: Any) -> tuple[str, str]:
    try:
        choice = data["choices"][0]
        content = choice["message"]["content"]
    except (KeyError, IndexError, TypeError) as wrong:
        raise Refused(502, "The model sent an answer in an unexpected shape.") from wrong
    if isinstance(content, list):
        content = "".join(
            part.get("text", "")
            for part in content
            if isinstance(part, dict) and part.get("type") == "text"
        )
    if not isinstance(content, str):
        raise Refused(502, "The model sent an answer in an unexpected shape.")
    text = THINK_BLOCK.sub("", content).strip()
    if not text:
        raise Refused(502, "The model sent an empty answer.")
    finish = choice.get("finish_reason") if isinstance(choice, dict) else None
    return text, finish if isinstance(finish, str) else "stop"


async def ask_upstream(
    client: aiohttp.ClientSession,
    settings: Settings,
    payload: dict[str, Any],
    refused: set[str],
) -> tuple[Any, int, dict[str, Any]]:
    url = f"{settings.api_base.rstrip('/')}/chat/completions"
    headers = {"Authorization": f"Bearer {settings.api_key}"}
    sent = {key: value for key, value in payload.items() if key not in refused}
    last: Refused | None = None
    retried = False
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            async with client.post(url, json=sent, headers=headers) as response:
                status = response.status
                if status == 200:
                    return await response.json(content_type=None), attempt, sent
                await response.read()
        except TimeoutError as wrong:
            raise Refused(504, "The model took too long to answer.") from wrong
        except aiohttp.ClientError as wrong:
            last = Refused(502, f"The model could not be reached ({wrong.__class__.__name__}).")
            if retried:
                break
            retried = True
            continue
        if status == 429:
            raise Refused(429, "The model is rate limited right now.", retry_after=30)
        if status in (401, 403):
            raise Refused(503, "The model refused the key.")
        unwanted = next((name for name in THINKING_FIELDS if name in sent), None)
        if status == 400 and unwanted:
            refused.add(unwanted)
            sent = {key: value for key, value in sent.items() if key != unwanted}
            last = Refused(502, "The model refused the request (400).")
            continue
        last = Refused(502, f"The model answered with status {status}.")
        if status not in RETRY_STATUSES or retried:
            break
        retried = True
    raise last or Refused(502, "The model could not be reached.")


async def healthz(request: web.Request) -> web.Response:
    settings = request.app[SETTINGS]
    gate = request.app[GATE]
    return web.json_response(
        {
            "status": "ok",
            "configured": bool(settings.api_key and settings.token),
            "model": settings.model,
            "visionModel": settings.vision_model,
            "running": gate.running,
            "waiting": gate.waiting,
        }
    )


async def completions(request: web.Request) -> web.Response:
    settings = request.app[SETTINGS]
    gate = request.app[GATE]
    started = time.monotonic()
    if not settings.token or not settings.api_key:
        return failure(503, "The helper is not configured.")
    sent = request.headers.get("Authorization", "")
    if not hmac.compare_digest(sent.encode(), f"Bearer {settings.token}".encode()):
        log("refused", status=401)
        return failure(401, "Unauthorized")
    try:
        body = await request.json()
    except (json.JSONDecodeError, ValueError, UnicodeDecodeError):
        return failure(400, "Request body must be JSON.")
    try:
        payload = upstream_payload(body, settings)
    except Refused as wrong:
        return failure(wrong.status, wrong.message)
    vision = has_image(payload["messages"])
    if gate.waiting >= settings.max_queue:
        log("busy", status=429, waiting=gate.waiting)
        return failure(429, "The helper is busy. Try again shortly.", retry_after=10)
    gate.waiting += 1
    try:
        await asyncio.wait_for(gate.slots.acquire(), timeout=settings.queue_wait)
    except TimeoutError:
        log("queue_timeout", status=503, waiting=gate.waiting)
        return failure(503, "The helper is busy. Try again shortly.", retry_after=10)
    finally:
        gate.waiting -= 1
    queued = time.monotonic() - started
    gate.running += 1
    try:
        asked = time.monotonic()
        data, attempts, sent_upstream = await ask_upstream(
            request.app[CLIENT], settings, payload, request.app[REFUSED_FIELDS]
        )
        upstream_ms = round((time.monotonic() - asked) * 1000)
        text, finish = final_answer(data)
    except Refused as wrong:
        log(
            "failed",
            status=wrong.status,
            model=payload["model"],
            vision=vision,
            queue_ms=round(queued * 1000),
            total_ms=round((time.monotonic() - started) * 1000),
        )
        return failure(wrong.status, wrong.message, wrong.retry_after)
    finally:
        gate.running -= 1
        gate.slots.release()
    gate.served += 1
    usage = (
        data.get("usage") if isinstance(data, dict) and isinstance(data.get("usage"), dict) else {}
    )
    details = usage.get("completion_tokens_details")
    reasoning = details.get("reasoning_tokens") if isinstance(details, dict) else None
    log(
        "answered",
        status=200,
        model=payload["model"],
        vision=vision,
        attempts=attempts,
        queue_ms=round(queued * 1000),
        total_ms=round((time.monotonic() - started) * 1000),
        upstream_ms=upstream_ms,
        thinking=(sent_upstream.get("thinking") or {}).get("type"),
        effort=sent_upstream.get("reasoning_effort"),
        max_tokens=sent_upstream.get("max_tokens"),
        answer_chars=len(text),
        prompt_tokens=usage.get("prompt_tokens"),
        completion_tokens=usage.get("completion_tokens"),
        reasoning_tokens=reasoning,
    )
    timing = {"X-Upstream-Ms": str(upstream_ms)}
    if isinstance(reasoning, int) and not isinstance(reasoning, bool) and reasoning >= 0:
        timing["X-Reasoning-Tokens"] = str(reasoning)
    return web.json_response(
        {
            "id": str(data.get("id") or "") if isinstance(data, dict) else "",
            "object": "chat.completion",
            "model": payload["model"],
            "choices": [
                {
                    "index": 0,
                    "message": {"role": "assistant", "content": text},
                    "finish_reason": finish,
                }
            ],
            "usage": usage,
        },
        headers=timing,
    )


@web.middleware
async def plain_errors(request: web.Request, handler: Any) -> web.StreamResponse:
    try:
        return await handler(request)
    except web.HTTPRequestEntityTooLarge:
        return failure(413, "The request is too large.")
    except web.HTTPException as wrong:
        return failure(wrong.status, wrong.reason or "Request refused.")


def build_app(settings: Settings | None = None) -> web.Application:
    settings = settings or Settings.from_env()
    app = web.Application(client_max_size=settings.max_body_bytes, middlewares=[plain_errors])
    app[SETTINGS] = settings
    app[GATE] = Gate(asyncio.Semaphore(max(1, settings.max_concurrent)))
    app[REFUSED_FIELDS] = set()

    async def client(app: web.Application) -> Any:
        timeout = aiohttp.ClientTimeout(total=settings.timeout)
        app[CLIENT] = aiohttp.ClientSession(timeout=timeout)
        yield
        await app[CLIENT].close()

    app.cleanup_ctx.append(client)
    app.router.add_get("/healthz", healthz)
    app.router.add_post("/v1/chat/completions", completions)
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    configured = Settings.from_env()
    web.run_app(build_app(configured), host="0.0.0.0", port=configured.port, access_log=None)
