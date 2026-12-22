import hashlib
import json
import logging
import re
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Dataset, Entity, NewsBody
from app.services.editing import slugify
from app.services.news_html import IMAGE_HOSTS, MAX_SOURCE, plain_text, safe_url, sanitize_news_html

FEED = (
    "https://sg-public-api-static.hoyoverse.com/content_v2_user/app/907f8382b1f64f32/getContentList"
)
FEED_CHANNELS = ("1281", "1278", "1279", "1280")
CHANNEL_CATEGORY = {"1278": "event", "1279": "news", "1280": "notice"}
FEED_LANGUAGES = {
    "eng": "en-us",
    "chs": "zh-cn",
    "cht": "zh-tw",
    "fra": "fr-fr",
    "deu": "de-de",
    "spa": "es-es",
    "por": "pt-pt",
    "rus": "ru-ru",
    "jpn": "ja-jp",
    "kor": "ko-kr",
    "tha": "th-th",
    "vie": "vi-vn",
    "ind": "id-id",
    "tur": "tr-tr",
    "ita": "it-it",
}
FEED_OFFSET = timezone(timedelta(hours=8))
PRIVATE_FIELDS = frozenset({"bodyHash", "images"})
SOURCE_URL = "https://planet.hoyoverse.com/{lang}/news?detail={id}"
PAGE_SIZE = 50
SLUG_ROOM = 60
logger = logging.getLogger("miracleparade.news")

SYNC_MEMORY = "news-sync"
ALWAYS_FETCHED = ("eng", "jpn")
FULL_FETCH_EVERY = timedelta(hours=6)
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


def _published_utc(post: dict[str, Any]) -> str | None:
    raw = str(post.get("dtStartTime") or post.get("dtCreateTime") or "")
    try:
        local = datetime.strptime(raw, "%Y-%m-%d %H:%M:%S").replace(tzinfo=FEED_OFFSET)
    except ValueError:
        return None
    return local.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _cover(post: dict[str, Any]) -> str | None:
    try:
        ext = json.loads(post.get("sExt") or "{}")
        url = ext["image"][0]["url"]
    except (ValueError, KeyError, IndexError, TypeError):
        return None
    return safe_url(url, IMAGE_HOSTS) if isinstance(url, str) else None


def _raw_body(post: dict[str, Any]) -> str:
    body = post.get("sContent")
    return body if isinstance(body, str) and plain_text(body) else ""


def _digest(post: dict[str, Any]) -> str:
    material = f"{_raw_body(post)}\n{_cover(post) or ''}"
    return hashlib.sha1(material.encode("utf-8")).hexdigest()[:16]


def _readable(title: str) -> str:
    full = slugify(title)
    if len(full) <= SLUG_ROOM:
        return full.strip("-") or "post"
    cut = full[:SLUG_ROOM]
    if full[SLUG_ROOM] != "-":
        cut = cut.rpartition("-")[0] or cut
    return cut.strip("-") or "post"


def _assign_slugs(items: list[dict[str, Any]]) -> None:
    taken = {item["slug"] for item in items if item.get("slug")}
    ids = {item["id"] for item in items}
    pending = [item for item in items if not item.get("slug")]
    pending.sort(key=lambda i: (i.get("publishedAt") or i.get("date") or "", i["id"]))
    for item in pending:
        official = item.get("officialId")
        if not official or not str(item["id"]).endswith(str(official)):
            item["slug"] = item["id"]
            taken.add(item["slug"])
            continue
        title = (item.get("title") or {}).get("eng") or item.get("officialTitle") or ""
        base = _readable(title)
        candidate = base
        if candidate in taken or (candidate in ids and candidate != item["id"]):
            candidate = f"{base}-{official}"
        item["slug"] = candidate
        taken.add(candidate)


def merge_news(
    existing: list[dict[str, Any]],
    official: dict[str, list[dict[str, Any]]],
    now: datetime | None = None,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    stamp_now = (now or datetime.now(UTC)).astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    by_official = {official_id(item): dict(item) for item in existing if official_id(item)}
    unlinked = [dict(item) for item in existing if not official_id(item)]
    titles: dict[str, dict[str, str]] = {}
    covers: dict[str, dict[str, str]] = {}
    bodies: dict[str, list[str]] = {}
    for locale, posts in official.items():
        for post in posts:
            post_key = str(post["iInfoId"])
            title = str(post.get("sTitle") or "").strip()
            if title:
                titles.setdefault(post_key, {})[locale] = title
            cover = _cover(post)
            if cover:
                covers.setdefault(post_key, {})[locale] = cover
            if _raw_body(post):
                bodies.setdefault(post_key, []).append(locale)
    english = {str(post["iInfoId"]): post for post in official.get("eng", [])}

    added = updated = 0
    for post_id, post in english.items():
        official_titles = titles.get(post_id, {})
        if not official_titles.get("eng"):
            continue
        item = by_official.get(post_id)
        known_titles = {**(item or {}).get("officialTitles", {}), **official_titles}
        fresh: dict[str, Any] = {
            "officialId": post_id,
            "date": _published(post)[:10],
            "publishedAt": _published(post),
            "category": _category(post),
            "officialTitle": official_titles["eng"],
            "officialTitles": known_titles,
            "sourceUrl": SOURCE_URL.format(lang=FEED_LANGUAGES["eng"], id=post_id),
            "images": {**(item or {}).get("images", {}), **covers.get(post_id, {})},
            "bodyLocales": [
                code
                for code in FEED_LANGUAGES
                if code in bodies.get(post_id, []) or code in (item or {}).get("bodyLocales", [])
            ],
            "bodyHash": _digest(post),
        }
        published_utc = _published_utc(post)
        if published_utc:
            fresh["publishedUtc"] = published_utc
        if item is None:
            base = slugify(official_titles["eng"])[:60].strip("-") or "post"
            by_official[post_id] = {
                "id": f"{base}-{post_id}",
                **fresh,
                "title": dict(known_titles),
                "summary": {},
                "tags": [],
                "curated": False,
                "updatedAt": published_utc or _published(post),
            }
            added += 1
            continue
        merged = {**item, **fresh, "curated": item.get("curated", True)}
        previous = item.get("bodyHash")
        if previous and previous != fresh["bodyHash"]:
            merged["updatedAt"] = stamp_now
        elif not item.get("updatedAt"):
            merged["updatedAt"] = published_utc or _published(post)
        if item.get("category") == "guide":
            merged["category"] = "guide"
        if not merged["curated"]:
            merged["title"] = {**item.get("title", {}), **known_titles}
        if merged != item:
            updated += 1
        by_official[post_id] = merged

    items = list(by_official.values()) + unlinked
    _assign_slugs(items)
    items.sort(key=lambda i: (i.get("publishedAt") or i.get("date") or "", i["id"]), reverse=True)
    return items, {"added": added, "updated": updated, "total": len(items)}


def store_bodies(
    session: Session, official: dict[str, list[dict[str, Any]]], wanted: set[str]
) -> int:
    known = {
        (row.official_id, row.locale): row.digest
        for row in session.execute(
            select(NewsBody.official_id, NewsBody.locale, NewsBody.digest)
        ).all()
    }
    changed = 0
    for locale, posts in official.items():
        for post in posts:
            post_id = str(post["iInfoId"])
            raw = _raw_body(post)
            if post_id not in wanted or not raw:
                continue
            if len(raw) > MAX_SOURCE:
                logger.warning(
                    "skipped news body %s (%s): %d characters is over the %d limit",
                    post_id,
                    locale,
                    len(raw),
                    MAX_SOURCE,
                )
                continue
            digest = _digest(post)
            if known.get((post_id, locale)) == digest:
                continue
            row = session.get(NewsBody, (post_id, locale))
            if row is None:
                row = NewsBody(official_id=post_id, locale=locale, raw=raw, digest=digest)
                session.add(row)
            row.raw = raw
            row.digest = digest
            row.image = _cover(post)
            changed += 1
    return changed


def other_languages_due(memory: dict[str, Any], now: datetime) -> bool:
    last = memory.get("lastFullFetch")
    try:
        fetched = datetime.fromisoformat(str(last).replace("Z", "+00:00"))
    except ValueError:
        return True
    if fetched.tzinfo is None:
        return True
    return now - fetched >= FULL_FETCH_EVERY


def languages_to_fetch(
    memory: dict[str, Any], now: datetime, new_in_english: bool
) -> tuple[str, ...]:
    if new_in_english or other_languages_due(memory, now):
        return tuple(FEED_LANGUAGES)
    return ALWAYS_FETCHED


def _fetch_into(
    official: dict[str, list[dict[str, Any]]],
    locales: tuple[str, ...],
    client: httpx.Client | None,
) -> None:
    for locale in locales:
        if locale in official:
            continue
        try:
            official[locale] = fetch_official(FEED_LANGUAGES[locale], client)
        except NewsSyncError:
            if locale == "eng":
                raise
            official[locale] = []


def sync_news(
    session: Session, client: httpx.Client | None = None, now: datetime | None = None
) -> dict[str, int]:
    now = now or datetime.now(UTC)
    memory_row = session.get(Dataset, SYNC_MEMORY)
    memory = dict(memory_row.data) if memory_row and isinstance(memory_row.data, dict) else {}
    row = session.get(Dataset, "news")
    existing = row.data if row and isinstance(row.data, list) else []
    known_ids = {official_id(item) for item in existing}

    official: dict[str, list[dict[str, Any]]] = {}
    _fetch_into(official, ("eng",), client)
    if not official["eng"]:
        raise NewsSyncError("the official feed came back empty; nothing was changed")
    new_in_english = any(str(post["iInfoId"]) not in known_ids for post in official["eng"])
    wanted_languages = languages_to_fetch(memory, now, new_in_english)
    _fetch_into(official, wanted_languages, client)
    full = len(wanted_languages) == len(FEED_LANGUAGES)

    items, report = merge_news(existing, official, now=now)
    if row is None:
        session.add(Dataset(key="news", data=items))
    elif row.data != items:
        row.data = items
    session.flush()
    wanted = {str(item["officialId"]) for item in items if item.get("officialId")}
    report["bodies"] = store_bodies(session, official, wanted)
    report["languages"] = len(wanted_languages)
    if full:
        memory["lastFullFetch"] = now.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        if memory_row is None:
            session.add(Dataset(key=SYNC_MEMORY, data=memory))
        else:
            memory_row.data = memory
    session.flush()
    return report


def _stamp(item: dict[str, Any]) -> str:
    return item.get("publishedAt") or item.get("date") or ""


def _items(session: Session) -> list[dict[str, Any]]:
    row = session.get(Dataset, "news")
    return row.data if row and isinstance(row.data, list) else []


def public_item(item: dict[str, Any]) -> dict[str, Any]:
    out = {key: value for key, value in item.items() if key not in PRIVATE_FIELDS}
    images = item.get("images") or {}
    out["slug"] = item.get("slug") or item["id"]
    out["image"] = images.get("eng") or next(iter(images.values()), None)
    out["bodyLocales"] = list(item.get("bodyLocales") or [])
    out["hasBody"] = bool(out["bodyLocales"])
    out.setdefault("updatedAt", item.get("publishedUtc") or item.get("publishedAt") or "")
    for key, empty in (("take", {}), ("keyDates", []), ("rewards", []), ("related", [])):
        out.setdefault(key, empty)
    return out


def list_news(
    session: Session, limit: int | None = None, since: str | None = None
) -> list[dict[str, Any]]:
    items = sorted(_items(session), key=_stamp, reverse=True)
    if since:
        items = [item for item in items if _stamp(item) > since]
    items = items[:limit] if limit else items
    return [public_item(item) for item in items]


def find_item(session: Session, ref: str) -> dict[str, Any] | None:
    items = _items(session)
    for field in ("slug", "id", "officialId"):
        for item in items:
            if isinstance(item, dict) and item.get(field) == ref:
                return item
    return None


def news_detail(session: Session, ref: str, lang: str) -> dict[str, Any] | None:
    item = find_item(session, ref)
    if item is None:
        return None
    out = public_item(item)
    served = lang if lang in out["bodyLocales"] else "eng"
    body = None
    if item.get("officialId"):
        body = session.get(NewsBody, (str(item["officialId"]), served))
    out["body"] = (
        {"locale": served, "html": sanitize_news_html(body.raw)} if body is not None else None
    )
    images = item.get("images") or {}
    if body is not None and body.image:
        out["image"] = body.image
    elif images.get(lang):
        out["image"] = images[lang]
    if body is not None and item.get("sourceUrl"):
        out["sourceUrl"] = SOURCE_URL.format(lang=FEED_LANGUAGES[served], id=item["officialId"])
    return out


def slug_index(session: Session) -> tuple[list[str], dict[str, str]]:
    slugs: list[str] = []
    moved: dict[str, str] = {}
    for item in _items(session):
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            continue
        slug = item.get("slug") or item["id"]
        slugs.append(slug)
        if slug != item["id"]:
            moved[item["id"]] = slug
    return slugs, moved


class NewsTakesError(Exception):
    pass


MAX_TAKE = 8000
MAX_SUMMARY = 400
MAX_LIST = 40
LABEL_LIMIT = 120


def _localized(value: Any, where: str, limit: int, required: bool = False) -> dict[str, str]:
    known = set(get_settings().locale_list)
    if isinstance(value, str):
        value = {"eng": value}
    if not isinstance(value, dict):
        raise NewsTakesError(f"{where} must be an object keyed by locale")
    out: dict[str, str] = {}
    for code, text in value.items():
        if code not in known or not isinstance(text, str):
            raise NewsTakesError(f"{where}: bad locale or text at '{code}'")
        text = text.strip()
        if len(text) > limit:
            raise NewsTakesError(f"{where}.{code} is longer than {limit} characters")
        if text:
            out[code] = text
    if required and not out.get("eng"):
        raise NewsTakesError(f"{where} needs an English text")
    return out


def _instant(value: Any, where: str) -> str:
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError as exc:
        raise NewsTakesError(f"{where}: '{value}' is not an ISO 8601 time") from exc
    if parsed.tzinfo is None:
        raise NewsTakesError(f"{where}: '{value}' needs a UTC offset such as +08:00 or Z")
    return parsed.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _key_dates(value: Any, where: str) -> list[dict[str, Any]]:
    if not isinstance(value, list) or len(value) > MAX_LIST:
        raise NewsTakesError(f"{where} must be a list of at most {MAX_LIST} entries")
    out = []
    for at, entry in enumerate(value):
        spot = f"{where}[{at}]"
        if not isinstance(entry, dict) or "start" not in entry:
            raise NewsTakesError(f"{spot} needs a label and a start")
        built: dict[str, Any] = {
            "label": _localized(entry.get("label"), f"{spot}.label", LABEL_LIMIT, True),
            "start": _instant(entry["start"], f"{spot}.start"),
        }
        if entry.get("end"):
            built["end"] = _instant(entry["end"], f"{spot}.end")
            if built["end"] < built["start"]:
                raise NewsTakesError(f"{spot}: end is before start")
        out.append(built)
    return out


def _rewards(value: Any, where: str, known: set[str]) -> list[dict[str, Any]]:
    if not isinstance(value, list) or len(value) > MAX_LIST:
        raise NewsTakesError(f"{where} must be a list of at most {MAX_LIST} entries")
    out = []
    for at, entry in enumerate(value):
        spot = f"{where}[{at}]"
        if not isinstance(entry, dict):
            raise NewsTakesError(f"{spot} must be an object")
        built: dict[str, Any] = {}
        entity = entry.get("entityId")
        if entity:
            if entity not in known:
                raise NewsTakesError(f"{spot}: no entry with id '{entity}'")
            built["entityId"] = entity
        elif entry.get("text"):
            built["text"] = _localized(entry["text"], f"{spot}.text", LABEL_LIMIT, True)
        else:
            raise NewsTakesError(f"{spot} needs an entityId or text")
        amount = entry.get("amount")
        if amount is not None:
            if isinstance(amount, bool) or not isinstance(amount, int | str):
                raise NewsTakesError(f"{spot}.amount must be a number or short text")
            if isinstance(amount, str) and (not amount.strip() or len(amount) > 40):
                raise NewsTakesError(f"{spot}.amount is empty or too long")
            built["amount"] = amount
        out.append(built)
    return out


def _mentioned(entry: dict[str, Any]) -> list[Any]:
    rewards = entry.get("rewards")
    related = entry.get("related")
    named = (
        [r.get("entityId") for r in rewards if isinstance(r, dict)]
        if isinstance(rewards, list)
        else []
    )
    return [*(related if isinstance(related, list) else []), *named]


def import_takes(session: Session, data: Any) -> dict[str, int]:
    if not isinstance(data, dict) or not isinstance(data.get("news"), list):
        raise NewsTakesError('expected {"news": [ ... ]}')
    row = session.get(Dataset, "news")
    if row is None or not isinstance(row.data, list):
        raise NewsTakesError("there are no news posts yet; run the news sync first")
    items = [dict(item) for item in row.data]
    wanted_ids = {
        ref
        for entry in data["news"]
        if isinstance(entry, dict)
        for ref in _mentioned(entry)
        if isinstance(ref, str)
    }
    known = (
        set(session.scalars(select(Entity.key).where(Entity.key.in_(wanted_ids))).all())
        if wanted_ids
        else set()
    )
    changed = 0
    for at, entry in enumerate(data["news"]):
        where = f"news[{at}]"
        if not isinstance(entry, dict) or not isinstance(entry.get("id"), str):
            raise NewsTakesError(f"{where} needs an id")
        target = next(
            (
                item
                for item in items
                if entry["id"] in (item.get("slug"), item.get("id"), item.get("officialId"))
            ),
            None,
        )
        if target is None:
            raise NewsTakesError(f"{where}: no post '{entry['id']}'")
        edits: dict[str, Any] = {}
        if "summary" in entry:
            edits["summary"] = _localized(entry["summary"], f"{where}.summary", MAX_SUMMARY)
        if "take" in entry:
            edits["take"] = _localized(entry["take"], f"{where}.take", MAX_TAKE, True)
        if "keyDates" in entry:
            edits["keyDates"] = _key_dates(entry["keyDates"], f"{where}.keyDates")
        if "rewards" in entry:
            edits["rewards"] = _rewards(entry["rewards"], f"{where}.rewards", known)
        if "related" in entry:
            related = entry["related"]
            if not isinstance(related, list) or len(related) > MAX_LIST:
                raise NewsTakesError(f"{where}.related must be a list of entity ids")
            for ref in related:
                if ref not in known:
                    raise NewsTakesError(f"{where}.related: no entry with id '{ref}'")
            edits["related"] = list(dict.fromkeys(related))
        if not edits:
            raise NewsTakesError(f"{where} has nothing to import")
        if any(target.get(key) != value for key, value in edits.items()):
            target.update(edits)
            changed += 1
    row.data = items
    session.flush()
    return {"posts": len(data["news"]), "changed": changed}
