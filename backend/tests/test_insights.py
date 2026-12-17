import pytest

from app.services.insights import clean_path, clean_query


def pulse(client, **body):
    return client.post("/api/editor/pulse", json=body)


@pytest.mark.parametrize(
    ("raw", "kept"),
    [
        ("/", "/"),
        ("/furniture/diy-bench?from=search#top", "/furniture/diy-bench"),
        ("/Tools/House-Planner", "/tools/house-planner"),
        ("/starsea-call/lantern-night", "/starsea-call/lantern-night"),
        ("/tools/starsea-call-tracker", "/tools/starsea-call-tracker"),
        ("/furniture-sets/moonlit-room", "/furniture-sets/moonlit-room"),
        ("/outfit-sets/stage-night", "/outfit-sets/stage-night"),
        ("/omnidex/starlit-koi", "/omnidex/starlit-koi"),
        ("/event-center", "/event-center"),
        ("/items/tin-shovel", "/items/tin-shovel"),
        ("/islets/ember-reef", "/islets/ember-reef"),
        ("/wiki", "/wiki"),
        ("/wiki/emotes/waving-hello", "/wiki/emotes/waving-hello"),
        ("/systems", "/systems"),
        ("/systems/farming", "/systems/farming"),
        ("/tools/house-planner?plan=8x8-1385.0.0", "/tools/house-planner"),
        ("/guides/%E3%81%82", "/guides/%e3%81%82"),
        ("/wp-admin/setup.php", None),
        ("/furniture/a/b/c", None),
        ("/furniture/<script>", None),
        ("furniture", None),
        ("/furniture/" + "a" * 300, None),
    ],
)
def test_only_real_site_paths_are_counted(raw, kept):
    assert clean_path(raw) == kept


@pytest.mark.parametrize(
    ("raw", "kept"),
    [
        ("  Redmoon   Snakehead ", "redmoon snakehead"),
        ("ＤＩＹ", "diy"),
        ("", None),
        ("x" * 61, None),
        ("zero​width", None),
    ],
)
def test_search_words_are_normalized(raw, kept):
    assert clean_query(raw) == kept


def test_views_and_searches_show_up_as_totals_for_admins_only(anon, login, seeded):
    assert pulse(anon, kind="view", path="/furniture/diy-bench", lang="eng").status_code == 204
    assert pulse(anon, kind="view", path="/furniture/diy-bench?x=1", lang="eng").status_code == 204
    assert pulse(anon, kind="view", path="/furniture/diy-bench", lang="jpn").status_code == 204
    assert pulse(anon, kind="view", path="/", lang="eng").status_code == 204
    assert pulse(anon, kind="view", path="/not-a-page", lang="eng").status_code == 204
    assert (
        pulse(anon, kind="search", query="Bench", lang="eng", results=4, clicked=True).status_code
        == 204
    )
    assert pulse(anon, kind="search", query="bench ", lang="eng", results=4).status_code == 204
    assert (
        pulse(anon, kind="search", query="striped socks", lang="eng", results=0).status_code == 204
    )

    assert login("member").get("/api/editor/site-stats").status_code == 403
    insights = login("admin").get("/api/editor/site-stats").json()["insights"]
    assert insights["views"]["today"] == 4 and insights["views"]["week"] == 4
    assert insights["views"]["byDay"][0]["count"] == 4
    assert insights["pages"] == [
        {"path": "/furniture/diy-bench", "views": 3},
        {"path": "/", "views": 1},
    ]
    assert insights["languages"] == [{"lang": "eng", "views": 3}, {"lang": "jpn", "views": 1}]
    assert insights["searches"]["week"] == 3
    assert insights["searches"]["top"][0] == {
        "query": "bench",
        "searches": 2,
        "empty": 0,
        "clicked": 1,
    }
    assert insights["searches"]["empty"] == [
        {"query": "striped socks", "searches": 1, "empty": 1, "clicked": 0}
    ]


def test_unknown_fields_and_kinds_are_refused(anon):
    assert pulse(anon, kind="view", path="/", who="me").status_code == 422
    assert pulse(anon, kind="purchase", path="/").status_code == 422


def test_pulses_are_rate_limited(anon):
    codes = {pulse(anon, kind="view", path="/").status_code for _ in range(95)}
    assert codes == {204, 429}
