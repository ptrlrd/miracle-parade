import base64
import io
import logging

import httpx
import pytest
from PIL import Image
from sqlalchemy import select

from app.config import get_settings
from app.models import Blueprint, User
from app.services import blueprints, uploads

BASE = "/api/editor/blueprints"
LAMP = "furniture.moon-lamp"
GARDEN, LANDSCAPING, STUDY = 1013, 1014, 106
ROMANTIC, FRESH = 1, 17
POND = {
    "server": "europe",
    "title": "Waterfall sanctuary",
    "code": "BP-7Q2K-99",
    "placeTags": [LANDSCAPING],
    "styleTags": [FRESH],
    "pieces": [{"ref": LAMP, "qty": 9}],
}
PUBLIC_FIELDS = {
    "id",
    "kind",
    "look",
    "lookCard",
    "server",
    "title",
    "code",
    "note",
    "creator",
    "placeTags",
    "styleTags",
    "pieces",
    "pieceCount",
    "image",
    "images",
    "by",
    "remixOf",
    "comments",
    "likes",
    "sharedOn",
}


def share(who, blueprint=POND, **changes):
    return who.post(BASE, json={**blueprint, **changes})


def listed(client, **params):
    response = client.get(f"{BASE}/list", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def png(width=40, height=30) -> str:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (120, 200, 160)).save(out, "PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


def test_anyone_reads_and_members_share(login, anon, seeded):
    assert listed(anon)["items"] == []
    assert share(anon).status_code == 401
    member = login("member")
    saved = share(member, title="  Waterfall   sanctuary ", creator="marimi")
    assert saved.status_code == 200, saved.text
    blueprint = saved.json()["blueprint"]
    assert (blueprint["title"], blueprint["creator"], blueprint["pieceCount"]) == (
        "Waterfall sanctuary",
        "marimi",
        9,
    )
    assert blueprint["hidden"] is False and blueprint["image"] is None
    body = listed(anon)
    assert [item["id"] for item in body["items"]] == [blueprint["id"]]
    assert set(body["items"][0]) == PUBLIC_FIELDS
    assert body["total"] == 1 and body["facets"]["places"] == {str(LANDSCAPING): 1}
    detail = anon.get(f"{BASE}/{blueprint['id']}").json()["blueprint"]
    assert detail["pieces"] == [{"ref": LAMP, "qty": 9}]


def test_the_owner_never_shows_on_the_public_side(login, anon, db, seeded):
    member = login("member")
    share(member)
    user = db.scalars(select(User).where(User.username == "member")).one()
    text = anon.get(f"{BASE}/list").text
    assert str(user.id) not in text and "id-member" not in text


@pytest.mark.parametrize(
    "changes",
    [
        {"server": ""},
        {"server": "moon"},
        {"title": ""},
        {"title": "t" * 61},
        {"title": "see www.example.com"},
        {"code": "abc"},
        {"code": "AB CD"},
        {"placeTags": []},
        {"placeTags": [ROMANTIC]},
        {"placeTags": [GARDEN, LANDSCAPING, STUDY]},
        {"placeTags": [20]},
        {"styleTags": [GARDEN]},
        {"pieces": [{"ref": "furniture.nebula-throne", "qty": 1}]},
        {"pieces": [{"ref": "furniture.unknown", "qty": 1}]},
        {"pieces": [{"ref": "neighbor.mochi", "qty": 1}]},
        {"pieces": [{"ref": LAMP, "qty": 0}]},
        {"pieces": [{"ref": LAMP, "qty": 1000}]},
        {"creator": "c" * 31},
        {"extra": "field"},
    ],
)
def test_bad_blueprints_are_refused(login, anon, seeded, changes):
    response = share(login("member"), **changes)
    assert response.status_code == 422, (changes, response.text)
    assert listed(anon)["items"] == []


def test_repeated_pieces_are_added_up(login, seeded):
    saved = share(
        login("member"), pieces=[{"ref": LAMP, "qty": 2}, {"ref": LAMP, "qty": 3}]
    ).json()["blueprint"]
    assert (saved["pieces"], saved["pieceCount"]) == ([{"ref": LAMP, "qty": 5}], 5)


def test_filters_and_sorting(login, anon, seeded):
    member = login("member")
    small = share(member, title="Small", pieces=[{"ref": LAMP, "qty": 3}]).json()["blueprint"]
    big = share(
        member,
        title="Big",
        server="asia",
        placeTags=[GARDEN],
        styleTags=[ROMANTIC],
        pieces=[{"ref": LAMP, "qty": 40}],
    ).json()["blueprint"]
    plain = share(member, title="Plain", pieces=[]).json()["blueprint"]
    ids = lambda **params: [item["id"] for item in listed(anon, **params)["items"]]  # noqa: E731
    assert ids(sort="new") == [plain["id"], big["id"], small["id"]]
    assert ids(server="asia") == [big["id"]]
    assert ids(place=GARDEN) == [big["id"]]
    assert ids(style=FRESH, sort="new") == [plain["id"], small["id"]]
    assert set(ids(piece=LAMP)) == {small["id"], big["id"]}
    assert ids(size="large") == [big["id"]]
    assert set(ids(size="small")) == {small["id"], plain["id"]}
    assert listed(anon)["facets"]["sizes"] == {"small": 2, "medium": 0, "large": 1}
    assert anon.get(f"{BASE}/list", params={"sort": "random"}).status_code == 422
    using = anon.get(f"{BASE}/using/{LAMP}").json()["blueprints"]
    assert {item["id"] for item in using} == {small["id"], big["id"]}


def test_likes_count_once_and_rank_the_list(login, anon, seeded):
    first = share(login("member"), title="First").json()["blueprint"]
    second = share(login("member", "second"), title="Second").json()["blueprint"]
    fan = login("editor")
    url = f"{BASE}/{first['id']}/like"
    assert fan.post(url, json={"liked": True}).json() == {"likes": 1, "liked": True}
    assert fan.post(url, json={"liked": True}).json()["likes"] == 1
    assert [item["id"] for item in listed(anon)["items"]] == [first["id"], second["id"]]
    assert fan.get(f"{BASE}/mine").json()["liked"] == [first["id"]]
    assert fan.post(url, json={"liked": False}).json()["likes"] == 0
    assert anon.post(url, json={"liked": True}).status_code == 401


def test_reports_hide_a_blueprint(login, anon, seeded, monkeypatch, caplog):
    monkeypatch.setattr(blueprints, "HIDE_AT_REPORTS", 2)
    owner = login("member")
    shared = share(owner).json()["blueprint"]
    url = f"{BASE}/{shared['id']}/report"
    assert owner.post(url).status_code == 422
    assert login("editor").post(url).status_code == 200
    assert login("editor").post(url).status_code == 200
    assert listed(anon)["total"] == 1
    with caplog.at_level(logging.WARNING, logger="miracleparade.blueprints"):
        assert login("admin").post(url).status_code == 200
    assert "hidden after 2 reports" in caplog.text
    assert listed(anon)["total"] == 0
    assert anon.get(f"{BASE}/{shared['id']}").status_code == 404
    assert owner.get(f"{BASE}/mine").json()["blueprints"][0]["hidden"] is True


def test_owners_edit_and_delete_only_their_own(login, anon, seeded):
    owner = login("member")
    shared = share(owner).json()["blueprint"]
    other = login("editor")
    url = f"{BASE}/{shared['id']}"
    assert other.post(url, json={**POND, "title": "Mine now"}).status_code == 404
    edited = owner.post(url, json={**POND, "title": "Renamed"})
    assert edited.status_code == 200 and edited.json()["blueprint"]["title"] == "Renamed"
    assert other.post(f"{url}/delete").status_code == 404
    assert owner.post(f"{url}/delete").json() == {"deleted": shared["id"]}
    assert listed(anon)["items"] == []


def test_admins_remove_blueprints(login, anon, make_bot, seeded):
    shared = share(login("member")).json()["blueprint"]
    url = f"{BASE}/{shared['id']}/remove"
    assert login("editor").post(url).status_code == 403
    assert make_bot(role="admin").post(url).status_code == 403
    assert login("admin").post(url).json() == {"removed": shared["id"]}
    assert listed(anon)["items"] == []


def test_bots_and_missing_csrf_cannot_share(login, make_bot, seeded):
    assert make_bot(role="editor").post(BASE, json=POND).status_code == 403
    assert login("member").client.post(BASE, json=POND).status_code == 403


def test_each_account_has_a_limit(login, seeded, monkeypatch):
    monkeypatch.setattr(blueprints, "OWN_MAX", 1)
    member = login("member")
    assert share(member).status_code == 200
    assert share(member).status_code == 422


def test_pictures_need_uploads_switched_on(login, seeded):
    member = login("member")
    shared = share(member).json()["blueprint"]
    response = member.post(f"{BASE}/{shared['id']}/image", json={"data": png()})
    assert response.status_code == 503


def test_pictures_are_resized_and_stored(login, anon, seeded, monkeypatch, db):
    settings = get_settings()
    for name, value in {
        "uploads_account_id": "acct",
        "uploads_key_id": "key",
        "uploads_secret": "secret",
        "uploads_bucket": "bucket",
        "uploads_public_url": "https://uploads.test/",
    }.items():
        monkeypatch.setattr(settings, name, value)
    sent: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        sent.append(request)
        return httpx.Response(200)

    real = httpx.Client
    monkeypatch.setattr(
        uploads.httpx, "Client", lambda **kw: real(transport=httpx.MockTransport(answer))
    )
    member = login("member")
    shared = share(member).json()["blueprint"]
    url = f"{BASE}/{shared['id']}/image"
    stored = member.post(url, json={"data": png(3200, 1800)})
    assert stored.status_code == 200, stored.text
    image = stored.json()["blueprint"]["image"]
    assert image["large"].startswith(f"https://uploads.test/blueprints/{shared['id']}/")
    assert image["small"].endswith("-640.webp")
    assert len(sent) == 2
    assert all(request.method == "PUT" for request in sent)
    assert all(
        "AWS4-HMAC-SHA256 Credential=key/" in request.headers["authorization"] for request in sent
    )
    assert sent[0].url.host == "acct.r2.cloudflarestorage.com"
    large = Image.open(io.BytesIO(sent[0].content))
    assert (large.format, large.size) == ("WEBP", (1600, 900))
    assert Image.open(io.BytesIO(sent[1].content)).size == (640, 360)
    assert member.post(url, json={"data": "data:image/png;base64,not-base64!"}).status_code == 422
    text = base64.b64encode(b"just some text").decode()
    assert member.post(url, json={"data": text}).status_code == 422
    assert login("editor").post(url, json={"data": png()}).status_code == 404
    assert db.scalars(select(Blueprint)).one().image.startswith("blueprints/")
    second = member.post(url, json={"data": png(800, 500)}).json()["blueprint"]
    assert len(second["images"]) == 2 and second["image"] == second["images"][0]
    order = member.post(f"{BASE}/{shared['id']}/images", json={"order": [1]})
    assert order.status_code == 200, order.text
    arranged = order.json()["blueprint"]
    assert [each["large"] for each in arranged["images"]] == [second["images"][1]["large"]]
    assert member.post(f"{BASE}/{shared['id']}/images", json={"order": [3]}).status_code == 422
    monkeypatch.setattr(blueprints, "IMAGES_MAX", 1)
    assert member.post(url, json={"data": png(300, 200)}).status_code == 422


def test_reads_through_nginx_are_limited_and_internal_reads_are_not(anon, seeded, monkeypatch):
    monkeypatch.setattr(get_settings(), "read_rate_limit_per_minute", 2)
    visitor = {"x-real-ip": "203.0.113.9"}
    codes = [anon.get(f"{BASE}/list", headers=visitor).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    assert all(anon.get(f"{BASE}/list").status_code == 200 for _ in range(4))
