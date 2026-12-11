from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.models import AskStickerCount
from app.services import asklog

URL = "/api/editor/ask"


def send(who, sticker, lang="eng"):
    return who.post(f"{URL}/sticker", json={"sticker": sticker, "lang": lang})


def stored(db):
    db.expire_all()
    rows = db.scalars(select(AskStickerCount)).all()
    return {(row.day, row.sticker): row.count for row in rows}


def test_anyone_sends_a_sticker_and_it_is_counted_per_day(anon, login, db):
    assert send(anon, "hi").json() == {"counted": True}
    assert send(anon, "hi", "jpn").status_code == 200
    assert send(anon, "clap").status_code == 200
    assert send(login("member"), "hi").status_code == 200
    today = datetime.now(UTC).date()
    assert stored(db) == {(today, "hi"): 3, (today, "clap"): 1}
    asklog.count_sticker(db, "hi", now=datetime.now(UTC) - timedelta(days=1))
    db.commit()
    assert stored(db)[(today - timedelta(days=1), "hi")] == 1
    assert stored(db)[(today, "hi")] == 3


def test_unknown_stickers_are_refused(anon, db):
    assert send(anon, "wave").status_code == 422
    assert send(anon, "").status_code == 422
    assert anon.post(f"{URL}/sticker", json={}).status_code == 422
    assert anon.post(f"{URL}/sticker", json={"sticker": "hi", "who": "me"}).status_code == 422
    assert stored(db) == {}


def test_signed_in_stickers_need_the_csrf_token(login):
    member = login("member")
    assert member.client.post(f"{URL}/sticker", json={"sticker": "hi"}).status_code == 403


def test_stickers_are_rate_limited(anon, monkeypatch):
    monkeypatch.setattr(asklog, "STICKERS_PER_MINUTE", 2)
    assert send(anon, "hi").status_code == 200
    assert send(anon, "smile").status_code == 200
    limited = send(anon, "clap")
    assert limited.status_code == 429 and limited.headers["retry-after"]


def test_admins_see_stickers_sent_by_period(anon, login, db):
    today = datetime.now(UTC).date()
    for days_ago, sticker, count in (
        (0, "hi", 2),
        (0, "clap", 1),
        (3, "hi", 4),
        (20, "cool", 5),
        (100, "think", 7),
    ):
        db.add(AskStickerCount(day=today - timedelta(days=days_ago), sticker=sticker, count=count))
    db.commit()
    admin = login("admin", "boss")

    def counts(days=None):
        params = {} if days is None else {"days": days}
        found = admin.get(f"{URL}/log/stickers", params=params)
        assert found.status_code == 200, found.text
        body = found.json()
        assert [row["sticker"] for row in body["bySticker"]] == list(asklog.STICKERS)
        sent = {row["sticker"]: row["count"] for row in body["bySticker"] if row["count"]}
        return body["total"], sent

    assert counts(1) == (3, {"hi": 2, "clap": 1})
    assert counts(7) == (7, {"hi": 6, "clap": 1})
    assert counts(30) == (12, {"hi": 6, "clap": 1, "cool": 5})
    assert counts(0) == (19, {"hi": 6, "clap": 1, "cool": 5, "think": 7})
    assert counts() == counts(0)
    assert admin.get(f"{URL}/log/stickers", params={"days": 3}).status_code == 422


def test_only_admins_read_stickers_sent(anon, login, make_bot):
    path = f"{URL}/log/stickers"
    assert anon.get(path).status_code == 401
    assert login("member").get(path).status_code == 403
    assert login("editor").get(path).status_code == 403
    assert make_bot(role="admin").get(path).status_code == 403
