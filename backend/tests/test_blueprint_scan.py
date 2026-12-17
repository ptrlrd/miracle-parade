import json

import httpx
from starlette.requests import Request

from app.config import get_settings
from app.deps import client_address, rate_key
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


STUDIO_SCAN = "/api/editor/studio/scan"
OUTFIT_REPLY = {"screen": "list", "items": [{"name": "Moon Lamp", "qty": 1}]}
QUIET_REPLY = {"dressUp": True, "icon": 0, "tab": "", "name": ""}


def test_a_visitor_can_scan_an_outfit_but_not_a_blueprint(anon, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(OUTFIT_REPLY))
    response = anon.post(STUDIO_SCAN, json={"pictures": [png()], "locale": "eng"})
    assert response.status_code == 200, response.text
    assert response.json()["pictures"] == [{"kind": "other", "tab": None, "name": None}]
    assert anon.post(SCAN, json={"data": png(), "kind": "outfit"}).status_code in (401, 403)
    assert anon.post(SCAN, json={"data": png()}).status_code in (401, 403)
    assert (
        anon.post(STUDIO_SCAN, json={"pictures": [png()], "kind": "blueprint"}).status_code == 422
    )


def test_visitor_scans_are_limited_by_address(anon, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET_REPLY))
    here = {"X-Real-IP": "9.9.9.1"}
    for _ in range(3):
        assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 200
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429
    elsewhere = {"X-Real-IP": "9.9.9.2"}
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=elsewhere).status_code == 200


def test_visitor_scans_have_an_hourly_limit(anon, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET_REPLY))
    monkeypatch.setattr("app.routes.studio_scan.VISITOR_SCANS_PER_WINDOW", 100)
    here = {"X-Real-IP": "9.9.9.3"}
    for _ in range(10):
        assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 200
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429


def test_the_studio_scan_refuses_bots_and_keeps_member_limits(login, make_bot, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET_REPLY))
    assert make_bot().post(STUDIO_SCAN, json={"pictures": [png()]}).status_code == 403
    member = login("member")
    for _ in range(5):
        assert member.post(STUDIO_SCAN, json={"pictures": [png()]}).status_code == 200
    assert member.post(STUDIO_SCAN, json={"pictures": [png()]}).status_code == 429


def test_the_studio_scan_keeps_its_errors(anon, login, seeded, monkeypatch):
    monkeypatch.setattr(get_settings(), "ask_url", "")
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}).status_code == 503
    sent = []
    answer_with(monkeypatch, "not json at all", sent)
    bad = {"pictures": ["data:image/png;base64,???"]}
    assert login("member").post(STUDIO_SCAN, json=bad).status_code == 422
    assert sent == []
    empty = anon.post(STUDIO_SCAN, json={"pictures": [png()]})
    assert empty.status_code == 200
    assert empty.json()["items"] == []
    assert len(sent) == 2
    assert anon.post(STUDIO_SCAN, json={"pictures": ["x" * 1_100_000]}).status_code == 422


def test_a_refused_visitor_never_reaches_the_model(anon, seeded, monkeypatch):
    sent = []
    answer_with(monkeypatch, json.dumps(QUIET_REPLY), sent)
    here = {"X-Real-IP": "9.9.9.4"}
    for _ in range(3):
        assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 200
    assert len(sent) == 3
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429
    assert len(sent) == 3


def test_a_cross_site_page_cannot_spend_a_visitors_scans(anon, seeded, monkeypatch):
    sent = []
    answer_with(monkeypatch, json.dumps(QUIET_REPLY), sent)
    here = {"X-Real-IP": "9.9.9.5"}
    foreign = [
        {"Sec-Fetch-Site": "cross-site"},
        {"Origin": "https://elsewhere.example"},
        {"Origin": "https://elsewhere.example", "Sec-Fetch-Site": "same-origin"},
    ]
    for extra in foreign:
        refused = anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers={**here, **extra})
        assert refused.status_code == 403
    plain = anon.post(STUDIO_SCAN, content=json.dumps({"pictures": [png()]}), headers=here)
    assert plain.status_code == 415
    text = {**here, "Content-Type": "text/plain"}
    refused = anon.post(STUDIO_SCAN, content=json.dumps({"pictures": [png()]}), headers=text)
    assert refused.status_code in (415, 422)
    assert sent == []
    site = get_settings().frontend_url
    allowed = [{"Origin": site, "Sec-Fetch-Site": "same-origin"}, {"Origin": site + "/"}, {}]
    for extra in allowed:
        ok = anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers={**here, **extra})
        assert ok.status_code == 200, extra
    assert len(sent) == 3
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429


def test_visitors_in_one_ipv6_block_share_a_budget(anon, seeded, monkeypatch):
    sent = []
    answer_with(monkeypatch, json.dumps(QUIET_REPLY), sent)
    for tail in ("1", "2", "3"):
        headers = {"X-Real-IP": f"2001:db8:1:2::{tail}"}
        assert (
            anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=headers).status_code == 200
        )
    fourth = {"X-Real-IP": "2001:db8:1:2:aaaa:bbbb:cccc:dddd"}
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=fourth).status_code == 429
    other = {"X-Real-IP": "2001:db8:1:3::1"}
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=other).status_code == 200
    assert len(sent) == 4


def test_a_mapped_ipv4_address_counts_as_the_ipv4_address(anon, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET_REPLY))
    for form in ("9.9.9.6", "::ffff:9.9.9.6", "::ffff:9.9.9.6"):
        headers = {"X-Real-IP": form}
        assert (
            anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=headers).status_code == 200
        )
    mapped = {"X-Real-IP": "9.9.9.6"}
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=mapped).status_code == 429


def test_the_address_header_is_ignored_from_an_untrusted_peer(anon, seeded, monkeypatch):
    sent = []
    answer_with(monkeypatch, json.dumps(QUIET_REPLY), sent)
    monkeypatch.setattr(get_settings(), "trusted_proxy_hosts", "")
    for number in range(3):
        headers = {"X-Real-IP": f"9.8.7.{number}"}
        assert (
            anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=headers).status_code == 200
        )
    spoofed = {"X-Real-IP": "9.8.7.200"}
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=spoofed).status_code == 429
    assert len(sent) == 3


def request_from(peer, **headers):
    scope = {
        "type": "http",
        "headers": [(name.lower().encode(), value.encode()) for name, value in headers.items()],
        "client": (peer, 5000),
    }
    return Request(scope)


def test_the_header_is_trusted_from_loopback_and_private_peers_only():
    forwarded = {"X-Real-IP": "203.0.113.7"}
    for peer in ("127.0.0.1", "::1", "172.18.0.5", "10.1.2.3", "192.168.0.9", "::ffff:172.18.0.5"):
        assert client_address(request_from(peer, **forwarded)) == "203.0.113.7", peer
    for peer in ("8.8.4.4", "2606:4700::9", "testserver-host"):
        assert client_address(request_from(peer, **forwarded)) == rate_key(peer), peer
    assert client_address(request_from("172.18.0.5")) == "172.18.0.5"
    assert client_address(request_from("172.18.0.5", **{"X-Real-IP": "not an address"})) == (
        "not an address"
    )


def test_a_member_scan_needs_the_csrf_token(login, seeded, monkeypatch):
    sent = []
    answer_with(monkeypatch, json.dumps(QUIET_REPLY), sent)
    member = login("member")
    assert member.client.post(STUDIO_SCAN, json={"pictures": [png()]}).status_code == 403
    wrong = {"X-CSRF-Token": "wrong"}
    assert (
        member.client.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=wrong).status_code
        == 403
    )
    assert sent == []
    assert member.post(STUDIO_SCAN, json={"pictures": [png()]}).status_code == 200
