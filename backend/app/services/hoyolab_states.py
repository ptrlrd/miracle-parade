from enum import StrEnum


class Result(StrEnum):
    OK = "ok"
    ALREADY_DONE = "already_done"
    NOT_DONE = "not_done"
    UNCONFIRMED = "unconfirmed"
    COOKIES_REJECTED = "cookies_rejected"
    COOKIES_MISSING = "cookies_missing"
    CAPTCHA = "captcha"
    TOO_FREQUENT = "too_frequent"
    NO_ACCOUNT = "no_account"
    INVALID_CODE = "invalid_code"
    EXPIRED = "expired"
    USED_UP = "used_up"
    NOT_ACTIVE = "not_active"
    WRONG_REGION = "wrong_region"
    LEVEL_TOO_LOW = "level_too_low"
    LINKED_ELSEWHERE = "linked_elsewhere"
    COOLDOWN = "cooldown"
    TIMEOUT = "timeout"
    UNAVAILABLE = "unavailable"
    UNREADABLE = "unreadable"
    UNKNOWN = "unknown"


class Skipped(StrEnum):
    NOT_AVAILABLE = "not_available"
    SWITCHED_OFF = "switched_off"
    PAUSED = "paused"
    DAILY_LIMIT = "daily_limit"
    SHARED_LIMIT = "shared_limit"
    NOT_USABLE = "not_usable"


class Feature(StrEnum):
    CHECKIN = "checkin"
    REDEEM = "redeem"


class FeatureStatus(StrEnum):
    PENDING = "pending"
    ACTIVE = "active"
    NO_COOKIES = "no_cookies"
    COOKIES_REJECTED = "cookies_rejected"
    CAPTCHA = "captcha"
    TOO_FREQUENT = "too_frequent"
    UNKNOWN_ANSWER = "unknown_answer"
    NO_ACCOUNT = "no_account"
    LINKED_ELSEWHERE = "linked_elsewhere"
    CONSENT_OUTDATED = "consent_outdated"
    STOPPED_TOO_OFTEN = "stopped_too_often"


class JobKind(StrEnum):
    VERIFY = "verify"
    CHECKIN = "checkin"
    REDEEM = "redeem"


class JobSource(StrEnum):
    AUTO = "auto"
    SITE = "site"
    DISCORD = "discord"


class LinkSource(StrEnum):
    SITE = "site"
    DISCORD = "discord"


class JobState(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class Notify(StrEnum):
    PROBLEMS = "problems"
    ALL = "all"
    OFF = "off"


class NoticeKind(StrEnum):
    COOKIES_REJECTED = "cookies_rejected"
    CAPTCHA = "captcha"
    TOO_FREQUENT = "too_frequent"
    UNKNOWN_ANSWER = "unknown_answer"
    NO_ACCOUNT = "no_account"
    NO_COOKIES = "no_cookies"
    LINKED_ELSEWHERE = "linked_elsewhere"
    CONSENT_OUTDATED = "consent_outdated"
    STOPPED_TOO_OFTEN = "stopped_too_often"
    ACCESS_WITHDRAWN = "access_withdrawn"
    UNREACHABLE = "unreachable"
    CHECKIN_SKIPPED = "checkin_skipped"
    LINK_CHECKED = "link_checked"
    CHECKIN_RESULT = "checkin_result"
    CODE_RESULT = "code_result"


UNFINISHED = (JobState.QUEUED, JobState.RUNNING)
SUCCESS = frozenset({Result.OK, Result.ALREADY_DONE})
STOPS = {
    Result.COOKIES_REJECTED: FeatureStatus.COOKIES_REJECTED,
    Result.COOKIES_MISSING: FeatureStatus.NO_COOKIES,
    Result.CAPTCHA: FeatureStatus.CAPTCHA,
    Result.NO_ACCOUNT: FeatureStatus.NO_ACCOUNT,
}
UNREACHABLE = frozenset({Result.TIMEOUT, Result.UNAVAILABLE})
TROUBLE = frozenset({Result.CAPTCHA, Result.TOO_FREQUENT})
SPENT_CODE = frozenset({Result.EXPIRED, Result.USED_UP})
FINAL_FOR_CODE = SUCCESS | SPENT_CODE | {Result.WRONG_REGION, Result.INVALID_CODE}
TRY_CODE_LATER = frozenset({Result.COOLDOWN, Result.LEVEL_TOO_LOW, Result.NOT_ACTIVE})
NEEDS_A_NEW_LINK = frozenset(
    {
        FeatureStatus.COOKIES_REJECTED,
        FeatureStatus.LINKED_ELSEWHERE,
        FeatureStatus.CONSENT_OUTDATED,
        FeatureStatus.STOPPED_TOO_OFTEN,
    }
)
HOLDS_THE_WHOLE_LINK = frozenset({FeatureStatus.CONSENT_OUTDATED, FeatureStatus.STOPPED_TOO_OFTEN})
RESUMABLE = frozenset(
    {
        FeatureStatus.CAPTCHA,
        FeatureStatus.TOO_FREQUENT,
        FeatureStatus.UNKNOWN_ANSWER,
        FeatureStatus.NO_ACCOUNT,
    }
)
