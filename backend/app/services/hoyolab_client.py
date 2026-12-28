import json
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import Any

import aiohttp
import genshin
from genshin.client.manager import managers

from app.services.hoyolab_cookies import HoyolabCookies
from app.services.hoyolab_states import Result

GAME = genshin.Game.PETIT_PLANET
REQUEST_TIMEOUT_SECONDS = 20.0
MAX_BODY_BYTES = 1 << 20
READ_CHUNK_BYTES = 1 << 16
REFUSED_STATUSES = (403, 429)


RETCODES = {
    -100: Result.COOKIES_REJECTED,
    10001: Result.COOKIES_REJECTED,
    10103: Result.COOKIES_REJECTED,
    -1071: Result.COOKIES_REJECTED,
    -110: Result.TOO_FREQUENT,
    1028: Result.TOO_FREQUENT,
    10101: Result.TOO_FREQUENT,
    -500004: Result.TOO_FREQUENT,
    -5003: Result.ALREADY_DONE,
    -2017: Result.ALREADY_DONE,
    -2018: Result.ALREADY_DONE,
    -1065: Result.INVALID_CODE,
    -2003: Result.INVALID_CODE,
    -2004: Result.INVALID_CODE,
    -2001: Result.EXPIRED,
    -2006: Result.USED_UP,
    -2008: Result.WRONG_REGION,
    -2011: Result.LEVEL_TOO_LOW,
    -2021: Result.LEVEL_TOO_LOW,
    -2014: Result.NOT_ACTIVE,
    -2016: Result.COOLDOWN,
    -1073: Result.NO_ACCOUNT,
    -10002: Result.NO_ACCOUNT,
    -1: Result.UNAVAILABLE,
    10307: Result.UNAVAILABLE,
    **{retcode: Result.CAPTCHA for retcode in genshin.constants.GEETEST_RETCODES},
}


@dataclass(frozen=True)
class Outcome:
    result: Result
    retcode: int | None = None


@dataclass(frozen=True)
class LinkCheck(Outcome):
    game_uid: str | None = None
    region: str | None = None
    owned_uids: frozenset[str] = frozenset()


class _Refused(Exception):
    def __init__(self, outcome: Outcome) -> None:
        super().__init__(outcome.result.value)
        self.outcome = outcome


def _wants_captcha(data: Any) -> bool:
    if not isinstance(data, Mapping):
        return False
    return any(
        str(block.get("risk_code") or 0) != "0"
        or bool(block.get("is_risk") or block.get("gt") or block.get("challenge"))
        for block in (data, data.get("gt_result"))
        if isinstance(block, Mapping)
    )


def _says_no_risk(data: Any) -> bool:
    if not isinstance(data, Mapping):
        return False
    block = data.get("gt_result", data)
    return isinstance(block, Mapping) and all(
        str(block.get(name)) == "0" for name in ("risk_code", "success")
    )


def _judge(status: int, body: Any) -> Outcome:
    answer = body if isinstance(body, Mapping) else {}
    retcode = answer.get("retcode")
    if type(retcode) is not int:
        retcode = None
    known = RETCODES.get(retcode)
    if known is Result.CAPTCHA or _wants_captcha(answer.get("data")):
        return Outcome(Result.CAPTCHA, retcode)
    if status in REFUSED_STATUSES:
        return Outcome(Result.TOO_FREQUENT, retcode)
    if status >= 500:
        return Outcome(Result.UNAVAILABLE, retcode)
    if retcode is None:
        return Outcome(Result.UNREADABLE)
    if retcode == 0:
        return Outcome(Result.OK, retcode)
    return Outcome(known or Result.UNKNOWN, retcode)


async def _read_body(response: aiohttp.ClientResponse) -> Any:
    raw = bytearray()
    async for chunk in response.content.iter_chunked(READ_CHUNK_BYTES):
        raw += chunk
        if len(raw) > MAX_BODY_BYTES:
            return None
    try:
        return json.loads(raw)
    except ValueError:
        return None


def _refuse_second_attempt() -> aiohttp.ClientMiddlewareType:
    attempted = False

    async def middleware(
        request: aiohttp.ClientRequest, send: aiohttp.ClientHandlerType
    ) -> aiohttp.ClientResponse:
        nonlocal attempted
        if attempted:
            raise aiohttp.ClientError
        attempted = True
        return await send(request)

    return middleware


class _SingleAttemptCookies(managers.CookieManager):
    def __repr__(self) -> str:
        return type(self).__name__

    async def _send(self, method: str, url: Any, **kwargs: Any) -> tuple[Outcome, Any]:
        limits = {
            "timeout": aiohttp.ClientTimeout(total=REQUEST_TIMEOUT_SECONDS),
            "middlewares": (_refuse_second_attempt(),),
        }
        try:
            async with (
                self.create_session(**limits) as session,
                session.request(method, url, allow_redirects=False, **kwargs) as response,
            ):
                status = response.status
                body = await _read_body(response)
        except TimeoutError:
            return Outcome(Result.TIMEOUT), None
        except (aiohttp.ClientError, OSError):
            return Outcome(Result.UNAVAILABLE), None
        return _judge(status, body), body

    async def _request(
        self, method: str, str_or_url: Any, cookies: Mapping[str, str], **kwargs: Any
    ) -> Any:
        headers = {
            **(kwargs.pop("headers", None) or {}),
            "Cookie": "; ".join(f"{name}={value}" for name, value in cookies.items()),
        }
        outcome, body = await self._send(method, str_or_url, headers=headers, **kwargs)
        if outcome.result is not Result.OK:
            raise _Refused(outcome)
        return body.get("data")


class _QuietClient(genshin.Client):
    debug = False

    def __init__(self, cookies: Mapping[str, str]) -> None:
        super().__init__(game=GAME)
        self.cookie_manager = _SingleAttemptCookies(cookies)

    async def _request_hook(self, *args: Any, **kwargs: Any) -> None:
        return None


async def _no_wait() -> None:
    return None


class HoyolabClient:
    def __init__(
        self,
        cookies: HoyolabCookies,
        before_request: Callable[[], Awaitable[None]] = _no_wait,
    ) -> None:
        self._cookies = cookies
        self._before_request = before_request

    async def _call(
        self, cookies: Mapping[str, str], action: Callable[[genshin.Client], Awaitable[Any]]
    ) -> tuple[Outcome, Any]:
        await self._before_request()
        try:
            return Outcome(Result.OK, 0), await action(_QuietClient(cookies))
        except _Refused as refused:
            return refused.outcome, None
        except Exception:
            return Outcome(Result.UNREADABLE), None

    async def verify_link(self) -> LinkCheck:
        outcome, accounts = await self._call(
            self._cookies.checkin, lambda client: client.get_game_accounts()
        )
        if outcome.result is not Result.OK:
            return LinkCheck(outcome.result, outcome.retcode)
        ours = [account for account in accounts if account.game is GAME]
        if not ours:
            return LinkCheck(Result.NO_ACCOUNT)
        account = max(ours, key=lambda account: account.level)
        return LinkCheck(
            Result.OK,
            0,
            game_uid=str(account.uid),
            region=account.server,
            owned_uids=frozenset(str(each.uid) for each in ours),
        )

    async def checkin_status(self) -> Outcome:
        outcome, info = await self._call(
            self._cookies.checkin, lambda client: client.get_reward_info()
        )
        if outcome.result is not Result.OK:
            return outcome
        return Outcome(Result.ALREADY_DONE if info.signed_in else Result.NOT_DONE, 0)

    async def check_in(self, *, read_first: bool = True, trust_claim: bool = False) -> Outcome:
        if read_first:
            before = await self.checkin_status()
            if before.result is not Result.NOT_DONE:
                return before
        signed, claim = await self._call(
            self._cookies.checkin,
            lambda client: client.request_daily_reward("sign", method="POST"),
        )
        if signed.result is not Result.OK or (trust_claim and _says_no_risk(claim)):
            return signed
        after = await self.checkin_status()
        if after.result is Result.ALREADY_DONE:
            return Outcome(Result.OK, 0)
        if after.result is Result.NOT_DONE:
            return Outcome(Result.UNCONFIRMED, 0)
        return after

    async def redeem(self, code: str, *, game_uid: str, region: str) -> Outcome:
        if not self._cookies.has_redeem:
            return Outcome(Result.COOKIES_MISSING)
        outcome, _ = await self._call(
            self._cookies.redeem,
            lambda client: client.redeem_code(code, int(game_uid), region=region),
        )
        return outcome
