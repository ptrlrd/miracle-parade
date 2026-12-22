import re
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.config import get_settings
from app.models import Entity, SearchSubmission
from app.services.indexnow import (
    UNINDEXED_SECTIONS,
    changed_paths,
    is_submittable,
    page_urls,
    submit_changes,
)


def production(monkeypatch):
    monkeypatch.setattr(get_settings(), "environment", "production")
    monkeypatch.setattr(get_settings(), "locales", "eng,jpn")


def test_page_urls_leave_the_default_locale_unprefixed():
    assert page_urls("https://example.com/", ["eng", "jpn"], ["/gallery/starlit-koi"]) == [
        "https://example.com/gallery/starlit-koi",
        "https://example.com/jpn/gallery/starlit-koi",
    ]


def test_nothing_is_sent_outside_production(db, seeded):
    sent = []
    assert submit_changes(db, lambda body: sent.append(body) or 200)["submitted"] == 0
    assert sent == []


def test_public_pages_are_sent_once_and_again_only_when_they_change(db, seeded, monkeypatch):
    production(monkeypatch)
    sent = []

    def send(body):
        sent.append(body)
        return 200

    first = submit_changes(db, send)
    db.commit()
    urls = sent[0]["urlList"]
    assert first["submitted"] == len(urls) > 0
    assert sent[0]["host"] == "miracleparade.com"
    assert sent[0]["keyLocation"] == f"https://miracleparade.com/{sent[0]['key']}.txt"
    assert "https://miracleparade.com/gallery/starlit-koi" in urls
    assert "https://miracleparade.com/jpn/gallery/starlit-koi" in urls
    assert not any("hidden-moon" in url or "void-ray" in url for url in urls)

    assert submit_changes(db, send) == {"submitted": 0}
    assert len(sent) == 1

    koi = db.scalar(select(Entity).where(Entity.slug == "starlit-koi"))
    koi.notes = {"eng": "Seen at dusk."}
    db.commit()
    assert submit_changes(db, send)["submitted"] == 2
    assert sent[1]["urlList"] == [
        "https://miracleparade.com/gallery/starlit-koi",
        "https://miracleparade.com/jpn/gallery/starlit-koi",
    ]


def test_a_refused_submission_is_tried_again(db, seeded, monkeypatch):
    production(monkeypatch)
    assert submit_changes(db, lambda body: 429) == {"submitted": 0, "status": 429}
    db.commit()
    assert db.scalar(select(SearchSubmission)) is None
    assert submit_changes(db, lambda body: 202)["submitted"] > 0


def test_left_out_sections_are_never_submitted():
    for path in ["/clothing/starry-curls", "/items/shovel", "/outfit-sets/mocha"]:
        assert not is_submittable(path)
    for path in [
        "/clothing",
        "/news/season-of-snowfall-is-now-live",
        "/gallery/starlit-koi",
        "/furniture/moon-lamp",
        "/guides/home-rating",
    ]:
        assert is_submittable(path)


def test_changed_paths_skip_left_out_sections(db, seeded):
    lamp = db.scalar(select(Entity).where(Entity.slug == "moon-lamp"))
    assert "/furniture/moon-lamp" in changed_paths(db, None, db.scalar(select(func.now())))
    lamp.kind = "clothing"
    db.commit()
    assert "/clothing/moon-lamp" not in changed_paths(db, None, db.scalar(select(func.now())))


def test_every_locale_is_submitted_for_a_page(db, seeded, monkeypatch):
    production(monkeypatch)
    monkeypatch.setattr(get_settings(), "locales", "eng,jpn,fra,chs")
    sent = []
    submit_changes(db, lambda body: sent.append(body) or 200)
    urls = sent[0]["urlList"]
    for prefix in ["", "/jpn", "/fra", "/chs"]:
        assert f"https://miracleparade.com{prefix}/gallery/starlit-koi" in urls


def test_left_out_sections_match_the_site():
    source = Path(__file__).resolve().parents[2] / "frontend" / "lib" / "index-policy.ts"
    if not source.exists():
        pytest.skip("the site source is not mounted")
    block = re.search(r"UNINDEXED_SECTIONS[^=]*=\s*\[(.*?)\]", source.read_text(), re.S)
    assert block is not None
    assert tuple(re.findall(r'"([^"]+)"', block.group(1))) == UNINDEXED_SECTIONS
