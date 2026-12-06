import re
from datetime import datetime
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.models import Dataset
from app.services.editing import slugify

FEED = (
    "https://sg-public-api-static.hoyoverse.com/content_v2_user/app/907f8382b1f64f32/getContentList"
)
FEED_CHANNELS = ("1281", "1278", "1279", "1280")
CHANNEL_CATEGORY = {"1278": "event", "1279": "news", "1280": "notice"}
FEED_LANGUAGES = {"eng": "en-us", "jpn": "ja-jp"}
SOURCE_URL = "https://planet.hoyoverse.com/{lang}/news?detail={id}"
PAGE_SIZE = 50
MAX_PAGES = 40


class NewsSyncError(Exception):
    pass


def fetch_official(language: str, client: httpx.Client | None = None) -> list[dict[str, Any]]:
    own = client is None
    client = client or httpx.Client(timeout=20, headers={"User-Agent": "Mozilla/5.0"})
    posts: dict[str, dict[str, Any]] = {}
    try:
        for channel in FEED_CHANNELS:
            seen = 0
            for page in range(1, MAX_PAGES + 1):
                response = client.get(
                    FEED,
                    params={
                        "isPreview": 0,
                        "iChanId": channel,
                        "iPage": page,
                        "iPageSize": PAGE_SIZE,
                        "sLangKey": language,
                    },
                )
                response.raise_for_status()
                body = response.json()
                if body.get("retcode") != 0:
                    raise NewsSyncError(f"feed answered retcode {body.get('retcode')}")
                data = body.get("data") or {}
                batch = data.get("list") or []
                for post in batch:
                    posts.setdefault(str(post["iInfoId"]), post)
                seen += len(batch)
                if not batch or seen >= int(data.get("iTotal") or 0):
                    break
    except (httpx.HTTPError, ValueError) as exc:
        raise NewsSyncError(f"could not read the official feed: {exc}") from exc
    finally:
        if own:
            client.close()
    return list(posts.values())


def official_id(item: dict[str, Any]) -> str | None:
    if item.get("officialId"):
        return str(item["officialId"])
    match = re.search(r"[?&]detail=(\d+)", item.get("sourceUrl") or "")
    return match.group(1) if match else None


def _category(post: dict[str, Any]) -> str:
    channels = re.findall(r"\d+", str(post.get("sChanId") or ""))
    return next((CHANNEL_CATEGORY[c] for c in channels if c in CHANNEL_CATEGORY), "news")


def _published(post: dict[str, Any]) -> str:
    raw = str(post.get("dtStartTime") or post.get("dtCreateTime") or "")
    try:
        return datetime.strptime(raw, "%Y-%m-%d %H:%M:%S").isoformat()
    except ValueError:
        return raw


def merge_news(
    existing: list[dict[str, Any]], official: dict[str, list[dict[str, Any]]]
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    by_official = {official_id(item): dict(item) for item in existing if official_id(item)}
    unlinked = [dict(item) for item in existing if not official_id(item)]
    titles: dict[str, dict[str, str]] = {}
    for locale, posts in official.items():
        for post in posts:
            title = str(post.get("sTitle") or "").strip()
            if title:
                titles.setdefault(str(post["iInfoId"]), {})[locale] = title

    taken = {item["id"] for item in existing}
    added = updated = 0
    for post in official.get("eng", []):
        post_id = str(post["iInfoId"])
        official_titles = titles.get(post_id, {})
        if not official_titles.get("eng"):
            continue
        fresh = {
            "officialId": post_id,
            "date": _published(post)[:10],
            "publishedAt": _published(post),
            "category": _category(post),
            "officialTitle": official_titles["eng"],
            "officialTitles": official_titles,
            "sourceUrl": SOURCE_URL.format(lang=FEED_LANGUAGES["eng"], id=post_id),
        }
        item = by_official.get(post_id)
        if item is None:
            base = slugify(official_titles["eng"])[:60].strip("-") or "post"
            slug = f"{base}-{post_id}"
            taken.add(slug)
            by_official[post_id] = {
                "id": slug,
                **fresh,
                "title": dict(official_titles),
                "summary": {},
                "tags": [],
                "curated": False,
            }
            added += 1
            continue
        merged = {**item, **fresh, "curated": item.get("curated", True)}
        if item.get("category") == "guide":
            merged["category"] = "guide"
        if not merged["curated"]:
            merged["title"] = dict(official_titles)
        if merged != item:
            updated += 1
        by_official[post_id] = merged

    items = list(by_official.values()) + unlinked
    items.sort(key=lambda i: (i.get("publishedAt") or i.get("date") or "", i["id"]), reverse=True)
    return items, {"added": added, "updated": updated, "total": len(items)}


def sync_news(session: Session, client: httpx.Client | None = None) -> dict[str, int]:
    official = {
        locale: fetch_official(language, client) for locale, language in FEED_LANGUAGES.items()
    }
    if not official["eng"]:
        raise NewsSyncError("the official feed came back empty; nothing was changed")
    row = session.get(Dataset, "news")
    existing = row.data if row and isinstance(row.data, list) else []
    items, report = merge_news(existing, official)
    if row is None:
        session.add(Dataset(key="news", data=items))
    elif row.data != items:
        row.data = items
    session.flush()
    return report


def list_news(
    session: Session, limit: int | None = None, since: str | None = None
) -> list[dict[str, Any]]:
    row = session.get(Dataset, "news")
    items = row.data if row and isinstance(row.data, list) else []
    stamp = lambda item: item.get("publishedAt") or item.get("date") or ""  # noqa: E731
    items = sorted(items, key=stamp, reverse=True)
    if since:
        items = [item for item in items if stamp(item) > since]
    return items[:limit] if limit else items
