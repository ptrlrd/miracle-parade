import json

import pytest

PLANET = "/api/auth/planet"


@pytest.mark.parametrize(
    "body",
    [
        {"name": "Aster\x00"},
        {"daily": {"day": "", "done": ["koi", "\x00"], "custom": []}},
        {"daily": {"day": "", "done": [], "custom": ["Feed \x00 the koi"]}},
        {"name": "Aster", "\x00": 1},
    ],
)
def test_a_nul_anywhere_in_a_json_body_is_refused_and_nothing_is_saved(login, body):
    member = login("member")
    assert member.post(PLANET, json={"name": "Before"}).status_code == 200
    refused = member.post(PLANET, json=body)
    assert refused.status_code == 400
    assert refused.json() == {"detail": "The request body holds a null character (U+0000)."}
    assert member.get(PLANET).json()["name"] == "Before"


@pytest.mark.parametrize("encoding", ["utf-8", "utf-16", "utf-32"])
@pytest.mark.parametrize(
    "kind", ["application/json", "Application/JSON; charset=x", "application/x+json", None]
)
def test_a_nul_is_found_in_every_form_the_server_reads_as_json(login, encoding, kind):
    member = login("member")
    headers = {"content-type": kind} if kind else {}
    raw = json.dumps({"name": "Aster\x00"}).encode(encoding)
    answer = member.post(PLANET, content=raw, headers=headers)
    assert answer.status_code == 400


def test_other_routes_refuse_a_nul_too(anon, login):
    assert anon.post("/api/editor/uninstall-feedback", json={"note": "a\x00"}).status_code == 400
    found = {"add": {"\x00": "critter"}}
    assert login("member").post(f"{PLANET}/found", json=found).status_code == 400


@pytest.mark.parametrize(
    "name",
    ["星のパレード", "Звезда", "café", "👩\u200d🚀", "a\u0301", "\\u0000", "\\\\u0000", "u0000"],
)
def test_ordinary_text_in_a_json_body_is_saved_as_typed(login, name):
    member = login("member")
    for encoding in ("utf-8", "utf-16"):
        raw = json.dumps({"name": name}).encode(encoding)
        saved = member.post(PLANET, content=raw, headers={"content-type": "application/json"})
        assert saved.status_code == 200, saved.text
        assert member.get(PLANET).json()["name"] == name


def test_a_nul_is_refused_however_deep_or_broken_the_json_is(login):
    member = login("member")
    headers = {"content-type": "application/json"}
    refusal = {"detail": "The request body holds a null character (U+0000)."}
    deep = b"[" * 200_000 + b'"\\u0000"' + b"]" * 200_000
    slashes = b'{"name": "' + b"\\\\" * 100_000 + b'\\u0000"}'
    for body in (deep, slashes, b'{"name": "\\u0000"'):
        answer = member.post(PLANET, content=body, headers=headers)
        assert answer.status_code == 400
        assert answer.json() == refusal


def test_broken_or_very_deep_json_without_a_nul_is_answered_by_the_route(login):
    member = login("member")
    headers = {"content-type": "application/json"}
    assert member.post(PLANET, content=b'{"name": "\x00"}', headers=headers).status_code == 422
    assert member.post(PLANET, content=b'{"name": "a"', headers=headers).status_code == 422
    deep = b"[" * 200_000 + b"]" * 200_000
    answer = member.post(PLANET, content=deep, headers=headers)
    assert answer.status_code == 400 and "null character" not in answer.text
