import json
from pathlib import Path

import httpx
import pytest

from app.models import Dataset
from app.services import social
from app.services.social import SocialSyncError, fetch_statuses, merge_posts, sync_posts

TIMELINE = json.loads(
    (Path(__file__).parent / "fixtures" / "official_posts.json").read_text(encoding="utf-8")
)
STATUSES = TIMELINE["results"]
OWN_IDS = [
    "2129531296527323530",
    "2129516196219203697",
    "2129410500848943608",
    "2129048112614248747",
    "2128670626109890916",
]


def status(post_id, text, when=1796554800, **extra):
    return {
        "id": str(post_id),
        "text": text,
        "author": {"screen_name": "PetitPlanetGame"},
        "created_timestamp": when,
        **extra,
    }


def client_answering(*answers):
    queue = list(answers)
    calls = []

    def handler(request):
        calls.append(str(request.url))
        code, body = queue.pop(0)
        return httpx.Response(code, json=body)

    return httpx.Client(transport=httpx.MockTransport(handler)), calls


def test_replies_quotes_and_other_accounts_are_left_out():
    posts, report = merge_posts([], STATUSES)
    assert [p["id"] for p in posts] == OWN_IDS
    assert report == {"added": 5, "updated": 0, "total": 5}

    reposted = {**STATUSES[1], "author": {"screen_name": "ZZZ_EN"}}
    assert merge_posts([], [reposted])[0] == []
    assert merge_posts([], [status(1, "Thanks!", replying_to={"screen_name": "someone"})])[0] == []
    assert merge_posts([], [status(2, "Welcome!", quote={"id": "9"})])[0] == []
    assert merge_posts([], [status(3, "#PetitPlanet\n#PetitPlanetLaunch")])[0] == []


def test_a_post_becomes_a_title_an_excerpt_and_a_link():
    posts, _ = merge_posts([], STATUSES)
    first, second = posts[0], posts[1]
    assert first["url"] == "https://x.com/PetitPlanetGame/status/2129531296527323530"
    assert first["publishedAt"] == "2026-12-06T11:00:00Z"
    assert first["title"] == "Petit Planet Seasonal Creation Event | Creator Incentive Program"
    assert first["excerpt"].startswith("Publish original Petit Planet videos or image posts")
    assert first["excerpt"].endswith("…") and len(first["excerpt"]) <= 220
    assert "\n" not in first["excerpt"] and "#" not in first["excerpt"]
    assert first["hasMedia"] is True
    assert set(first) == {"id", "url", "publishedAt", "title", "excerpt", "hasMedia"}

    assert second["title"] == "PLANET CATALOG | Crafting My Cozy Winter Haven"
    assert second["excerpt"] == (
        "Build your very own snowman, or have a thrilling snowball fight with friends. "
        "Enjoy the swirling snow on this planet!"
    )

    launch = next(p for p in posts if p["id"] == "2129048112614248747")
    assert not launch["excerpt"].rstrip("…").endswith("#PetitPlanetLaunch")
    assert len(launch["title"]) <= 120 and len(launch["excerpt"]) <= 220


def test_long_lines_are_cut_at_a_word_boundary():
    words = " ".join(["planet"] * 60)
    (post,), _ = merge_posts([], [status(5, f"{words}\n\n{words}\n#PetitPlanet #Launch")])
    assert len(post["title"]) <= 120 and post["title"].endswith("planet…")
    assert len(post["excerpt"]) <= 220 and post["excerpt"].endswith("planet…")
    assert post["hasMedia"] is False

    (short,), _ = merge_posts([], [status(6, "Maintenance is over.")])
    assert short["title"] == "Maintenance is over." and short["excerpt"] == ""


def test_the_list_rolls_and_merging_twice_changes_nothing():
    posts, _ = merge_posts([], STATUSES)
    again, report = merge_posts(posts, STATUSES)
    assert again == posts and report == {"added": 0, "updated": 0, "total": 5}

    edited = {**STATUSES[1], "text": "PLANET CATALOG | A New Haven"}
    changed, report = merge_posts(posts, [edited])
    assert report == {"added": 0, "updated": 1, "total": 5}
    assert changed[1]["title"] == "PLANET CATALOG | A New Haven"

    many = [status(1000 + n, f"Post {n}", when=1700000000 + n) for n in range(70)]
    rolled, report = merge_posts(posts, many)
    assert report == {"added": 70, "updated": 0, "total": 60}
    assert [p["id"] for p in rolled[:5]] == OWN_IDS
    assert rolled[5]["id"] == "1069" and rolled[-1]["id"] == "1015"


def test_fetch_retries_until_the_timeline_answers():
    empty = {"code": 404, "results": [], "cursor": {"top": None, "bottom": None}}
    client, calls = client_answering(
        (404, {"code": 404, "message": "Not found"}), (404, empty), (200, TIMELINE)
    )
    statuses, attempts = fetch_statuses(client, pause=0)
    assert attempts == 3 and len(calls) == 3
    assert calls[0] == "https://api.fxtwitter.com/2/profile/PetitPlanetGame/statuses"
    assert [s["id"] for s in statuses] == [s["id"] for s in STATUSES]


def test_a_failed_fetch_leaves_the_stored_posts_alone(db, monkeypatch):
    monkeypatch.setattr(social, "FETCH_PAUSE_SECONDS", 0)
    stored, _ = merge_posts([], STATUSES[:2])
    db.add(Dataset(key="official-posts", data=stored))
    db.commit()

    client, calls = client_answering(*[(404, {"code": 404, "results": []})] * 3)
    with pytest.raises(SocialSyncError):
        fetch_statuses(client, attempts=3, pause=0)
    assert len(calls) == 3

    client, _ = client_answering(*[(404, {"code": 404, "results": []})] * social.FETCH_ATTEMPTS)
    with pytest.raises(SocialSyncError):
        sync_posts(db, client)
    assert db.get(Dataset, "official-posts").data == stored

    client, _ = client_answering((200, TIMELINE))
    assert sync_posts(db, client) == {"added": 3, "updated": 0, "total": 5, "attempts": 1}
    assert [p["id"] for p in db.get(Dataset, "official-posts").data] == OWN_IDS


def test_official_posts_endpoint_serves_newest_first(anon, db):
    posts, _ = merge_posts([], STATUSES)
    db.add(Dataset(key="official-posts", data=posts))
    db.commit()
    assert [p["id"] for p in anon.get("/v1/official-posts").json()] == OWN_IDS
    assert [p["id"] for p in anon.get("/v1/official-posts?limit=2").json()] == OWN_IDS[:2]
    assert anon.get("/api/datasets/official-posts").json() == posts
    assert "official-posts" in anon.get("/v1").json()["datasets"]
