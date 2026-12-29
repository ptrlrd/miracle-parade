import json

import httpx
import pytest

from app.config import get_settings
from app.deps import write_limiter
from app.services import market_scan
from app.services.editing import SCOPE_MARKET
from tests.test_blueprints import png
from tests.test_market import BASE, open_market, stocked  # noqa: F401

SCAN = f"{BASE}/scan"


def answer_with(monkeypatch, content, sent=None):
    def post(url, json=None, headers=None, timeout=None):
        if sent is not None:
            sent.append(json)
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": content}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/v1/chat/completions")
    monkeypatch.setattr(market_scan.httpx, "post", post)


def rows_of(*rows):
    return json.dumps(
        {"rows": [{"icon": icon, "arrow": arrow, "price": price} for icon, arrow, price in rows]}
    )


@pytest.fixture(autouse=True)
def fresh_limits():
    write_limiter._hits.clear()


def test_three_rows_are_read_and_matched(anon, stocked, monkeypatch):  # noqa: F811
    sent = []
    answer_with(
        monkeypatch,
        rows_of(("wheat", "up", 17), ("red tomato", "down", 12), ("pumpkin", "up", 38)),
        sent,
    )
    response = anon.post(SCAN, json={"data": png(), "server": "europe"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["readable"] is True
    assert [
        (r["crop"]["id"], r["name"], r["price"], r["trend"], r["check"]) for r in body["rows"]
    ] == [
        ("wheat", "Wheat", 17, "up", False),
        ("tomato", "Tomato", 12, "down", False),
        ("pumpkin", "Pumpkin", 38, "up", False),
    ]
    message = sent[0]["messages"]
    assert len(message) == 1 and message[0]["role"] == "user"
    assert message[0]["content"][0]["text"] == market_scan.PROMPT
    assert message[0]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
    assert sent[0]["temperature"] == 0 and sent[0]["max_tokens"] == 400


def test_icon_phrases_match_close_names_and_plurals(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("ripe tomatoes", "up", 20), ("pumkin", "up", 30)))
    rows = anon.post(SCAN, json={"data": png()}).json()["rows"]
    assert [row["crop"]["id"] for row in rows] == ["tomato", "pumpkin"]


def test_wanted_crops_are_preferred(db, anon, stocked, monkeypatch):  # noqa: F811
    open_market(db)
    answer_with(monkeypatch, rows_of(("whet", "up", 10)))
    row = anon.post(SCAN, json={"data": png(), "server": "america"}).json()["rows"][0]
    assert row["crop"]["id"] == "wheat"


def test_an_unknown_icon_comes_back_without_a_crop(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("blue moon thing", "down", 9), ("tomato", "up", 20)))
    first, second = anon.post(SCAN, json={"data": png()}).json()["rows"]
    assert first == {
        "crop": None,
        "name": "blue moon thing",
        "price": 9,
        "trend": "down",
        "check": False,
    }
    assert second["crop"]["id"] == "tomato"


def test_a_held_crop_is_never_matched(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("secret berry", "up", 20)))
    (row,) = anon.post(SCAN, json={"data": png()}).json()["rows"]
    assert row["crop"] is None and row["name"] == "secret berry"


def test_a_price_out_of_range_is_flagged_not_dropped(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("tomato", "up", 400), ("wheat", "up", 3)))
    rows = anon.post(SCAN, json={"data": png()}).json()["rows"]
    assert [(row["price"], row["check"]) for row in rows] == [(400, True), (3, True)]


def test_a_crop_is_not_matched_twice(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("tomato", "up", 20), ("tomato", "up", 21)))
    rows = anon.post(SCAN, json={"data": png()}).json()["rows"]
    assert rows[0]["crop"]["id"] == "tomato"
    assert rows[1]["crop"] is None


def test_an_unreadable_answer_is_not_readable(anon, stocked, monkeypatch):  # noqa: F811
    for content in ("no json here", '{"rows": []}', rows_of(("tomato", "up", "lots"))):
        answer_with(monkeypatch, content)
        assert anon.post(SCAN, json={"data": png()}).json() == {"rows": [], "readable": False}


def test_bad_pictures_are_refused(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("tomato", "up", 20)))
    assert anon.post(SCAN, json={"data": "data:image/png;base64,???"}).status_code == 422
    assert anon.post(SCAN, json={"data": "aGVsbG8="}).status_code == 422


def test_the_helper_being_off_is_a_503(anon, stocked, monkeypatch):  # noqa: F811
    monkeypatch.setattr(get_settings(), "ask_url", "")
    response = anon.post(SCAN, json={"data": png()})
    assert response.status_code == 503
    assert "not available" in response.json()["detail"]


def test_a_failing_helper_is_a_503(anon, stocked, monkeypatch):  # noqa: F811
    def broken(*args, **kwargs):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/x")
    monkeypatch.setattr(market_scan.httpx, "post", broken)
    assert anon.post(SCAN, json={"data": png()}).status_code == 503


def test_callers_are_limited_by_address(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("tomato", "up", 20)))
    here = {"X-Real-IP": "9.9.9.9"}
    for _ in range(6):
        assert anon.post(SCAN, json={"data": png()}, headers=here).status_code == 200
    assert anon.post(SCAN, json={"data": png()}, headers=here).status_code == 429
    elsewhere = {"X-Real-IP": "8.8.8.8"}
    assert anon.post(SCAN, json={"data": png()}, headers=elsewhere).status_code == 200


def test_the_hourly_limit_holds(anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("tomato", "up", 20)))
    for _ in range(20):
        write_limiter._hits.pop("market-scan:7.7.7.7", None)
        assert (
            anon.post(SCAN, json={"data": png()}, headers={"X-Real-IP": "7.7.7.7"}).status_code
            == 200
        )
    assert (
        anon.post(SCAN, json={"data": png()}, headers={"X-Real-IP": "7.7.7.7"}).status_code == 429
    )


def test_bots_scan_for_a_person(make_bot, anon, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("tomato", "up", 20)))
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    assert bot.post(SCAN, json={"data": png()}).status_code == 403
    assert anon.post(SCAN, json={"data": png(), "ownerRef": "123"}).status_code == 403
    for _ in range(6):
        assert bot.post(SCAN, json={"data": png(), "ownerRef": "123"}).status_code == 200
    assert bot.post(SCAN, json={"data": png(), "ownerRef": "123"}).status_code == 429
    assert bot.post(SCAN, json={"data": png(), "ownerRef": "456"}).status_code == 200
    unscoped = make_bot(name="reader", scopes=())
    assert unscoped.post(SCAN, json={"data": png(), "ownerRef": "12"}).status_code == 403


def test_a_listing_card_shows_the_listing(anon, db, stocked):  # noqa: F811
    from tests.test_market import post

    open_market(db)
    saved = post(anon, crops=[{"id": "wheat", "price": 17}, {"id": "tomato", "price": 12}])
    assert saved.status_code == 200, saved.text
    listing_id = saved.json()["listing"]["id"]
    card = anon.get(f"{BASE}/listings/{listing_id}/card")
    assert card.status_code == 200
    body = card.json()
    assert body["starCode"] == "EUR-ABCD1234" and body["name"] == "Mochi"
    assert [(crop["name"]["eng"], crop["price"]) for crop in body["crops"]] == [
        ("Wheat", 17),
        ("Tomato", 12),
    ]
    assert body["shop"][0]["name"]["eng"] == "Star Lamp"
    assert body["priceChangeHours"] == [12, 20]


def test_a_listing_card_for_nothing_is_a_404(anon, stocked):  # noqa: F811
    missing = "00000000-0000-0000-0000-000000000000"
    assert anon.get(f"{BASE}/listings/{missing}/card").status_code == 404
    assert anon.get(f"{BASE}/listings/nope/card").status_code == 422


def test_a_cross_site_page_cannot_spend_the_market_scans(anon, stocked, monkeypatch):  # noqa: F811
    sent = []
    answer_with(monkeypatch, rows_of(("tomato", "up", 20)), sent)
    here = {"X-Real-IP": "9.9.9.8"}
    foreign = [{"Sec-Fetch-Site": "cross-site"}, {"Origin": "https://elsewhere.example"}]
    for extra in foreign:
        refused = anon.post(SCAN, json={"data": png()}, headers={**here, **extra})
        assert refused.status_code == 403
    plain = anon.post(SCAN, content=json.dumps({"data": png()}), headers=here)
    assert plain.status_code == 415
    assert sent == []
    site = get_settings().frontend_url
    for extra in ({"Origin": site, "Sec-Fetch-Site": "same-origin"}, {}):
        assert anon.post(SCAN, json={"data": png()}, headers={**here, **extra}).status_code == 200
    assert len(sent) == 2


def test_a_bot_scan_is_not_held_to_the_site_checks(make_bot, stocked, monkeypatch):  # noqa: F811
    answer_with(monkeypatch, rows_of(("tomato", "up", 20)))
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    headers = {"Origin": "https://elsewhere.example", "Sec-Fetch-Site": "cross-site"}
    response = bot.client.post(
        SCAN, json={"data": png(), "ownerRef": "123"}, headers={**bot.headers, **headers}
    )
    assert response.status_code == 200, response.text
