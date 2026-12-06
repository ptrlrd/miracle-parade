import re
import time
from datetime import UTC, datetime
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.models import Dataset

ACCOUNT = "PetitPlanetGame"
TIMELINE = f"https://api.fxtwitter.com/2/profile/{ACCOUNT}/statuses"
POST_URL = f"https://x.com/{ACCOUNT}/status/{{id}}"
DATASET_KEY = "official-posts"
KEPT_POSTS = 60
TITLE_LENGTH = 120
EXCERPT_LENGTH = 220
FETCH_ATTEMPTS = 5
FETCH_PAUSE_SECONDS = 2.0
ELLIPSIS = "…"
HASHTAG_LINE = re.compile(r"(?:[#＃]\w+\s*)+")


class SocialSyncError(Exception):
    pass


def fetch_statuses(
    client: httpx.Client | None = None,
    attempts: int | None = None,
    pause: float | None = None,
) -> tuple[list[dict[str, Any]], int]:
    attempts = FETCH_ATTEMPTS if attempts is None else attempts
    pause = FETCH_PAUSE_SECONDS if pause is None else pause
    own = client is None
    client = client or httpx.Client(timeout=20, headers={"User-Agent": "Mozilla/5.0"})
    problem = "no attempt made"
    try:
        for attempt in range(1, attempts + 1):
            if attempt > 1:
                time.sleep(pause * (attempt - 1))
            try:
                response = client.get(TIMELINE)
                if response.status_code != 200:
                    problem = f"HTTP {response.status_code}"
                    continue
                body = response.json()
            except (httpx.HTTPError, ValueError) as exc:
                problem = str(exc) or type(exc).__name__
                continue
            results = body.get("results") if isinstance(body, dict) else None
            if isinstance(results, list) and results:
                return results, attempt
            problem = "empty timeline"
    finally:
        if own:
            client.close()
    raise SocialSyncError(
        f"could not read the official X timeline after {attempts} attempts: {problem}"
    )


def is_own_post(status: dict[str, Any]) -> bool:
    author = str((status.get("author") or {}).get("screen_name") or "")
    return (
        author.lower() == ACCOUNT.lower()
        and not status.get("replying_to")
        and not status.get("quote")
    )


def _clip(text: str, length: int) -> str:
    if len(text) <= length:
        return text
    room = length - len(ELLIPSIS)
    cut = text[:room]
    if not text[room].isspace() and " " in cut:
        cut = cut[: cut.rindex(" ")]
    return cut.rstrip(" ,.;:!?-|") + ELLIPSIS


def _lines(text: str) -> list[str]:
    lines = [" ".join(line.split()) for line in text.splitlines()]
    lines = [line for line in lines if line]
    while lines and HASHTAG_LINE.fullmatch(lines[-1]):
        lines.pop()
    return lines


def _published(status: dict[str, Any]) -> str | None:
    try:
        moment = datetime.fromtimestamp(int(status["created_timestamp"]), UTC)
    except (KeyError, TypeError, ValueError, OverflowError, OSError):
        return None
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")


def summarize(status: dict[str, Any]) -> dict[str, Any] | None:
    post_id = str(status.get("id") or "")
    published = _published(status)
    lines = _lines(str(status.get("text") or ""))
    if not post_id.isdigit() or not published or not lines:
        return None
    media = status.get("media") or {}
    return {
        "id": post_id,
        "url": POST_URL.format(id=post_id),
        "publishedAt": published,
        "title": _clip(lines[0], TITLE_LENGTH),
        "excerpt": _clip(" ".join(lines[1:]), EXCERPT_LENGTH),
        "hasMedia": bool(media.get("all") or media.get("photos") or media.get("videos")),
    }


def merge_posts(
    existing: list[dict[str, Any]], statuses: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    posts = {str(post["id"]): dict(post) for post in existing}
    added = updated = 0
    for status in statuses:
        fresh = summarize(status) if is_own_post(status) else None
        if fresh is None:
            continue
        known = posts.get(fresh["id"])
        if known is None:
            added += 1
        elif known != fresh:
            updated += 1
        posts[fresh["id"]] = fresh
    ordered = sorted(posts.values(), key=lambda p: (p["publishedAt"], int(p["id"])), reverse=True)
    kept = ordered[:KEPT_POSTS]
    return kept, {"added": added, "updated": updated, "total": len(kept)}


def sync_posts(session: Session, client: httpx.Client | None = None) -> dict[str, int]:
    statuses, attempts = fetch_statuses(client)
    row = session.get(Dataset, DATASET_KEY)
    existing = row.data if row and isinstance(row.data, list) else []
    posts, report = merge_posts(existing, statuses)
    if not posts:
        raise SocialSyncError("the timeline had no posts of the account; nothing was changed")
    if row is None:
        session.add(Dataset(key=DATASET_KEY, data=posts))
    elif row.data != posts:
        row.data = posts
    session.flush()
    return {**report, "attempts": attempts}


def list_posts(session: Session, limit: int | None = None) -> list[dict[str, Any]]:
    row = session.get(Dataset, DATASET_KEY)
    posts = row.data if row and isinstance(row.data, list) else []
    return posts[:limit] if limit else posts
