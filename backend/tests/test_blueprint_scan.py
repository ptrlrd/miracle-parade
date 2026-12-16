import json

import httpx

from app.config import get_settings
from app.services import blueprint_scan
from tests.test_blueprints import BASE, LAMP, png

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
    monkeypatch.setattr(blueprint_scan.httpx, "post", post)


def test_a_piece_list_is_read_and_matched(login, seeded, monkeypatch):
    sent = []
    reply = {
        "screen": "list",
        "items": [
            {"name": "Moon Lamp", "qty": 2},
            {"name": "moon  lamp", "qty": 1},
            {"name": "Moon Lmap", "qty": 1},
            {"name": "Unicorn statue", "qty": 3},
        ],
    }
    answer_with(monkeypatch, "Here you go:\n```json\n" + json.dumps(reply) + "\n```", sent)
    response = login("member").post(SCAN, json={"data": png(), "locale": "eng"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["screen"] == "list"
    assert body["pieces"] == [{"ref": LAMP, "qty": 4, "sure": False}]
    assert body["unmatched"] == ["Unicorn statue"]
    message = sent[0]["messages"]
    assert message[1]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
    assert "Moon Lamp" in message[0]["content"]


def test_scans_need_a_person_a_picture_and_the_helper(login, anon, make_bot, seeded, monkeypatch):
    assert anon.post(SCAN, json={"data": png()}).status_code in (401, 403)
    monkeypatch.setattr(get_settings(), "ask_url", "")
    assert login("member").post(SCAN, json={"data": png()}).status_code == 503
    answer_with(monkeypatch, "not json at all")
    member = login("member", "other")
    assert member.post(SCAN, json={"data": "data:image/png;base64,???"}).status_code == 422
    empty = member.post(SCAN, json={"data": png()}).json()
    assert empty == {"screen": "scene", "pieces": [], "unmatched": []}
