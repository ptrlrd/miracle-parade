import asyncio
import getpass
from collections.abc import Callable
from pathlib import Path

from app.config import get_settings
from app.services.hoyolab_client import HoyolabClient, Outcome, Result
from app.services.hoyolab_cookies import CHECKIN_SETS, REDEEM_SETS, HoyolabCookies, parse_cookies
from app.services.hoyolab_pace import Clock, Pace
from app.services.hoyolab_schedule import chance

GOOD = (Result.OK, Result.ALREADY_DONE, Result.NOT_DONE)


def refusal(discord_id: str) -> str | None:
    settings = get_settings()
    if settings.environment != "development":
        return "hoyolab-try only runs with MP_ENVIRONMENT=development."
    if not settings.hoyolab_enabled or discord_id not in settings.hoyolab_access.discord_ids:
        return "Switch the feature on and put this Discord ID in MP_HOYOLAB_ALLOWED_DISCORD_IDS."
    return None


def read_cookies(
    file: Path | None, *, redeem: bool, ask: Callable[[str], str] = getpass.getpass
) -> HoyolabCookies:
    if file is not None:
        return parse_cookies(file.read_text(encoding="utf-8-sig"))
    names = (*CHECKIN_SETS[0], *(REDEEM_SETS[0] if redeem else ()))
    return parse_cookies({name: ask(f"{name} (hidden while you paste): ") for name in names})


async def _steps(
    cookies: HoyolabCookies, check_in: bool, code: str | None, say: Callable[[str], None]
) -> bool:
    pace = Pace(Clock(), chance)
    sent = 0

    async def before_request() -> None:
        nonlocal sent
        await pace.wait()
        pace.mark()
        sent += 1

    def report(step: str, outcome: Outcome) -> bool:
        number = "none" if outcome.retcode is None else outcome.retcode
        say(f"{step}: {outcome.result} (code {number})")
        return outcome.result in GOOD

    client = HoyolabClient(cookies, before_request)
    account = await client.verify_link()
    fine = report("Account lookup", account)
    if fine and check_in:
        fine = report("Check-in", await client.check_in())
    elif fine:
        fine = report("Check-in status", await client.checkin_status())
    if fine and code is not None:
        outcome = await client.redeem(code, game_uid=account.game_uid, region=account.region)
        fine = report("Redeem", outcome)
    say(f"Requests sent: {sent}")
    return fine


def run(
    cookies: HoyolabCookies,
    *,
    check_in: bool = False,
    code: str | None = None,
    say: Callable[[str], None] = print,
) -> bool:
    return asyncio.run(_steps(cookies, check_in, code, say))
