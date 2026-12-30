import json
import re
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.config import get_settings
from app.models import Entity, SearchSubmission
from app.services.importer import import_data
from app.services.indexnow import (
    INDEXED_LOCALES,
    LEFT_OUT_PAGES,
    UNINDEXED_PAGES,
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
    assert not any("hidden-moon" in url or "void-ray" in url for url in urls)

    assert submit_changes(db, send) == {"submitted": 0}
    assert len(sent) == 1

    koi = db.scalar(select(Entity).where(Entity.slug == "starlit-koi"))
    koi.notes = {"eng": "Seen at dusk."}
    db.commit()
    assert submit_changes(db, send)["submitted"] == 1
    assert sent[1]["urlList"] == ["https://miracleparade.com/gallery/starlit-koi"]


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


def test_only_the_indexed_locales_are_submitted_for_a_page(db, seeded, monkeypatch):
    production(monkeypatch)
    monkeypatch.setattr(get_settings(), "locales", "eng,jpn,fra,chs")
    sent = []
    submit_changes(db, lambda body: sent.append(body) or 200)
    urls = sent[0]["urlList"]
    assert "https://miracleparade.com/gallery/starlit-koi" in urls
    for prefix in ["/jpn", "/fra", "/chs"]:
        assert not any(url.startswith(f"https://miracleparade.com{prefix}/") for url in urls)


def test_left_out_and_utility_pages_are_never_submitted():
    for path in [
        "/gallery/red-hind",
        "/gallery/red-hind/",
        "/gallery/red-hind?from=search",
        "/furniture/baridi-woven-round-table",
        "/images",
        "/developers/icons",
        "/minicorner/questions",
        "/guides/snowspring-planet",
    ]:
        assert not is_submittable(path), path
    for path in [
        "/gallery",
        "/gallery/stunted-tomato",
        "/recipes/red-hind",
        "/developers",
        "/guides/wandering-star-locations",
    ]:
        assert is_submittable(path), path


def test_a_changed_left_out_page_is_not_sent(db, seeded, monkeypatch):
    production(monkeypatch)
    koi = db.scalar(select(Entity).where(Entity.slug == "starlit-koi"))
    koi.slug = LEFT_OUT_PAGES["gallery"][0]
    db.commit()
    sent = []
    submit_changes(db, lambda body: sent.append(body) or 200)
    urls = sent[0]["urlList"]
    assert any(url.endswith("/furniture/moon-lamp") for url in urls)
    assert not any(url.endswith(f"/gallery/{koi.slug}") for url in urls)


def test_the_held_guide_is_not_sent_when_it_is_imported(db, seeded, monkeypatch):
    production(monkeypatch)
    rows = [
        {
            "key": f"guide.{slug}",
            "kind": "guide",
            "slug": slug,
            "visibility": "public",
            "name": {"eng": slug},
            "game": {},
        }
        for slug in ("snowspring-planet", "another-planet")
    ]
    import_data(db, {"format": 1, "entities": rows})
    db.commit()
    sent = []
    submit_changes(db, lambda body: sent.append(body) or 200)
    urls = sent[0]["urlList"]
    assert "https://miracleparade.com/guides/another-planet" in urls
    assert "https://miracleparade.com/guides/snowspring-planet" not in urls


def site_source(name):
    source = Path(__file__).resolve().parents[2] / "frontend" / "lib" / name
    if not source.exists():
        pytest.skip("the site source is not mounted")
    return source.read_text(encoding="utf-8")


@pytest.mark.parametrize(
    ("name", "ours"),
    [
        ("INDEXED_LOCALES", INDEXED_LOCALES),
        ("UNINDEXED_SECTIONS", UNINDEXED_SECTIONS),
        ("UNINDEXED_PAGES", UNINDEXED_PAGES),
    ],
)
def test_indexed_locales_and_left_out_pages_match_the_site(name, ours):
    block = re.search(rf"{name}[^=]*=\s*\[(.*?)\]", site_source("index-policy.ts"), re.S)
    assert block is not None
    assert tuple(re.findall(r'"([^"]+)"', block.group(1))) == ours


def test_the_left_out_list_matches_the_site():
    assert json.loads(site_source("left-out-pages.json")) == LEFT_OUT_PAGES
