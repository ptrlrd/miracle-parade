import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.models import Dataset, NewsBody
from app.services.news import (
    SYNC_MEMORY,
    NewsSyncError,
    NewsTakesError,
    import_takes,
    languages_to_fetch,
    merge_news,
    other_languages_due,
    store_bodies,
    sync_news,
)

CURATED = {
    "id": "starsea-call-rates",
    "date": "2026-12-01",
    "category": "guide",
    "title": {"eng": "Starsea Call rates: what the odds are"},
    "summary": {"eng": "Our own words."},
    "officialTitle": "Old title",
    "sourceUrl": "https://planet.hoyoverse.com/en-us/news?detail=165795",
    "tags": ["gacha"],
}


def post(post_id, title, when="2026-12-04 12:00:00", channels="['1278', '1281']"):
    return {"iInfoId": post_id, "sTitle": title, "dtStartTime": when, "sChanId": channels}


def test_every_official_post_gets_exactly_one_entry():
    feed = {
        "eng": [
            post("167638", "Season of Snowfall Is Now Live!"),
            post("165795", '"Starsea Call" Probability Details', "2026-12-02 10:00:00", "['1280']"),
        ],
        "jpn": [post("167638", "雪見シーズン開催！")],
    }
    items, report = merge_news([CURATED], feed)
    assert report == {"added": 1, "updated": 1, "total": 2}
    assert [i["officialId"] for i in items] == ["167638", "165795"]

    new, kept = items
    assert new["id"] == "season-of-snowfall-is-now-live-167638"
    assert new["title"] == {"eng": "Season of Snowfall Is Now Live!", "jpn": "雪見シーズン開催！"}
    assert new["summary"] == {} and new["curated"] is False and new["category"] == "event"
    assert new["publishedAt"] == "2026-12-04T12:00:00"
    assert new["sourceUrl"].endswith("detail=167638")

    assert kept["id"] == "starsea-call-rates" and kept["curated"] is True
    assert kept["title"] == CURATED["title"] and kept["summary"] == CURATED["summary"]
    assert kept["officialTitle"] == '"Starsea Call" Probability Details'
    assert kept["category"] == "guide" and kept["date"] == "2026-12-02"

    again, report = merge_news(items, feed)
    assert again == items and report == {"added": 0, "updated": 0, "total": 2}


def test_news_endpoint_serves_newest_first_and_since(anon, db):
    feed = {"eng": [post("1", "First", "2026-12-01 09:00:00"), post("2", "Second")], "jpn": []}
    items, _ = merge_news([], feed)
    db.add(Dataset(key="news", data=items))
    db.commit()
    assert [i["officialId"] for i in anon.get("/v1/news").json()] == ["2", "1"]
    assert [i["officialId"] for i in anon.get("/v1/news?limit=1").json()] == ["2"]
    newer = anon.get("/v1/news?since=2026-12-01T09:00:00").json()
    assert [i["officialId"] for i in newer] == ["2"]
    assert anon.get("/v1/news?since=2026-12-04T12:00:00").json() == []
    assert set(anon.get("/api/slugs").json()["slugs"]["news"]) == {i["slug"] for i in items}


CDN = "https://fastcdn.hoyoverse.com/content-v2/hyg/9/cover.jpg"


def full_post(post_id, title, body="<p>Body text</p>", cover=CDN, when="2026-12-04 12:00:00"):
    return {
        **post(post_id, title, when),
        "sContent": body,
        "sExt": json.dumps({"image": [{"name": "c.jpg", "url": cover}]} if cover else {}),
    }


def test_the_cover_the_languages_and_the_publication_time_are_kept():
    feed = {
        "eng": [full_post("10", "Winter Event")],
        "fra": [full_post("10", "Evenement", "<p>Corps</p>", cover=CDN + "?fr")],
        "jpn": [full_post("10", "イベント", body="  ", cover=None)],
    }
    (item,), _ = merge_news([], feed)
    assert item["images"] == {"eng": CDN, "fra": CDN + "?fr"}
    assert item["bodyLocales"] == ["eng", "fra"]
    assert item["title"] == {"eng": "Winter Event", "fra": "Evenement", "jpn": "イベント"}
    assert item["publishedUtc"] == "2026-12-04T04:00:00Z"
    assert item["updatedAt"] == "2026-12-04T04:00:00Z"
    assert item["slug"] == "winter-event"
    assert item["id"] == "winter-event-10"


def test_covers_from_other_hosts_are_ignored():
    feed = {"eng": [full_post("11", "Odd", cover="https://evil.example/c.jpg")]}
    (item,), _ = merge_news([], feed)
    assert item["images"] == {}


def test_updated_time_moves_only_when_the_official_text_changes():
    first, _ = merge_news([], {"eng": [full_post("12", "Notice")]})
    stamp = datetime(2026, 12, 10, 8, 30, tzinfo=UTC)
    same, _ = merge_news(first, {"eng": [full_post("12", "Notice")]}, now=stamp)
    assert same[0]["updatedAt"] == "2026-12-04T04:00:00Z"
    edited, report = merge_news(
        same, {"eng": [full_post("12", "Notice", "<p>Fixed</p>")]}, now=stamp
    )
    assert edited[0]["updatedAt"] == "2026-12-10T08:30:00Z"
    assert report["updated"] == 1


EDITOR_FIELDS = {
    "summary": {"eng": "Short lead."},
    "take": {"eng": "Our take.\n\nSecond paragraph."},
    "keyDates": [{"label": {"eng": "Starts"}, "start": "2026-12-04T04:00:00Z"}],
    "rewards": [{"entityId": "planetoid.pearl-shoal", "amount": 3}],
    "related": ["planetoid.hidden-moon"],
    "tags": ["event"],
}


def test_a_sync_never_overwrites_what_an_editor_wrote():
    first, _ = merge_news([], {"eng": [full_post("13", "Snow Fest")]})
    edited = [{**first[0], **EDITOR_FIELDS}]
    again, _ = merge_news(
        edited,
        {"eng": [full_post("13", "Snow Fest!", "<p>New</p>")], "fra": [full_post("13", "Fete")]},
    )
    for key, value in EDITOR_FIELDS.items():
        assert again[0][key] == value
    assert again[0]["slug"] == "snow-fest"
    assert again[0]["officialTitle"] == "Snow Fest!"


def test_slugs_are_unique_stable_and_old_ids_still_resolve(anon, db):
    feed = {
        "eng": [
            full_post("20", "Maintenance Notice", when="2026-12-01 10:00:00"),
            full_post("21", "Maintenance Notice", when="2026-12-02 10:00:00"),
            full_post("22", "Starsea Call rates", when="2026-12-03 10:00:00"),
        ]
    }
    items, _ = merge_news([CURATED], feed)
    slugs = [i["slug"] for i in items]
    assert len(set(slugs)) == 4
    by_official = {i.get("officialId"): i for i in items}
    assert by_official["20"]["slug"] == "maintenance-notice"
    assert by_official["21"]["slug"] == "maintenance-notice-21"
    assert {i["id"]: i["slug"] for i in items}["starsea-call-rates"] == "starsea-call-rates"

    renamed, _ = merge_news(items, {"eng": [full_post("20", "Totally New Title")]})
    assert {i["officialId"]: i["slug"] for i in renamed if "officialId" in i}["20"] == (
        "maintenance-notice"
    )

    db.add(Dataset(key="news", data=items))
    db.commit()
    index = anon.get("/api/slugs").json()
    assert set(index["slugs"]["news"]) == set(slugs)
    assert index["redirects"]["news"]["maintenance-notice-20"] == "maintenance-notice"
    assert "starsea-call-rates" not in index["redirects"]["news"]


def feed_client(per_language, fail=()):
    def handler(request: httpx.Request) -> httpx.Response:
        language = request.url.params["sLangKey"]
        if language in fail:
            return httpx.Response(500)
        channel = request.url.params["iChanId"]
        posts = per_language.get(language, []) if channel == "1278" else []
        return httpx.Response(
            200, json={"retcode": 0, "data": {"list": posts, "iTotal": len(posts)}}
        )

    return httpx.Client(transport=httpx.MockTransport(handler))


def test_sync_stores_bodies_privately_and_skips_a_failing_language(anon, db):
    english = [full_post("30", "Winter Event", "<p>Hi <script>x()</script></p>")]
    client = feed_client({"en-us": english, "fr-fr": [full_post("30", "Hiver", "<p>Salut</p>")]})
    report = sync_news(db, client)
    db.commit()
    assert report["added"] == 1 and report["bodies"] == 2

    row = db.get(NewsBody, ("30", "eng"))
    assert "<script>" in row.raw and row.image == CDN

    listed = anon.get("/v1/news").json()
    assert len(listed) == 1
    entry = listed[0]
    assert entry["image"] == CDN and entry["hasBody"] is True and entry["slug"] == "winter-event"
    assert entry["bodyLocales"] == ["eng", "fra"]
    for hidden in ("body", "raw", "bodyHash", "images"):
        assert hidden not in entry
    assert "<p>" not in json.dumps(listed)
    assert anon.get("/v1/datasets/news").json() == listed

    again = sync_news(db, client)
    assert again["bodies"] == 0 and again["updated"] == 0

    only_english = sync_news(db, feed_client({"en-us": english}, fail=("fr-fr",)))
    assert only_english["added"] == 0
    assert anon.get("/v1/news").json()[0]["bodyLocales"] == ["eng", "fra"]
    assert anon.get("/v1/news").json()[0]["title"]["fra"] == "Hiver"

    with pytest.raises(NewsSyncError):
        sync_news(db, feed_client({"en-us": english}, fail=("en-us",)))


def test_the_detail_route_serves_clean_text_in_the_asked_language(anon, db):
    client = feed_client(
        {
            "en-us": [full_post("31", "Big News", '<h1>Head</h1><p onclick="x()">One</p>')],
            "fr-fr": [full_post("31", "Grande nouvelle", "<p>Un</p>", cover=CDN + "?fr")],
        }
    )
    sync_news(db, client)
    db.commit()

    english = anon.get("/v1/news/big-news").json()
    assert english["body"] == {"locale": "eng", "html": "<h3>Head</h3><p>One</p>"}
    assert english["image"] == CDN
    assert english["sourceUrl"].startswith("https://planet.hoyoverse.com/en-us/")

    french = anon.get("/v1/news/big-news?lang=fra").json()
    assert french["body"] == {"locale": "fra", "html": "<p>Un</p>"}
    assert french["image"] == CDN + "?fr"
    assert "/fr-fr/" in french["sourceUrl"]

    fallback = anon.get("/v1/news/big-news?lang=kor").json()
    assert fallback["body"]["locale"] == "eng"

    for ref in ("big-news-31", "31"):
        assert anon.get(f"/v1/news/{ref}").json()["slug"] == "big-news"
    assert anon.get("/v1/news/nothing-here").status_code == 404
    assert anon.get("/v1/news/%2e%2e").status_code in (404, 422)


def test_a_post_without_text_has_no_body(anon, db):
    items, _ = merge_news([], {"eng": [full_post("32", "Quiet", body="", cover=None)]})
    db.add(Dataset(key="news", data=items))
    db.commit()
    found = anon.get("/v1/news/quiet").json()
    assert found["body"] is None and found["hasBody"] is False and found["image"] is None


def test_bodies_of_unknown_posts_are_not_stored(db):
    assert store_bodies(db, {"eng": [full_post("40", "Stray")]}, wanted={"41"}) == 0


def test_a_body_over_the_source_limit_is_skipped_with_a_log_line(db, caplog):
    from app.services.news_html import MAX_SOURCE

    huge = full_post("42", "Huge", body="<p>" + "x" * MAX_SOURCE + "</p>")
    small = full_post("43", "Small")
    with caplog.at_level("WARNING", logger="miracleparade.news"):
        stored = store_bodies(db, {"eng": [huge, small]}, wanted={"42", "43"})
    assert stored == 1
    assert db.get(NewsBody, ("42", "eng")) is None
    assert db.get(NewsBody, ("43", "eng")) is not None
    assert "skipped news body 42" in caplog.text


def seeded_news(db, seeded):
    items, _ = merge_news([], {"eng": [full_post("50", "Takes Post")]})
    db.add(Dataset(key="news", data=items))
    db.commit()


def test_takes_import_validates_then_writes(anon, db, seeded):
    seeded_news(db, seeded)
    good = {
        "news": [
            {
                "id": "takes-post",
                "summary": {"eng": "Lead."},
                "take": {"eng": "Para one.\n\nPara two.", "fra": "Un."},
                "keyDates": [
                    {
                        "label": "Event runs",
                        "start": "2026-12-04T12:00:00+08:00",
                        "end": "2027-01-03T05:59:59+08:00",
                    }
                ],
                "rewards": [
                    {"entityId": "planetoid.pearl-shoal", "amount": 3},
                    {"text": "A cozy scarf"},
                ],
                "related": ["planetoid.hidden-moon"],
            }
        ]
    }
    assert import_takes(db, good) == {"posts": 1, "changed": 1}
    db.commit()
    entry = anon.get("/v1/news/takes-post").json()
    assert entry["take"] == good["news"][0]["take"]
    assert entry["keyDates"] == [
        {
            "label": {"eng": "Event runs"},
            "start": "2026-12-04T04:00:00Z",
            "end": "2027-01-02T21:59:59Z",
        }
    ]
    assert entry["rewards"][1] == {"text": {"eng": "A cozy scarf"}}
    assert entry["related"] == ["planetoid.hidden-moon"]
    assert import_takes(db, good) == {"posts": 1, "changed": 0}

    resynced, _ = merge_news(
        db.get(Dataset, "news").data, {"eng": [full_post("50", "Takes Post", "<p>Edited</p>")]}
    )
    assert resynced[0]["take"] == good["news"][0]["take"]


@pytest.mark.parametrize(
    "entry",
    [
        {"id": "takes-post", "take": {"fra": "Pas d'anglais"}},
        {"id": "takes-post", "take": {"eng": "x"}, "related": ["planetoid.nope"]},
        {"id": "takes-post", "rewards": [{"entityId": "planetoid.nope"}]},
        {"id": "takes-post", "rewards": [{"amount": 3}]},
        {"id": "takes-post", "keyDates": [{"label": "a", "start": "2026-12-04T12:00:00"}]},
        {"id": "takes-post", "keyDates": [{"label": "a", "start": "soon"}]},
        {
            "id": "takes-post",
            "keyDates": [
                {"label": "a", "start": "2026-12-04T00:00:00Z", "end": "2026-12-03T00:00:00Z"}
            ],
        },
        {"id": "takes-post", "take": {"xxx": "bad locale"}},
        {"id": "no-such-post", "take": {"eng": "x"}},
        {"id": "takes-post"},
        {"take": {"eng": "x"}},
    ],
)
def test_a_bad_takes_file_writes_nothing(db, seeded, entry):
    seeded_news(db, seeded)
    with pytest.raises(NewsTakesError):
        import_takes(db, {"news": [{"id": "takes-post", "summary": {"eng": "Fine."}}, entry]})
    assert db.get(Dataset, "news").data[0]["summary"] == {}


def test_a_long_title_is_cut_at_a_whole_word():
    title = "Petit Planet Seasonal Creation Event | S1: Season of Snowfall Is Now Live!"
    (item,), _ = merge_news([], {"eng": [full_post("60", title)]})
    assert item["slug"] == "petit-planet-seasonal-creation-event-s1-season-of-snowfall"
    assert len(item["slug"]) <= 60


NOW = datetime(2026, 12, 21, 12, 0, tzinfo=UTC)
ALL = 15


def test_other_languages_are_due_every_six_hours_only():
    assert other_languages_due({}, NOW)
    assert other_languages_due({"lastFullFetch": "junk"}, NOW)
    recent = {"lastFullFetch": (NOW - timedelta(hours=5, minutes=59)).isoformat()}
    assert not other_languages_due(recent, NOW)
    old = {"lastFullFetch": (NOW - timedelta(hours=6)).isoformat()}
    assert other_languages_due(old, NOW)
    assert languages_to_fetch(recent, NOW, new_in_english=False) == ("eng", "jpn")
    assert len(languages_to_fetch(recent, NOW, new_in_english=True)) == ALL
    assert len(languages_to_fetch(old, NOW, new_in_english=False)) == ALL


def counting_client(per_language, fail=()):
    asked = []

    def handler(request: httpx.Request) -> httpx.Response:
        language = request.url.params["sLangKey"]
        asked.append(language)
        if language in fail:
            return httpx.Response(500)
        channel = request.url.params["iChanId"]
        posts = per_language.get(language, []) if channel == "1278" else []
        return httpx.Response(
            200, json={"retcode": 0, "data": {"list": posts, "iTotal": len(posts)}}
        )

    return httpx.Client(transport=httpx.MockTransport(handler)), asked


def test_a_run_fetches_two_languages_until_the_window_or_a_new_post(db):
    english = [full_post("70", "Winter Event")]
    client, asked = counting_client({"en-us": english})
    first = sync_news(db, client, now=NOW)
    assert first["languages"] == ALL and len(set(asked)) == ALL
    assert db.get(Dataset, SYNC_MEMORY).data["lastFullFetch"] == "2026-12-21T12:00:00Z"

    client, asked = counting_client({"en-us": english})
    later = sync_news(db, client, now=NOW + timedelta(minutes=30))
    assert later["languages"] == 2 and set(asked) == {"en-us", "ja-jp"}

    fresh = [*english, full_post("71", "Another", when="2026-12-05 10:00:00")]
    client, asked = counting_client({"en-us": fresh})
    surprise = sync_news(db, client, now=NOW + timedelta(hours=1))
    assert surprise["added"] == 1 and surprise["languages"] == ALL and len(set(asked)) == ALL

    client, asked = counting_client({"en-us": fresh})
    window = sync_news(db, client, now=NOW + timedelta(hours=7))
    assert window["languages"] == ALL


def test_a_failed_language_waits_for_the_next_window(db):
    english = [full_post("72", "Winter Event")]
    client, asked = counting_client({"en-us": english}, fail=("fr-fr",))
    sync_news(db, client, now=NOW)
    client, asked = counting_client({"en-us": english})
    sync_news(db, client, now=NOW + timedelta(hours=1))
    assert "fr-fr" not in asked
    client, asked = counting_client({"en-us": english})
    sync_news(db, client, now=NOW + timedelta(hours=6, minutes=1))
    assert "fr-fr" in asked


def test_the_sync_memory_is_not_served(anon, db):
    sync_news(db, counting_client({"en-us": [full_post("73", "Winter Event")]})[0], now=NOW)
    db.commit()
    assert anon.get(f"/v1/datasets/{SYNC_MEMORY}").status_code == 404
