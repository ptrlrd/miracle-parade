import asyncio
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from aiohttp import web
from aiohttp.test_utils import TestServer
from genshin import Game, Region
from genshin.client import routes

ACCOUNTS = "/binding/api/getUserGameRolesByCookie"
STATUS = "/luna/info"
SIGN = "/luna/sign"
REDEEM = "/redeem"

NO_RISK = {"code": "", "risk_code": 0, "gt": "", "challenge": "", "success": 0, "is_risk": False}
PLANET_ACCOUNT = {
    "game_biz": "hyg_global",
    "game_uid": "1700000001",
    "level": 12,
    "nickname": "Player",
    "region": "prod_test",
    "region_name": "Test",
}


def answer(data: Any = None, retcode: int = 0, message: str = "OK") -> dict[str, Any]:
    return {"retcode": retcode, "message": message, "data": data}


def status(signed: bool) -> dict[str, Any]:
    return answer({"is_sign": signed, "total_sign_day": 3})


def already_signed() -> dict[str, Any]:
    return answer(retcode=-5003, message="You have already checked in today")


@dataclass
class Seen:
    path: str
    method: str
    cookies: dict[str, str]
    query: dict[str, str]
    headers: dict[str, str]
    body: Any


@dataclass
class FakeHoyolab:
    replies: dict[str, list[Any]] = field(default_factory=lambda: defaultdict(list))
    seen: list[Seen] = field(default_factory=list)
    on_request: Callable[[str], None] = lambda _path: None

    def reply(self, path: str, *replies: Any) -> None:
        self.replies[path].extend(replies)

    def paths(self) -> list[str]:
        return [request.path for request in self.seen]

    async def handle(self, request: web.Request) -> web.StreamResponse:
        raw = request.headers.get("Cookie", "")
        self.seen.append(
            Seen(
                path=request.path,
                method=request.method,
                cookies=dict(part.split("=", 1) for part in raw.split("; ") if part),
                query=dict(request.query),
                headers=dict(request.headers),
                body=await request.json() if request.can_read_body else None,
            )
        )
        self.on_request(request.path)
        reply = self.replies[request.path].pop(0)
        if reply == "hang":
            await asyncio.sleep(5)
        if reply == "drop":
            request.transport.close()
            return web.Response()
        if isinstance(reply, web.StreamResponse):
            return reply
        return web.json_response(reply)

    def run(self, monkeypatch, action):
        async def scenario():
            app = web.Application()
            app.router.add_route("*", "/{path:.*}", self.handle)
            async with TestServer(app, host="127.0.0.1") as server:
                base = server.make_url("/")
                overseas = Region.OVERSEAS
                monkeypatch.setitem(routes.TAKUMI_URL.urls, overseas, base)
                monkeypatch.setitem(
                    routes.REWARD_URL.urls[overseas],
                    Game.PETIT_PLANET,
                    (base / "luna").with_query(act_id="test"),
                )
                monkeypatch.setitem(
                    routes.CODE_URL.urls[overseas], Game.PETIT_PLANET, base / "redeem"
                )
                return await action()

        return asyncio.run(scenario())
