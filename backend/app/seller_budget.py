from fastapi import HTTPException

from app.deps import HOUR_SECONDS, RateLimiter, write_limiter

VISITOR_PER_MINUTE = 10
VISITOR_PER_HOUR = 150
LIGHT_VISITOR_PER_HOUR = 30
EVERYONE_PER_HOUR = 1200
BUSY_VISITORS_PER_HOUR = 600
EVERYONE = "market-sellers"


class SellerBudget:
    def __init__(self, visitor: str, limiter: RateLimiter = write_limiter) -> None:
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
        limit = EVERYONE_PER_HOUR if self._is_light() else BUSY_VISITORS_PER_HOUR
        return self._allows(EVERYONE, limit, HOUR_SECONDS)

    def refund_everyone(self) -> None:
        self._limiter.refund(EVERYONE)
