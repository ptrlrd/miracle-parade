import base64
import json
import logging
import re
from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

import requests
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
SEND_TIMEOUT_SECONDS = 10
UNSAFE_IN_ADDRESS = re.compile(r"[^\x21-\x7e]|\\")
HOST_NAME = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}")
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


def _host_matches(host: str, allowed: str) -> bool:
    if allowed.startswith("*."):
        return host.endswith(allowed[1:])
    return host == allowed


def allowed_endpoint(endpoint: str) -> bool:
    if UNSAFE_IN_ADDRESS.search(endpoint):
        return False
    try:
        address = urlsplit(endpoint)
    except ValueError:
        return False
    host = address.netloc.lower().removesuffix(":443")
    return (
        address.scheme == "https"
        and HOST_NAME.fullmatch(host) is not None
        and any(_host_matches(host, allowed) for allowed in get_settings().push_host_list)
    )


def refused_subscriptions(session: Session) -> list[PushSubscription]:
    return [
        sub
        for sub in session.scalars(select(PushSubscription)).all()
        if not allowed_endpoint(sub.endpoint)
    ]


def _host_label(endpoint: str) -> str:
    try:
        return urlsplit(endpoint).hostname or "unreadable"
    except ValueError:
        return "unreadable"


def refused_report(session: Session, delete: bool = False) -> dict[str, Any]:
    refused = refused_subscriptions(session)
    hosts = Counter(_host_label(sub.endpoint) for sub in refused)
    if delete:
        for sub in refused:
            session.delete(sub)
        session.commit()
    return {
        "refused": len(refused),
        "deleted": len(refused) if delete else 0,
        "hosts": dict(hosts.most_common()),
    }


class DirectSession(requests.Session):
    def request(self, method: str, url: str, **kwargs: Any) -> requests.Response:
        return super().request(method, url, **{**kwargs, "allow_redirects": False})


def send_reset(session: Session, hour: int | None = None) -> dict[str, int]:
    settings = get_settings()
    sent = removed = failed = refused = 0
    if not enabled():
        return {"sent": 0, "removed": 0, "failed": 0, "refused": 0}
    wanted = select(PushSubscription).where(PushSubscription.wants_reset)
    if hour is not None:
        wanted = wanted.where(PushSubscription.reset_hour == hour)
    direct = DirectSession()
    for sub in session.scalars(wanted).all():
        if not allowed_endpoint(sub.endpoint):
            refused += 1
            continue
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
                timeout=SEND_TIMEOUT_SECONDS,
                requests_session=direct,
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
        except Exception as exc:
            failed += 1
            log.warning("push failed with %s", type(exc).__name__)
    if refused:
        log.warning("push skipped %s devices on unknown hosts", refused)
    session.commit()
    return {"sent": sent, "removed": removed, "failed": failed, "refused": refused}
