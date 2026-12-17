import re
import unicodedata
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import PageViewDay, SearchDay

KEEP_DAYS = 90
REPORT_DAYS = 7
TOP_ROWS = 20
ROWS_PER_DAY = 5000
QUERY_MAX = 60
SECTIONS = frozenset(
    {
        "neighbors",
        "gallery",
        "omnidex",
        "furniture",
        "clothing",
        "recipes",
        "starsea",
        "currencies",
        "shops",
        "starsea-call",
        "furniture-sets",
        "outfit-sets",
        "items",
        "islets",
        "guides",
        "wiki",
        "news",
        "systems",
        "data",
        "tools",
        "calendar",
        "event-center",
        "dailies",
        "changelog",
        "about",
        "developers",
        "privacy",
        "account",
        "contribute",
    }
)
SEGMENT = re.compile(r"[a-z0-9%][a-z0-9._%-]{0,120}")
HIDDEN_CATEGORIES = ("Cc", "Cf", "Zl", "Zp", "Co", "Cs", "Cn")


def today() -> date:
    return datetime.now(UTC).date()


def clean_path(raw: str) -> str | None:
    path = raw.split("?", 1)[0].split("#", 1)[0].strip().lower()
    if not path.startswith("/") or len(path) > 200:
        return None
    parts = [part for part in path.split("/") if part]
    if not parts:
        return "/"
    if len(parts) > 3 or parts[0] not in SECTIONS:
        return None
    if not all(SEGMENT.fullmatch(part) for part in parts):
        return None
    return "/" + "/".join(parts)


def clean_query(raw: str) -> str | None:
    text = " ".join(unicodedata.normalize("NFKC", raw).lower().split())
    if not text or len(text) > QUERY_MAX:
        return None
    if any(unicodedata.category(char) in HIDDEN_CATEGORIES for char in text):
        return None
    return text


def clean_lang(raw: str) -> str:
    return raw if raw in get_settings().locale_list else "eng"


def _room_for(session: Session, model: Any, key: Any, value: str, day: date) -> bool:
    known = session.scalar(select(func.count()).where(model.day == day, key == value))
    if known:
        return True
    rows = session.scalar(select(func.count()).select_from(model).where(model.day == day)) or 0
    return rows < ROWS_PER_DAY


def record_view(session: Session, path: str, lang: str) -> bool:
    cleaned = clean_path(path)
    day = today()
    if cleaned is None or not _room_for(session, PageViewDay, PageViewDay.path, cleaned, day):
        return False
    session.execute(
        insert(PageViewDay)
        .values(day=day, path=cleaned, lang=clean_lang(lang), views=1)
        .on_conflict_do_update(
            index_elements=[PageViewDay.day, PageViewDay.path, PageViewDay.lang],
            set_={"views": PageViewDay.views + 1},
        )
    )
    return True


def record_search(session: Session, query: str, lang: str, results: int, clicked: bool) -> bool:
    cleaned = clean_query(query)
    day = today()
    if cleaned is None or not _room_for(session, SearchDay, SearchDay.query, cleaned, day):
        return False
    empty = 1 if results <= 0 else 0
    picked = 1 if clicked else 0
    session.execute(
        insert(SearchDay)
        .values(
            day=day,
            query=cleaned,
            lang=clean_lang(lang),
            searches=1,
            empty=empty,
            clicked=picked,
        )
        .on_conflict_do_update(
            index_elements=[SearchDay.day, SearchDay.query, SearchDay.lang],
            set_={
                "searches": SearchDay.searches + 1,
                "empty": SearchDay.empty + empty,
                "clicked": SearchDay.clicked + picked,
            },
        )
    )
    return True


def forget_old(session: Session) -> None:
    cutoff = today() - timedelta(days=KEEP_DAYS)
    session.execute(delete(PageViewDay).where(PageViewDay.day < cutoff))
    session.execute(delete(SearchDay).where(SearchDay.day < cutoff))


def report(session: Session) -> dict[str, Any]:
    forget_old(session)
    now = today()
    since = now - timedelta(days=REPORT_DAYS - 1)
    views = func.sum(PageViewDay.views)
    searches = func.sum(SearchDay.searches)

    def total_views(*conditions: Any) -> int:
        return int(session.scalar(select(views).where(*conditions)) or 0)

    by_day = session.execute(
        select(PageViewDay.day, views)
        .where(PageViewDay.day >= now - timedelta(days=13))
        .group_by(PageViewDay.day)
        .order_by(PageViewDay.day.desc())
    ).all()
    pages = session.execute(
        select(PageViewDay.path, views)
        .where(PageViewDay.day >= since)
        .group_by(PageViewDay.path)
        .order_by(views.desc(), PageViewDay.path)
        .limit(TOP_ROWS)
    ).all()
    languages = session.execute(
        select(PageViewDay.lang, views)
        .where(PageViewDay.day >= since)
        .group_by(PageViewDay.lang)
        .order_by(views.desc(), PageViewDay.lang)
    ).all()

    def top_searches(*conditions: Any) -> list[dict[str, Any]]:
        rows = session.execute(
            select(
                SearchDay.query,
                searches,
                func.sum(SearchDay.empty),
                func.sum(SearchDay.clicked),
            )
            .where(SearchDay.day >= since, *conditions)
            .group_by(SearchDay.query)
            .order_by(searches.desc(), SearchDay.query)
            .limit(TOP_ROWS)
        ).all()
        return [
            {"query": query, "searches": int(count), "empty": int(empty), "clicked": int(clicked)}
            for query, count, empty, clicked in rows
        ]

    return {
        "days": REPORT_DAYS,
        "views": {
            "today": total_views(PageViewDay.day == now),
            "week": total_views(PageViewDay.day >= since),
            "byDay": [{"date": str(day), "count": int(count)} for day, count in by_day],
        },
        "pages": [{"path": path, "views": int(count)} for path, count in pages],
        "languages": [{"lang": lang, "views": int(count)} for lang, count in languages],
        "searches": {
            "week": int(session.scalar(select(searches).where(SearchDay.day >= since)) or 0),
            "top": top_searches(),
            "empty": top_searches(SearchDay.empty > 0),
        },
    }
