import json
from datetime import UTC, datetime

import httpx
import pytest

from app.config import get_settings
from app.models import StudioCard
from app.services import blueprint_scan
from app.services.importer import import_data
from tests.test_blueprint_social import profile
from tests.test_blueprints import BASE, LAMP, POND, listed, png, share

HAT, SCARF = "clothing.straw-hat", "clothing.cloud-scarf"
LOOK = "AREHwNgDAAAAANsHAwpnbG92ZS1wb3NlGXg"
OUTFIT = {"kind": "outfit", "title": "Beach day", "pieces": [{"ref": HAT, "qty": 1}]}


def worn(key, name):
    return {
        "key": key,
        "kind": "clothing",
        "visibility": "public",
        "slug": key.split(".")[1],
        "name": {"eng": name},
        "description": {"eng": f"{name}."},
        "game": {"category": "hat"},
    }


@pytest.fixture
def wardrobe(db, seeded):
    import_data(
        db,
        {
            "format": 1,
            "entities": [worn(HAT, "Straw Hat"), worn(SCARF, "Cloud Scarf")],
            "datasets": {},
        },
    )
    db.commit()


def post(who, **changes):
    return who.post(BASE, json={**OUTFIT, **changes})


def test_outfits_are_shared_and_listed_apart_from_blueprints(login, anon, wardrobe):
    member = login("member")
    saved = post(
        member, look=LOOK, note="Sunny", pieces=[{"ref": HAT, "qty": 5}, {"ref": HAT, "qty": 2}]
    )
    assert saved.status_code == 200, saved.text
    outfit = saved.json()["blueprint"]
    assert (outfit["kind"], outfit["look"], outfit["code"], outfit["server"]) == (
        "outfit",
        LOOK,
        "",
        "",
    )
    assert outfit["pieces"] == [{"ref": HAT, "qty": 1}] and outfit["pieceCount"] == 1
    blueprint = share(member).json()["blueprint"]
    assert blueprint["kind"] == "blueprint" and blueprint["look"] == ""
    assert [item["id"] for item in listed(anon)["items"]] == [blueprint["id"]]
    assert [item["id"] for item in listed(anon, kind="outfit")["items"]] == [outfit["id"]]
    assert [item["id"] for item in anon.get(f"{BASE}/picks").json()["blueprints"]] == [
        blueprint["id"]
    ]
    picks = anon.get(f"{BASE}/picks", params={"kind": "outfit"}).json()["blueprints"]
    assert [item["id"] for item in picks] == [outfit["id"]]
    assert listed(anon)["facets"]["sizes"]["small"] == 1
    detail = anon.get(f"{BASE}/{outfit['id']}").json()["blueprint"]
    assert detail["kind"] == "outfit" and detail["note"] == "Sunny"
    kinds = sorted(each["kind"] for each in member.get(f"{BASE}/mine").json()["blueprints"])
    assert kinds == ["blueprint", "outfit"]
    assert anon.get(f"{BASE}/using/{HAT}").json()["blueprints"] == []


@pytest.mark.parametrize(
    "changes",
    [
        {"title": ""},
        {"pieces": [], "look": ""},
        {"pieces": [{"ref": LAMP, "qty": 1}]},
        {"pieces": [{"ref": "clothing.unknown", "qty": 1}]},
        {"code": "BP-7Q2K-99"},
        {"placeTags": [1014]},
        {"server": "moon"},
        {"look": "bad look!"},
        {"look": "short"},
        {"kind": "story"},
    ],
)
def test_bad_outfits_are_refused(login, anon, wardrobe, changes):
    response = post(login("member"), **changes)
    assert response.status_code == 422, (changes, response.text)
    assert listed(anon, kind="outfit")["items"] == []


def test_a_look_alone_is_enough_and_blueprints_take_no_look(login, wardrobe):
    member = login("member")
    assert post(member, pieces=[], look=LOOK).status_code == 200
    assert share(member, look=LOOK).status_code == 422


def test_a_look_with_a_share_card_shows_it_until_a_screenshot_is_added(login, anon, db, wardrobe):
    member = login("member")
    outfit = post(member, pieces=[], look=LOOK).json()["blueprint"]
    assert outfit["lookCard"] is None
    db.add(
        StudioCard(
            code=LOOK,
            key=f"studio/{LOOK}.webp",
            uploader_hash="h",
            created_at=datetime.now(UTC),
        )
    )
    db.commit()
    shown = anon.get(f"{BASE}/{outfit['id']}").json()["blueprint"]
    assert shown["lookCard"].endswith(f"/studio/{LOOK}.webp")
    assert listed(anon, kind="outfit")["items"][0]["lookCard"] == shown["lookCard"]
    db.get(StudioCard, LOOK).removed = True
    db.commit()
    assert anon.get(f"{BASE}/{outfit['id']}").json()["blueprint"]["lookCard"] is None


def test_a_post_keeps_its_kind_and_remixes_stay_in_kind(login, wardrobe):
    member = login("member")
    outfit = post(member).json()["blueprint"]
    blueprint = share(member).json()["blueprint"]
    renamed = member.post(
        f"{BASE}/{outfit['id']}",
        json={"title": "Beach night", "pieces": [{"ref": SCARF, "qty": 1}]},
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["blueprint"]["kind"] == "outfit"
    assert member.post(f"{BASE}/{outfit['id']}", json={**POND}).status_code == 422
    turned = member.post(f"{BASE}/{blueprint['id']}", json={**OUTFIT})
    assert turned.status_code == 422
    other = login("member", "other")
    assert post(other, remixOf=blueprint["id"]).status_code == 422
    assert share(other, remixOf=outfit["id"]).status_code == 422
    remix = post(other, title="Beach day two", remixOf=outfit["id"])
    assert remix.status_code == 200, remix.text


def test_outfits_take_likes_comments_saves_and_follows(login, anon, wardrobe):
    maker, fan = login("member", "maker"), login("member", "fan")
    profile(maker, "maker")
    profile(fan, "fan")
    fan.post(f"{BASE}/creators/maker/follow", json={"following": True})
    outfit = post(maker).json()["blueprint"]
    share(maker)
    liked = fan.post(f"{BASE}/{outfit['id']}/like", json={"liked": True})
    assert liked.json() == {"likes": 1, "liked": True}
    said = fan.post(f"{BASE}/{outfit['id']}/comments", json={"body": "Love the hat"})
    assert said.status_code == 200, said.text
    kept = fan.post(f"{BASE}/collect", json={"blueprintId": outfit["id"], "keep": True})
    assert kept.status_code == 200, kept.text
    assert listed(anon, kind="outfit")["items"][0]["comments"] == 1
    feed = fan.get(f"{BASE}/feed").json()["items"]
    assert sorted(item["kind"] for item in feed) == ["blueprint", "outfit"]
    page = anon.get(f"{BASE}/creators/maker").json()
    assert (page["blueprints"], page["outfits"]) == (1, 1)
    assert listed(anon, creator="maker", kind="outfit")["total"] == 1
    assert fan.post(f"{BASE}/{outfit['id']}/report").status_code == 200


def test_an_outfit_scan_reads_clothing_only(login, wardrobe, monkeypatch):
    sent = []
    reply = {
        "screen": "scene",
        "items": [{"name": "Straw Hat", "qty": 3}, {"name": "Moon Lamp", "qty": 1}],
    }

    def answer(url, **sent_request):
        sent.append(sent_request["json"])
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": json.dumps(reply)}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/v1/chat/completions")
    monkeypatch.setattr(blueprint_scan.httpx, "post", answer)
    response = login("member").post(f"{BASE}/scan", json={"data": png(), "kind": "outfit"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["pieces"] == [{"ref": HAT, "qty": 1, "sure": True}]
    assert body["unmatched"] == ["Moon Lamp"]
    system = sent[0]["messages"][0]["content"]
    assert "Straw Hat" in system and "Moon Lamp" not in system and "clothing" in system
