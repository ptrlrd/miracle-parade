import re
from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field

CHECKIN_SETS = (("ltuid_v2", "ltoken_v2", "ltmid_v2"), ("ltuid", "ltoken"))
REDEEM_SETS = (
    ("account_id_v2", "cookie_token_v2", "account_mid_v2"),
    ("account_id", "cookie_token"),
)
ALLOWED_NAMES = frozenset(name for names in (*CHECKIN_SETS, *REDEEM_SETS) for name in names)
REFUSED_PREFIX = "stoken"
VALUE = re.compile(r"[A-Za-z0-9_.~+/=%|:-]{1,4096}")
ACCOUNT_ID = re.compile(r"[0-9]{1,20}")


class CookieError(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class HoyolabCookies:
    checkin: Mapping[str, str] = field(repr=False)
    redeem: Mapping[str, str] = field(repr=False)

    @property
    def account_id(self) -> str:
        return next(iter(self.checkin.values()))

    @property
    def has_redeem(self) -> bool:
        return bool(self.redeem)

    def as_dict(self) -> dict[str, str]:
        return {**self.checkin, **self.redeem}


def _pairs(raw: str | Mapping[str, str]) -> Iterator[tuple[str, str]]:
    if isinstance(raw, Mapping):
        yield from ((str(name).strip(), str(value)) for name, value in raw.items())
        return
    text = re.sub(r"^\s*cookie:", "", raw, flags=re.IGNORECASE)
    for part in re.split(r"[;\r\n]+", text):
        name, separator, value = part.partition("=")
        if separator:
            yield name.strip(), value


def _first_complete(
    kept: Mapping[str, str], sets: tuple[tuple[str, ...], ...]
) -> dict[str, str] | None:
    for names in sets:
        if all(name in kept for name in names):
            return {name: kept[name] for name in names}
    return None


def parse_cookies(raw: str | Mapping[str, str]) -> HoyolabCookies:
    kept: dict[str, str] = {}
    for name, value in _pairs(raw):
        if name.lower().startswith(REFUSED_PREFIX):
            raise CookieError("stoken_refused")
        value = value.strip().strip('"')
        if name in ALLOWED_NAMES and value:
            kept.setdefault(name, value)
    if not all(VALUE.fullmatch(value) for value in kept.values()):
        raise CookieError("invalid_value")
    checkin = _first_complete(kept, CHECKIN_SETS)
    if checkin is None:
        raise CookieError("missing_checkin_cookies")
    redeem = _first_complete(kept, REDEEM_SETS) or {}
    account_ids = {next(iter(group.values())) for group in (checkin, redeem) if group}
    if not all(ACCOUNT_ID.fullmatch(account_id) for account_id in account_ids):
        raise CookieError("invalid_value")
    if len(account_ids) > 1:
        raise CookieError("different_accounts")
    return HoyolabCookies(checkin=checkin, redeem=redeem)
