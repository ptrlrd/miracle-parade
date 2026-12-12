from datetime import UTC, datetime

import httpx
import pytest

from app.models import Dataset
from app.services.importer import import_data
from app.services.pool_dates import (
    SCHEDULE,
    PoolDatesError,
    dated,
    ends_at,
    match_notices,
    names_pool,
    parse_period,
    status_now,
    sync_pool_dates,
)

SERVER_TIME_BODY = (
    '<p style="line-height: 2;">⭐Event Period⭐</p>'
    '<p style="line-height: 2;">After launch on 2026/12/04 – 2027/01/05 05:59:59 '
    "(Server Time)</p><p>⭐Requirements⭐</p>"
)
OFFSET_BODY = (
    "<p>⭐Event Period⭐</p>" "<p>After launch on 2026/12/04 – 2027/02/24 05:29:59 (UTC+8)</p>"
)
NOTICES = {
    "167615": SERVER_TIME_BODY,
    "167616": SERVER_TIME_BODY,
    "167617": OFFSET_BODY,
    "167618": SERVER_TIME_BODY.replace("2027/01/05", "2027/01/13"),
}


def notice(notice_id, title, when="2026-12-03T17:07:00"):
    return {
        "id": f"notice-{notice_id}",
        "officialId": notice_id,
        "officialTitle": title,
        "publishedAt": when,
        "date": when[:10],
        "sourceUrl": f"https://planet.hoyoverse.com/en-us/news?detail={notice_id}",
    }


NEWS = [
    notice(
        "167615",
        "Limited-Time Starsea Call: Sprouting Star furniture set now available for a limited time!",
    ),
    notice(
        "167616",
        "Limited-Time Starsea Call: The Cloud Waltz and Unfallen Rain outfits are now available "
        "for a limited time!",
    ),
    notice(
        "167617",
        "Limited-Time Starsea Call: Floradise furniture set now available for a limited time!",
    ),
    notice(
        "167618",
        "Limited-Time Starsea Call: The Astral Dreamseeker and Galactic Dreamseeker outfits are "
        "now available for a limited time!",
    ),
    notice("167700", "Cloud Waltz photo contest"),
]
POOLS = {
    "banner.sprouting-star": "Sprouting Star",
    "banner.cloud-waltz": "Cloud Waltz",
    "banner.unfallen-rain": "Unfallen Rain",
    "banner.floradise": "Floradise",
    "banner.astral-dreamseeker": "Astral Dreamseeker",
    "banner.galactic-dreamseeker": "Galactic Dreamseeker",
    "banner.evergreen": "Evergreen",
}


def fake_client(bodies, calls=None):
    def handler(request: httpx.Request) -> httpx.Response:
        notice_id = request.url.params["iInfoId"]
        if calls is not None:
            calls.append(notice_id)
        if notice_id not in bodies:
            return httpx.Response(500)
        return httpx.Response(200, json={"retcode": 0, "data": {"sContent": bodies[notice_id]}})

    return httpx.Client(transport=httpx.MockTransport(handler))


def banner(slug, name, status=None):
    game = {"status": status} if status else {}
    return {
        "key": f"banner.{slug}",
        "kind": "banner",
        "visibility": "public",
        "slug": slug,
        "name": {"eng": name},
        "game": game,
    }


def import_pools(db, statuses=None):
    statuses = statuses or {}
    rows = [
        banner(key.split(".", 1)[1], name, statuses.get(key, "permanent"))
        for key, name in POOLS.items()
    ]
    import_data(db, {"format": 1, "entities": rows})
    db.commit()


def test_server_time_period_is_read():
    assert parse_period(SERVER_TIME_BODY) == {
        "start": "2026-12-04",
        "end": "2027-01-05T05:59:59",
        "timeBasis": "server",
        "utcOffset": None,
    }


def test_fixed_offset_period_is_read():
    assert parse_period(OFFSET_BODY) == {
        "start": "2026-12-04",
        "end": "2027-02-24T05:29:59",
        "timeBasis": "offset",
        "utcOffset": 8,
    }
    timed = parse_period("Event Period: 2026/12/04 10:00 ~ 2027/01/02 23:59 (UTC-5)")
    assert timed["start"] == "2026-12-04T10:00:00"
    assert timed["utcOffset"] == -5


def test_a_notice_without_a_period_is_not_read():
    assert parse_period("<p>Have fun!</p>") is None


def test_server_time_ends_on_the_latest_server():
    server = parse_period(SERVER_TIME_BODY)
    assert ends_at(server) == datetime(2027, 1, 5, 10, 59, 59, tzinfo=UTC)
    fixed = parse_period(OFFSET_BODY)
    assert ends_at(fixed) == datetime(2027, 2, 23, 21, 29, 59, tzinfo=UTC)


def test_status_flips_once_america_has_passed_the_end():
    payload = dated(
        {"id": "banner.cloud-waltz", "status": "permanent"}, parse_period(SERVER_TIME_BODY)
    )
    asia_over = datetime(2027, 1, 4, 22, 0, tzinfo=UTC)
    just_before = datetime(2027, 1, 5, 10, 59, 58, tzinfo=UTC)
    at_end = datetime(2027, 1, 5, 10, 59, 59, tzinfo=UTC)
    assert status_now(payload, asia_over) == "current"
    assert status_now(payload, just_before) == "current"
    assert status_now(payload, at_end) == "past"
    assert status_now({"status": "permanent"}, at_end) == "permanent"


def test_titles_match_pool_names_only_in_pool_notices():
    assert names_pool("The Cloud Waltz and Unfallen Rain outfits", "Cloud Waltz")
    assert not names_pool("The Cloud Waltzes", "Cloud Waltz")
    assert not names_pool("anything", " ")
    matched = match_notices(POOLS, NEWS)
    assert {key: n["officialId"] for key, n in matched.items()} == {
        "banner.sprouting-star": "167615",
        "banner.cloud-waltz": "167616",
        "banner.unfallen-rain": "167616",
        "banner.floradise": "167617",
        "banner.astral-dreamseeker": "167618",
        "banner.galactic-dreamseeker": "167618",
    }


def test_a_newer_notice_for_the_same_pool_wins():
    rerun = notice(
        "170001",
        "Limited-Time Starsea Call: Floradise returns for a limited time!",
        "2027-06-01T10:00:00",
    )
    matched = match_notices(POOLS, [rerun, *NEWS])
    assert matched["banner.floradise"]["officialId"] == "170001"


def test_sync_stores_dates_and_survives_a_reimport(db, anon):
    import_pools(db)
    db.add(Dataset(key="news", data=NEWS))
    db.commit()
    calls = []
    report = sync_pool_dates(db, fake_client(NOTICES, calls))
    db.commit()
    assert report == {"matched": 6, "dated": 6, "failed": [], "unparsed": []}
    assert sorted(calls) == ["167615", "167616", "167617", "167618"]
    schedule = db.get(Dataset, SCHEDULE).data
    assert schedule["banner.unfallen-rain"]["noticeId"] == "167616"
    assert schedule["banner.floradise"]["utcOffset"] == 8
    assert schedule["banner.galactic-dreamseeker"]["end"] == "2027-01-13T05:59:59"
    assert "banner.evergreen" not in schedule

    import_pools(db, {"banner.cloud-waltz": "past"})
    assert db.get(Dataset, SCHEDULE).data == schedule

    pools = {b["id"]: b for b in anon.get("/v1/banner").json()}
    assert pools["banner.evergreen"]["status"] == "permanent"
    assert "schedule" not in pools["banner.evergreen"]
    waltz = pools["banner.cloud-waltz"]
    assert waltz["status"] in ("current", "past")
    assert waltz["schedule"] == {
        "start": "2026-12-04",
        "end": "2027-01-05T05:59:59",
        "timeBasis": "server",
        "utcOffset": None,
        "endsAt": "2027-01-05T10:59:59+00:00",
        "noticeId": "167616",
        "noticeUrl": "https://planet.hoyoverse.com/en-us/news?detail=167616",
    }
    floradise = anon.get("/api/banner/floradise").json()
    assert floradise["schedule"]["timeBasis"] == "offset"
    assert floradise["schedule"]["endsAt"] == "2027-02-23T21:29:59+00:00"


def test_sync_keeps_old_dates_when_a_notice_cannot_be_read(db):
    import_pools(db)
    db.add(Dataset(key="news", data=NEWS))
    db.commit()
    sync_pool_dates(db, fake_client(NOTICES))
    db.commit()
    before = db.get(Dataset, SCHEDULE).data
    report = sync_pool_dates(db, fake_client({**NOTICES, "167617": "<p>No dates here</p>"}))
    assert report["unparsed"] == ["167617"]
    assert db.get(Dataset, SCHEDULE).data == before
    with pytest.raises(PoolDatesError):
        sync_pool_dates(db, fake_client({}))
