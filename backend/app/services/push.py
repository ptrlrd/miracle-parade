import base64
import json
import logging
from datetime import UTC, datetime, timedelta

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from pywebpush import WebPushException, webpush
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import PushSubscription

log = logging.getLogger(__name__)

RESET_HOURS_UTC = (5, 11, 22)
GONE = (404, 410)
MESSAGES = {
    "eng": {
        "title": "Daily reset",
        "body": "A new day has started in Petit Planet. Your daily list is fresh.",
    },
    "jpn": {
        "title": "デイリーリセット",
        "body": "Petit Planetの新しい一日が始まりました。デイリーリストがリセットされました。",
    },
}


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def new_keys() -> tuple[str, str]:
    key = ec.generate_private_key(ec.SECP256R1())
    private = key.private_numbers().private_value.to_bytes(32, "big")
    public = key.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return _b64(public), _b64(private)


def enabled() -> bool:
    settings = get_settings()
    return bool(settings.vapid_public_key and settings.vapid_private_key)


def next_reset(now: datetime | None = None) -> tuple[float, int]:
    now = now or datetime.now(UTC)
    waits = []
    for hour in RESET_HOURS_UTC:
        target = now.replace(hour=hour, minute=0, second=0, microsecond=0)
        if target <= now:
            target += timedelta(days=1)
        waits.append(((target - now).total_seconds(), hour))
    return min(waits)


def send_reset(session: Session, hour: int | None = None) -> dict[str, int]:
    settings = get_settings()
    sent = removed = failed = 0
    if not enabled():
        return {"sent": 0, "removed": 0, "failed": 0}
    wanted = select(PushSubscription)
    if hour is not None:
        wanted = wanted.where(PushSubscription.reset_hour == hour)
    for sub in session.scalars(wanted).all():
        message = MESSAGES.get(sub.locale, MESSAGES["eng"])
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=json.dumps({**message, "url": "/dailies"}, ensure_ascii=False),
                vapid_private_key=settings.vapid_private_key,
                vapid_claims={"sub": settings.vapid_subject},
                ttl=3600,
            )
            sent += 1
        except WebPushException as exc:
            status = getattr(exc.response, "status_code", None)
            if status in GONE:
                session.delete(sub)
                removed += 1
            else:
                failed += 1
                log.warning("push failed with status %s", status)
    session.commit()
    return {"sent": sent, "removed": removed, "failed": failed}
