from fastapi import HTTPException

from app.deps import HOUR_SECONDS, RateLimiter, write_limiter

VISITOR_PER_MINUTE = 10
VISITOR_PER_HOUR = 150
LIGHT_VISITOR_PER_MINUTE = 3
LIGHT_VISITOR_PER_HOUR = 30
EVERYONE_PER_MINUTE = 30
BUSY_VISITORS_PER_MINUTE = 20
EVERYONE_PER_HOUR = 1200
BUSY_VISITORS_PER_HOUR = 600
EVERYONE = "market-sellers"
EVERYONE_THIS_MINUTE = "market-sellers-this-minute"


class SellerBudget:
    def __init__(self, visitor: str, limiter: RateLimiter = write_limiter) -> None:
        self.visitor = visitor
        self._limiter = limiter
        self._minute = f"market-sellers-minute:{visitor}"
        self._hour = f"market-sellers-hour:{visitor}"

    def _allows(self, key: str, limit: int, window: int, record: bool = True) -> bool:
        try:
            self._limiter.check(key, limit, window=window, record=record)
        except HTTPException:
            return False
        return True

    def _is_light(self) -> bool:
        return self._allows(self._hour, LIGHT_VISITOR_PER_HOUR + 1, HOUR_SECONDS, record=False)

    def _is_light_this_minute(self) -> bool:
        return self._allows(self._minute, LIGHT_VISITOR_PER_MINUTE + 1, 60, record=False)

    def charge_visitor(self) -> bool:
        if not self._allows(self._minute, VISITOR_PER_MINUTE, 60):
            return False
        if not self._allows(self._hour, VISITOR_PER_HOUR, HOUR_SECONDS):
            self._limiter.refund(self._minute)
            return False
        return True

    def refund_visitor(self) -> None:
        self._limiter.refund(self._minute)
        self._limiter.refund(self._hour)

    def charge_everyone(self) -> bool:
        per_minute = (
            EVERYONE_PER_MINUTE if self._is_light_this_minute() else BUSY_VISITORS_PER_MINUTE
        )
        if not self._allows(EVERYONE_THIS_MINUTE, per_minute, 60):
            return False
        per_hour = EVERYONE_PER_HOUR if self._is_light() else BUSY_VISITORS_PER_HOUR
        if not self._allows(EVERYONE, per_hour, HOUR_SECONDS):
            self._limiter.refund(EVERYONE_THIS_MINUTE)
            return False
        return True

    def refund_everyone(self) -> None:
        self._limiter.refund(EVERYONE_THIS_MINUTE)
        self._limiter.refund(EVERYONE)
