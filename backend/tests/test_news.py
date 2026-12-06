from app.models import Dataset
from app.services.news import merge_news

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
    assert set(anon.get("/api/slugs").json()["slugs"]["news"]) == {i["id"] for i in items}
