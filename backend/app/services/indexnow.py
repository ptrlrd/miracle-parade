import json
import logging
from collections.abc import Callable, Sequence
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlsplit

import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.kinds import site_path
from app.models import Entity, SearchSubmission
from app.serialize import public_condition

logger = logging.getLogger("miracleparade.indexnow")

ENDPOINT = "https://api.indexnow.org/indexnow"
DEFAULT_LOCALE = "eng"
URLS_PER_REQUEST = 10_000
INDEXED_LOCALES = ("eng",)

UNINDEXED_SECTIONS = ("clothing", "items", "furniture-sets", "outfit-sets")
UNINDEXED_PAGES = (
    "/images",
    "/developers/icons",
    "/minicorner/questions",
    "/guides/snowspring-planet",
)
LEFT_OUT_PAGES: dict[str, list[str]] = json.loads(
    (Path(__file__).parent.parent / "left_out_pages.json").read_text(encoding="utf-8")
)
SKIPPED_PATHS = frozenset(
    [
        *UNINDEXED_PAGES,
        *(f"/{section}/{slug}" for section, slugs in LEFT_OUT_PAGES.items() for slug in slugs),
    ]
)

Sender = Callable[[dict[str, Any]], int]


def page_urls(site_url: str, locales: Sequence[str], paths: list[str]) -> list[str]:
    base = site_url.rstrip("/")
    return [
        f"{base}{path}" if locale == DEFAULT_LOCALE else f"{base}/{locale}{path}"
        for path in paths
        for locale in locales
    ]


def is_submittable(path: str) -> bool:
    parts = [part for part in path.split("?")[0].split("/") if part]
    if len(parts) >= 2 and parts[0] in UNINDEXED_SECTIONS:
        return False
    return f"/{'/'.join(parts)}" not in SKIPPED_PATHS


def changed_paths(session: Session, since: datetime | None, until: datetime) -> list[str]:
    query = select(Entity.kind, Entity.slug, Entity.game).where(
        public_condition(), Entity.updated_at <= until
    )
    if since is not None:
        query = query.where(Entity.updated_at > since)
    paths = (
        site_path(kind, quote(slug, safe=""), game)
        for kind, slug, game in session.execute(query.order_by(Entity.section, Entity.catalog_no))
    )
    return [path for path in paths if is_submittable(path)]


def _send(body: dict[str, Any]) -> int:
    return httpx.post(ENDPOINT, json=body, timeout=30).status_code


def submit_changes(session: Session, send: Sender = _send) -> dict[str, Any]:
    settings = get_settings()
    if settings.environment != "production" or not settings.indexnow_key:
        return {"submitted": 0, "skipped": "off"}
    until = session.scalar(select(func.now()))
    since = session.scalar(select(func.max(SearchSubmission.submitted_at)))
    urls = page_urls(settings.site_url, INDEXED_LOCALES, changed_paths(session, since, until))
    if not urls:
        return {"submitted": 0}
    host = urlsplit(settings.site_url).netloc
    for start in range(0, len(urls), URLS_PER_REQUEST):
        status = send(
            {
                "host": host,
                "key": settings.indexnow_key,
                "keyLocation": f"{settings.site_url.rstrip('/')}/{settings.indexnow_key}.txt",
                "urlList": urls[start : start + URLS_PER_REQUEST],
            }
        )
        if status not in (200, 202):
            logger.warning("IndexNow answered %s, will retry on the next run", status)
            return {"submitted": 0, "status": status}
    session.add(SearchSubmission(submitted_at=until, url_count=len(urls)))
    return {"submitted": len(urls)}
