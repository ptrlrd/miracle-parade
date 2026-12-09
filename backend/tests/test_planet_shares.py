import hashlib
import io
import logging
from datetime import UTC, datetime

import httpx
import pytest
from PIL import Image
from sqlalchemy import select

from app import storage
from app.config import get_settings
from app.models import PlanetShare, User
from app.services import notify, planet_shares

BASE = "/api/editor/planets"


def picture(kind="PNG", size=(64, 48), color=(40, 120, 200), **save):
    out = io.BytesIO()
    image = Image.new("RGB", size, color)
    if kind == "JPEG":
        exif = Image.Exif()
        exif[0x010F] = "SecretCamera"
        save = {"exif": exif, **save}
    image.save(out, kind, **save)
    return out.getvalue()


@pytest.fixture()
def stored(tmp_path, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "storage_backend", "local")
    monkeypatch.setattr(settings, "storage_local_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(planet_shares, "UPLOADS_PER_MINUTE", 100)
    return tmp_path / "uploads"


def share(who, data=None, **params):
    query = {"title": "Clover Hollow", "server": "europe", "note": "Koi pond by the gate", **params}
    return who.post(
        f"{BASE}/upload",
        params=query,
        content=picture() if data is None else data,
        headers={"content-type": "image/png"},
    )


def listed(client, **params):
    response = client.get(f"{BASE}/list", params=params)
    assert response.status_code == 200, response.text
    return response.json()["shares"]


def test_anonymous_can_browse_but_not_upload(anon, stored):
    assert listed(anon) == []
    assert (
        anon.post(
            f"{BASE}/upload", params={"title": "x", "server": "europe"}, content=picture()
        ).status_code
        == 401
    )
    assert anon.get(f"{BASE}/mine").status_code == 401
    assert anon.get(f"{BASE}/queue").status_code == 401


def test_an_upload_waits_for_approval_and_keeps_the_original_bytes(login, anon, db, stored):
    member, admin = login("member"), login("admin")
    data = picture("JPEG", size=(2000, 1000), quality=90)
    saved = share(member, data, title="  Clover   Hollow ")
    assert saved.status_code == 200, saved.text
    body = saved.json()["share"]
    assert (body["title"], body["status"], body["name"]) == ("Clover Hollow", "pending", "member")
    assert (body["width"], body["height"], body["format"], body["bytes"]) == (
        2000,
        1000,
        "jpg",
        len(data),
    )
    assert "uploader" not in body

    assert listed(anon) == []
    for path in ("", "/thumb", "/preview", "/original"):
        assert anon.get(f"{BASE}/{body['id']}{path}").status_code == 404
        assert login("editor").get(f"{BASE}/{body['id']}{path}").status_code == 404
    waiting = member.get(f"{BASE}/mine").json()
    assert [(entry["id"], entry["status"]) for entry in waiting["shares"]] == [
        (body["id"], "pending")
    ]
    assert waiting["max"] == 3 and waiting["available"] is True
    assert member.get(f"{BASE}/{body['id']}/thumb").status_code == 200
    assert member.get(f"{BASE}/{body['id']}/thumb").headers["cache-control"] == "private, no-store"
    assert [entry["id"] for entry in admin.get(f"{BASE}/queue").json()["shares"]] == [body["id"]]
    assert admin.get(f"{BASE}/queue").json()["shares"][0]["uploader"] == "member"

    approved = admin.post(f"{BASE}/{body['id']}/approve")
    assert approved.status_code == 200 and approved.json()["share"]["status"] == "approved"
    assert admin.get(f"{BASE}/queue").json()["shares"] == []
    public = listed(anon)
    assert [entry["id"] for entry in public] == [body["id"]]
    assert set(public[0]) == {
        "id",
        "title",
        "note",
        "server",
        "name",
        "sharedOn",
        "width",
        "height",
        "bytes",
        "format",
    }
    detail = anon.get(f"{BASE}/{body['id']}").json()
    assert detail["mine"] is False and detail["status"] == "approved"

    original = anon.get(f"{BASE}/{body['id']}/original")
    assert original.status_code == 200
    assert hashlib.sha256(original.content).hexdigest() == hashlib.sha256(data).hexdigest()
    assert original.headers["content-type"] == "application/octet-stream"
    assert (
        original.headers["content-disposition"]
        == f'attachment; filename="planet-{body["id"][:8]}.jpg"'
    )
    assert original.headers["x-content-type-options"] == "nosniff"

    preview = anon.get(f"{BASE}/{body['id']}/preview")
    thumb = anon.get(f"{BASE}/{body['id']}/thumb")
    assert preview.headers["content-type"] == "image/webp" == thumb.headers["content-type"]
    assert preview.headers["x-content-type-options"] == "nosniff"
    assert "public" in preview.headers["cache-control"]
    shown, small = Image.open(io.BytesIO(preview.content)), Image.open(io.BytesIO(thumb.content))
    assert shown.format == "WEBP" and shown.size == (1280, 640)
    assert small.format == "WEBP" and small.size == (400, 200)
    assert b"SecretCamera" in data
    assert b"SecretCamera" not in preview.content and b"SecretCamera" not in thumb.content
    assert not shown.getexif() and not small.getexif()
    assert anon.get(f"{BASE}/{body['id']}/gif").status_code == 422
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert str(user.id) not in anon.get(f"{BASE}/list").text


def test_every_allowed_format_is_decoded_and_others_are_refused(login, anon, stored):
    member = login("member")
    for kind, extension in (("PNG", "png"), ("JPEG", "jpg"), ("WEBP", "webp")):
        saved = share(member, picture(kind), title=f"Planet {kind}")
        assert saved.status_code == 200, saved.text
        assert saved.json()["share"]["format"] == extension
    other = login("editor")
    png = picture()
    for bad, part in (
        (b"", "Choose an image"),
        (b"not an image at all", "not an image"),
        (picture("GIF"), "PNG, JPEG or WebP"),
        (picture("BMP"), "PNG, JPEG or WebP"),
        (png[: len(png) // 2], "not an image"),
        (b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", "not an image"),
        (picture(size=(8, 8)), "too small or too large"),
        (picture(size=(9000, 16)), "too small or too large"),
    ):
        refused = share(other, bad)
        assert refused.status_code == 422, part
        assert part in refused.json()["detail"], refused.json()
    assert other.get(f"{BASE}/mine").json()["shares"] == []


def test_big_files_are_refused_before_decoding(login, stored, monkeypatch):
    monkeypatch.setattr(planet_shares, "MAX_BYTES", 2000)
    member = login("member")
    big = picture(size=(400, 400), color=(1, 2, 3)) + b"\0" * 3000
    refused = share(member, big)
    assert refused.status_code == 422 and "8 MB" in refused.json()["detail"]


@pytest.mark.parametrize(
    "params",
    [
        {"title": ""},
        {"title": "t" * 61},
        {"title": "see www.example.com"},
        {"note": "n" * 201},
        {"note": "add @mochi"},
        {"server": "moon"},
    ],
)
def test_bad_details_are_refused(login, anon, stored, params):
    response = share(login("member"), **params)
    assert response.status_code == 422, response.text
    assert not list(stored.rglob("*.*"))


def test_members_share_up_to_three_and_delete_their_own(login, anon, db, stored):
    member = login("member")
    ids = [share(member, title=f"Planet {at}").json()["share"]["id"] for at in range(3)]
    full = share(member, title="One more")
    assert full.status_code == 422 and "Delete one first" in full.json()["detail"]
    assert len(list(stored.rglob("*.*"))) == 9
    assert login("editor").post(f"{BASE}/{ids[0]}/delete").status_code == 404
    assert member.client.post(f"{BASE}/{ids[0]}/delete").status_code == 403
    assert member.post(f"{BASE}/{ids[0]}/delete").status_code == 200
    assert len(list(stored.rglob("*.*"))) == 6
    assert share(member, title="One more").status_code == 200
    assert len(db.scalars(select(PlanetShare)).all()) == 3


def test_anonymous_shares_hide_the_name_and_servers_filter(login, anon, stored):
    admin = login("admin")
    first = share(login("member"), anonymous="true").json()["share"]
    second = share(login("editor"), server="asia").json()["share"]
    assert first["name"] is None and first["anonymous"] is True
    for entry in (first, second):
        admin.post(f"{BASE}/{entry['id']}/approve")
    assert {entry["name"] for entry in listed(anon)} == {None, "editor"}
    assert [entry["id"] for entry in listed(anon, server="asia")] == [second["id"]]
    assert "member" not in anon.get(f"{BASE}/list").text
    assert anon.get(f"{BASE}/list", params={"server": "moon"}).status_code == 422


def test_only_admins_approve_and_remove(login, anon, make_bot, stored, caplog):
    member = login("member")
    waiting = share(member).json()["share"]
    for action in ("approve", "remove"):
        url = f"{BASE}/{waiting['id']}/{action}"
        assert anon.post(url).status_code == 401
        assert member.post(url).status_code == 403
        assert login("editor", f"ed-{action}").post(url).status_code == 403
        assert make_bot(name=f"bot-{action}", role="admin").post(url).status_code == 403
    assert login("editor", "queue").get(f"{BASE}/queue").status_code == 403
    admin = login("admin")
    with caplog.at_level(logging.WARNING, logger="miracleparade.planets"):
        assert admin.post(f"{BASE}/{waiting['id']}/remove").status_code == 200
    assert "removed by admin" in caplog.text
    assert not list(stored.rglob("*.*"))
    assert admin.post(f"{BASE}/{waiting['id']}/remove").status_code == 404
    assert member.get(f"{BASE}/mine").json()["shares"] == []


def test_uploads_are_announced_and_limited(login, stored, monkeypatch):
    sent = []
    monkeypatch.setattr(notify, "send", sent.append)
    monkeypatch.setattr(planet_shares, "UPLOADS_PER_MINUTE", 2)
    monkeypatch.setattr(planet_shares, "PER_MEMBER", 10)
    member = login("member")
    assert [share(member).status_code for _ in range(3)] == [200, 200, 429]
    assert len(sent) == 2
    assert "Planet share waiting for approval from member" in sent[0]["content"]
    assert "Clover Hollow" in sent[0]["content"] and "64x48 png" in sent[0]["content"]
    assert "http://frontend.test/account#admin" in sent[0]["content"]


def test_bots_cannot_upload(make_bot, stored):
    bot = make_bot(role="editor")
    refused = bot.post(
        f"{BASE}/upload", params={"title": "x", "server": "europe"}, content=picture()
    )
    assert refused.status_code == 403


def test_uploads_stay_off_in_production_without_object_storage(login, stored, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    member = login("member")
    refused = share(member)
    assert refused.status_code == 503 and "not set up" in refused.json()["detail"]
    assert member.get(f"{BASE}/mine").json()["available"] is False
    monkeypatch.setattr(settings, "storage_backend", "s3")
    assert storage.storage_available(settings) is False
    for name in ("endpoint", "bucket", "access_key_id", "secret_access_key"):
        monkeypatch.setattr(
            settings, f"storage_s3_{name}", "https://store.test" if name == "endpoint" else "x"
        )
    assert storage.storage_available(settings) is True


def test_local_storage_keeps_to_its_folder(tmp_path):
    store = storage.LocalStorage(tmp_path)
    store.put("planets/a/original.png", b"abc", "image/png")
    assert store.get("planets/a/original.png") == b"abc"
    store.delete("planets/a/original.png")
    store.delete("planets/a/original.png")
    with pytest.raises(storage.MissingObject):
        store.get("planets/a/original.png")
    for bad in ("../secrets", "/etc/passwd", "planets/../x", "Planets/A", "a//b", ""):
        with pytest.raises(storage.StorageError):
            store.put(bad, b"x", "image/png")


def test_s3_storage_signs_each_request():
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.method == "GET" and request.url.path.endswith("missing.webp"):
            return httpx.Response(404)
        if request.method == "GET":
            return httpx.Response(200, content=b"stored")
        return httpx.Response(200 if request.method == "PUT" else 204)

    store = storage.S3Storage(
        endpoint="https://account.store.test/",
        bucket="planets-bucket",
        access_key_id="AKIDEXAMPLE",
        secret_access_key="secret-key",
        client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    store.put("planets/a/thumb.webp", b"data", "image/webp")
    assert store.get("planets/a/thumb.webp") == b"stored"
    store.delete("planets/a/thumb.webp")
    with pytest.raises(storage.MissingObject):
        store.get("planets/a/missing.webp")
    put = seen[0]
    assert str(put.url) == "https://account.store.test/planets-bucket/planets/a/thumb.webp"
    assert put.content == b"data" and put.headers["content-type"] == "image/webp"
    assert put.headers["x-amz-content-sha256"] == hashlib.sha256(b"data").hexdigest()
    auth = put.headers["authorization"]
    assert auth.startswith("AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/")
    assert "/auto/s3/aws4_request" in auth
    assert "SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date" in auth
    assert "secret-key" not in auth
    assert [request.method for request in seen] == ["PUT", "GET", "DELETE", "GET"]

    moment = datetime(2026, 12, 9, 12, 0, 0, tzinfo=UTC)
    url = "https://account.store.test/planets-bucket/planets/a/thumb.webp"
    first = store.signed_headers("PUT", url, b"data", "image/webp", moment)
    assert first == store.signed_headers("PUT", url, b"data", "image/webp", moment)
    assert (
        first["authorization"]
        != store.signed_headers("PUT", url, b"other", "image/webp", moment)["authorization"]
    )
    assert first["x-amz-date"] == "20261209T120000Z"


def test_s3_storage_reports_failures():
    store = storage.S3Storage(
        endpoint="https://account.store.test",
        bucket="b",
        access_key_id="k",
        secret_access_key="s",
        client=httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(403))),
    )
    with pytest.raises(storage.StorageError):
        store.put("planets/a/thumb.webp", b"data", "image/webp")
    with pytest.raises(storage.StorageError):
        store.get("planets/a/thumb.webp")
    with pytest.raises(storage.StorageError):
        store.delete("planets/a/thumb.webp")
