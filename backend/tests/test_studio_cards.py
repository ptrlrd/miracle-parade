import io

import httpx
import pytest
from PIL import Image
from sqlalchemy import select

from app.config import get_settings
from app.models import StudioCard
from app.services import studio_cards, uploads

BASE = "/api/editor/studio-cards"
VECTORS = {
    "AQEAyJ0": {"ids": [], "colors": {}, "pose": None, "full": True},
    "AQED6AcAAkYm": {"ids": [1001, 1002, 1005], "colors": {}, "pose": None, "full": True},
    "AR8E9Jq9AcyQBumJBrygDAYLcGluay0yAAR3YXZlG7I": {
        "ids": [3100021, 3200450, 3300012, 3500777],
        "colors": {"skin": "3", "hair_color": "pink-2", "eye_color": "0"},
        "pose": "wave",
        "full": True,
    },
    "AQQBKRhp2w": {"ids": [42], "colors": {"hair_color": "12"}, "pose": None, "full": False},
    "AR0Hq9YDaQAAANcBX6oEDAhjaGVlci11cERl": {
        "ids": [60204, 60310, 60311, 60312, 60313, 60529, 60625],
        "colors": {"hair_color": "277", "eye_color": "6"},
        "pose": "cheer-up",
        "full": True,
    },
}
CODE = "AR0Hq9YDaQAAANcBX6oEDAhjaGVlci11cERl"


def picture(width=1200, height=630, kind="PNG") -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (200, 120, 160)).save(out, kind)
    return out.getvalue()


def upload(client, code=CODE, body=None, ip="10.0.0.1", kind="image/png"):
    return client.post(
        f"{BASE}/{code}",
        content=picture() if body is None else body,
        headers={"content-type": kind, "x-real-ip": ip},
    )


@pytest.fixture()
def storage(monkeypatch):
    settings = get_settings()
    for name, value in {
        "uploads_account_id": "acct",
        "uploads_key_id": "key",
        "uploads_secret": "secret",
        "uploads_bucket": "bucket",
        "uploads_public_url": "https://cdn.test/",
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
    return sent


def test_links_from_the_site_encoder_open_the_same_way():
    for code, look in VECTORS.items():
        assert studio_cards.open_look(code) == look


def test_damaged_or_foreign_links_are_refused():
    for code in VECTORS:
        for at in range(len(code)):
            for char in "AQ_":
                tampered = code[:at] + char + code[at + 1 :]
                if tampered != code:
                    assert studio_cards.open_look(tampered) is None, tampered
        assert studio_cards.open_look(code[:-1]) is None
        assert studio_cards.open_look(code + "A") is None
    assert studio_cards.open_look("AQEAyJ1") is None
    assert studio_cards.open_look("") is None
    assert studio_cards.open_look("AQEAyJ0=") is None
    assert studio_cards.open_look("A" * 600) is None


def test_crc_matches_the_site():
    assert studio_cards.crc16(b"123456789") == 0x29B1


def test_anyone_uploads_a_card_and_it_is_stored_as_webp(anon, db, storage):
    done = upload(anon)
    assert done.status_code == 200, done.text
    body = done.json()
    assert body["stored"] is True
    assert body["card"] == {
        "code": CODE,
        "url": f"https://cdn.test/icons/cards/studio/{CODE}.webp",
        "width": 1200,
        "height": 630,
    }
    assert len(storage) == 1
    put = storage[0]
    assert put.method == "PUT"
    assert put.url.path == f"/bucket/icons/cards/studio/{CODE}.webp"
    assert put.headers["cache-control"] == "public, max-age=31536000, immutable"
    stored = Image.open(io.BytesIO(put.content))
    assert (stored.format, stored.size) == ("WEBP", (1200, 630))
    assert "exif" not in stored.info
    row = db.scalars(select(StudioCard)).one()
    assert row.uploader_hash == studio_cards.uploader_hash("ip:10.0.0.1")
    assert "10.0.0.1" not in row.uploader_hash
    shown = anon.get(f"{BASE}/{CODE}")
    assert shown.status_code == 200
    assert shown.json()["card"]["url"].endswith(f"/{CODE}.webp")


def test_the_first_upload_wins(anon, storage):
    assert upload(anon).json()["stored"] is True
    again = upload(anon, body=picture(1210, 635, "JPEG"), ip="10.0.0.2")
    assert again.status_code == 200
    assert again.json()["stored"] is False
    assert len(storage) == 1


def test_codes_must_be_studio_links(anon, storage):
    assert upload(anon, code="AR0Hq9YDaQAAANcBX6oEDAhjaGVlci11cERm").status_code == 422
    assert upload(anon, code="hello").status_code == 422
    assert upload(anon, code="bad.code").status_code == 422
    assert anon.get(f"{BASE}/AR0Hq9YDaQAAANcBX6oEDAhjaGVlci11cERm").status_code == 404
    assert storage == []


def test_pictures_must_look_like_a_share_card(anon, storage):
    assert upload(anon, body=picture(1200, 900)).status_code == 422
    assert upload(anon, body=picture(300, 158)).status_code == 422
    assert upload(anon, body=b"not a picture at all").status_code == 422
    assert upload(anon, body=picture(kind="GIF"), kind="image/png").status_code == 422
    assert upload(anon, kind="text/plain").status_code == 415
    assert upload(anon, body=b"\0" * (studio_cards.MAX_BYTES + 1)).status_code == 413
    assert upload(anon, code="AQEAyJ0", body=picture(2400, 1260, "WEBP")).status_code == 200
    assert len(storage) == 1


def test_uploads_switched_off_answer_unavailable(anon, db):
    assert upload(anon).status_code == 503
    assert db.scalars(select(StudioCard)).all() == []
    assert anon.get(f"{BASE}/{CODE}").status_code == 404


def test_each_address_has_an_hourly_limit(anon, storage, monkeypatch):
    monkeypatch.setattr(studio_cards, "UPLOADS_PER_HOUR", 2)
    codes = list(VECTORS)
    assert upload(anon, code=codes[0]).status_code == 200
    assert upload(anon, code=codes[1]).status_code == 200
    assert upload(anon, code=codes[2]).status_code == 429
    assert upload(anon, code=codes[0]).status_code == 200
    assert upload(anon, code=codes[2], ip="10.0.0.9").status_code == 200


def test_admins_take_cards_down(anon, login, db, storage):
    assert upload(anon).status_code == 200
    url = f"{BASE}/{CODE}/remove"
    assert anon.post(url).status_code == 401
    assert login("member").post(url).status_code == 403
    assert login("editor").post(url).status_code == 403
    admin = login("admin")
    assert admin.client.post(url).status_code == 403
    done = admin.post(url)
    assert done.status_code == 200, done.text
    assert storage[-1].method == "DELETE"
    assert storage[-1].url.path == f"/bucket/icons/cards/studio/{CODE}.webp"
    assert db.get(StudioCard, CODE).removed is True
    assert anon.get(f"{BASE}/{CODE}").status_code == 404
    assert upload(anon, ip="10.0.0.5").status_code == 409
    assert admin.post(f"{BASE}/AQEAyJ0/remove").status_code == 404
