# ruff: noqa: F811
import io
import json
import threading
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi import HTTPException
from PIL import Image
from sqlalchemy import func, select, text

from app.deps import RateLimiter
from app.models import AnonymousPassport, AnonymousPassportReport, User
from app.services import anonymous_passport, market, studio_look, uid_import, uploads
from tests.test_anonymous_passport import (  # noqa: F401
    ANON,
    PLAYER,
    card,
    keep,
    make,
    passport_card,
)
from tests.test_market import BASE, TOKEN, open_market, post, stocked  # noqa: F401
from tests.test_market_passport import CROPS, neighbors  # noqa: F401
from tests.test_passport_photo import portrait, storage, upload  # noqa: F401
from tests.test_uid_import import (  # noqa: F401
    Upstream,
    player,
    switched_on,
)
from tests.test_uid_import import market as uid_market  # noqa: F401

ADMIN = f"{BASE}/anonymous-passports"
MANIFEST = json.loads((Path(__file__).parent / "fixtures" / "look_cases.json").read_text())[
    "manifest"
]


@pytest.fixture
def studio(monkeypatch):
    parsed = studio_look.read_manifest(MANIFEST)
    monkeypatch.setattr(studio_look, "manifest", lambda: parsed)
    return parsed


def public_of(who, token):
    return keep(who, token).json()["passport"]["token"]


def test_no_route_takes_a_visitor_picture_any_more(anon, neighbors, storage):
    token = make(anon).json()["token"]
    for path in ("photo", "photo/remove"):
        sent = anon.post(f"{ANON}/{path}", json={"data": portrait()}, headers={TOKEN: token})
        assert sent.status_code in (404, 405)
    assert storage == []
    state = keep(anon, token).json()["passport"]
    assert "photo" not in state and "photosAvailable" not in state


def test_the_card_never_serves_a_stored_visitor_picture(anon, db, neighbors):
    token = make(anon).json()["token"]
    row = db.scalars(select(AnonymousPassport)).one()
    row.photo = "anon-passport/legacy/abc"
    row.recipe = {"v": 1}
    db.commit()
    shown = card(anon, row.public_token)
    assert shown["photo"] == ""
    assert shown["kind"] == "passport" and shown["favorite"]["id"] == "neighbor.yuzu"
    assert "photo" not in keep(anon, token).json()["passport"]


def test_the_cleanup_deletes_stored_pictures_and_is_idempotent(anon, db, neighbors, storage):
    make(anon)
    row = db.scalars(select(AnonymousPassport)).one()
    row.photo = "anon-passport/legacy/abc"
    row.recipe = {"v": 1}
    db.commit()
    assert anonymous_passport.clear_stored_photos(db) == 1
    db.commit()
    assert [request.method for request in storage] == ["DELETE"]
    assert storage[0].url.path.endswith("/anon-passport/legacy/abc.jpg")
    assert db.scalars(select(AnonymousPassport)).one().photo == ""
    assert db.scalar(text("select recipe is null from anonymous_passports")) is True
    assert anonymous_passport.clear_stored_photos(db) == 0
    assert len(storage) == 1


def test_a_failed_delete_keeps_the_picture_listed_for_the_next_run(
    anon, db, neighbors, monkeypatch
):
    make(anon)
    row = db.scalars(select(AnonymousPassport)).one()
    row.photo = "anon-passport/legacy/abc"
    db.commit()

    def refuse(key, **kw):
        raise uploads.UploadsOff("no")

    monkeypatch.setattr(uploads, "delete_object", refuse)
    assert anonymous_passport.clear_stored_photos(db) == 0
    assert db.scalars(select(AnonymousPassport)).one().photo != ""


def test_the_imported_outfit_is_stored_checked_and_filled_with_the_starter(
    anon, db, neighbors, studio
):
    body = {
        "pieces": {"hat": 10, "top": 20, "nothing": 999999, "bottom": 424242},
        "skin": "2",
        "hair_color": "ff00ff",
    }
    made = make(anon, look=body)
    assert made.status_code == 200, made.text
    look = made.json()["passport"]["look"]
    assert look["pieces"]["hat"] == 10 and look["pieces"]["top"] == 20
    assert "nothing" not in look["pieces"]
    assert look["skin"] == "2" and look["hair_color"] == "ff00ff"
    assert set(look["pieces"]) <= {slot for slot, _ in studio.slots}
    stored = db.scalars(select(AnonymousPassport)).one().look
    assert stored == look
    assert "look" not in card(anon, made.json()["passport"]["token"])


def test_a_look_with_no_known_piece_or_skin_is_not_stored(anon, db, neighbors, studio):
    made = make(anon, look={"pieces": {"hat": 999999}, "skin": "nope"})
    assert made.status_code == 200
    assert made.json()["passport"]["look"] is None
    assert make(anon, look={"pieces": {"hat": "x"}}).status_code == 422


def test_a_save_without_a_look_keeps_it_until_the_uid_changes(anon, db, neighbors, studio):
    token = make(anon, look={"pieces": {"hat": 10}}).json()["token"]
    kept = make(anon, token, theme="night").json()["passport"]
    assert kept["look"]["pieces"]["hat"] == 10
    other = {**PLAYER, "uid": "800712399"}
    moved = anon.post(ANON, json={"player": other, "planetName": "Moonlit"}, headers={TOKEN: token})
    assert moved.json()["passport"]["look"] is None


def test_without_the_studio_the_passport_saves_without_a_look(anon, neighbors, monkeypatch):
    def down():
        raise studio_look.LookUnavailable("down")

    monkeypatch.setattr(studio_look, "manifest", down)
    made = make(anon, look={"pieces": {"hat": 10}})
    assert made.status_code == 200 and made.json()["passport"]["look"] is None


def test_a_claim_moves_the_outfit_only_when_the_account_has_none(
    anon, login, db, neighbors, studio
):
    token = make(anon, look={"pieces": {"hat": 10}}).json()["token"]
    member = login("member")
    claimed = member.post(f"{ANON}/claim", json={}, headers={TOKEN: token})
    assert claimed.status_code == 200, claimed.text
    db.expire_all()
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert user.planet["character"]["pieces"]["hat"] == 10

    again = make(anon, look={"pieces": {"top": 20}}).json()["token"]
    refused = member.post(f"{ANON}/claim", json={}, headers={TOKEN: again})
    assert refused.status_code == 409
    replaced = member.post(f"{ANON}/claim", json={"overwrite": True}, headers={TOKEN: again})
    assert replaced.status_code == 200
    db.expire_all()
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert user.planet["character"]["pieces"]["top"] == 20


def test_the_admin_lists_and_deletes_visitor_passports(anon, login, db, neighbors):
    token = make(anon).json()["token"]
    public = public_of(anon, token)
    assert anon.get(ADMIN).status_code == 401
    assert login("editor").get(ADMIN).status_code == 403
    admin = login("admin")
    listed = admin.get(ADMIN).json()
    assert listed["hideAt"] == market.REPORTS_TO_HIDE
    [entry] = listed["passports"]
    assert entry["token"] == public and entry["name"] == "Pip"
    assert entry["reports"] == 0 and entry["hidden"] is False
    assert entry["createdAt"] and entry["savedAt"] and "uid" not in entry
    row = db.scalars(select(AnonymousPassport)).one()
    assert anon.post(f"{ADMIN}/{row.id}/delete").status_code == 401
    assert login("editor").post(f"{ADMIN}/{row.id}/delete").status_code == 403
    assert admin.post(f"{ADMIN}/{row.id}/delete").status_code == 200
    db.expire_all()
    assert db.scalars(select(AnonymousPassport)).all() == []
    assert passport_card(anon, public).status_code == 404
    assert admin.post(f"{ADMIN}/{public}/delete").status_code == 404


def test_the_admin_deletes_by_public_token(anon, login, db, neighbors):
    public = make(anon).json()["passport"]["token"]
    assert login("admin").post(f"{ADMIN}/{public}/delete").status_code == 200
    db.expire_all()
    assert db.scalars(select(AnonymousPassport)).all() == []


def report(who, token, reason="offensive_name", ip=None, note=""):
    headers = {"X-Real-IP": ip} if ip else {}
    return who.post(
        f"{BASE}/passports/{token}/report", json={"reason": reason, "note": note}, headers=headers
    )


def test_three_reports_hide_a_visitor_passport(make_client, anon, login, db, neighbors):
    made = make(anon).json()
    public = made["passport"]["token"]
    for number in range(market.REPORTS_TO_HIDE):
        assert passport_card(anon, public).status_code == 200
        sent = report(make_client(), public, ip=f"10.6.0.{number}", note="rude name")
        assert sent.status_code == 200, sent.text
    assert passport_card(anon, public).status_code == 404
    entry = login("admin").get(ADMIN).json()["passports"][0]
    assert entry["reports"] == 3 and entry["hidden"] is True


def listing_of(anon, db):
    open_market(db)
    token = make(anon).json()["token"]
    saved = post(anon, token=token, crops=CROPS)
    assert saved.status_code == 200, saved.text
    return token, saved.json()["listing"]["id"]


def test_reporting_a_passport_reports_its_listing_too(make_client, anon, db, stocked, neighbors):
    token, listing_id = listing_of(anon, db)
    public = public_of(anon, token)
    for number in range(market.REPORTS_TO_HIDE):
        assert report(make_client(), public, ip=f"10.8.0.{number}").status_code == 200
    assert anon.get(f"{BASE}/listings/{listing_id}/card").status_code == 404
    assert passport_card(anon, public).status_code == 404
    shown = keep(anon, token).json()["passport"]
    assert shown["hidden"] is True


def test_reporting_a_listing_reports_its_passport_too(make_client, anon, db, stocked, neighbors):
    token, listing_id = listing_of(anon, db)
    public = public_of(anon, token)
    for number in range(market.REPORTS_TO_HIDE):
        sent = make_client().post(
            f"{BASE}/listings/{listing_id}/report",
            json={"reason": "offensive_name"},
            headers={"X-Real-IP": f"10.9.0.{number}"},
        )
        assert sent.status_code == 200, sent.text
    assert passport_card(anon, public).status_code == 404
    assert keep(anon, token).json()["passport"]["hidden"] is True


def test_a_passport_that_is_not_reported_is_not_hidden(anon, neighbors):
    token = make(anon).json()["token"]
    assert keep(anon, token).json()["passport"]["hidden"] is False


def test_a_reporter_counts_once_and_is_limited(make_client, anon, db, neighbors):
    public = make(anon).json()["passport"]["token"]
    who = make_client()
    assert report(who, public, ip="10.7.0.1").status_code == 200
    assert report(who, public, ip="10.7.0.1").status_code == 409
    assert db.scalar(select(func.count()).select_from(AnonymousPassportReport)) == 1
    assert report(who, public, reason="nope", ip="10.7.0.2").status_code == 422
    assert report(who, "A" * 22, ip="10.7.0.3").status_code == 404
    blocked = who.post(
        f"{BASE}/passports/{public}/report",
        json={"reason": "other"},
        headers={"Sec-Fetch-Site": "cross-site", "X-Real-IP": "10.7.0.4"},
    )
    assert blocked.status_code == 403
    codes = [
        report(who, f"{n:022d}", ip="10.7.0.9").status_code
        for n in range(market.REPORTS_PER_MINUTE + 1)
    ]
    assert codes[-1] == 429


def test_the_purge_is_bounded_after_the_save_and_never_blocks_it(anon, db, neighbors, monkeypatch):
    now = datetime.now(UTC)
    for number in range(6):
        db.add(
            AnonymousPassport(
                id=uuid.uuid4(),
                token_hash=f"old-{number}",
                public_token=f"old{number:019d}",
                created_at=now - timedelta(days=40),
                saved_at=now - timedelta(days=35),
                expires_at=now - timedelta(days=5 - number // 3),
            )
        )
    db.commit()
    monkeypatch.setattr(anonymous_passport, "PURGE_BATCH", 4)
    saved = make(anon)
    assert saved.status_code == 200, saved.text
    db.expire_all()
    assert len(db.scalars(select(AnonymousPassport)).all()) == 6 - 4 + 1


def test_concurrent_purges_skip_rows_another_purge_holds(session_factory, db, neighbors):
    now = datetime.now(UTC)
    db.add(
        AnonymousPassport(
            id=uuid.uuid4(),
            token_hash="old",
            public_token="o" * 22,
            created_at=now - timedelta(days=40),
            saved_at=now - timedelta(days=35),
            expires_at=now - timedelta(days=5),
        )
    )
    db.commit()
    holder = session_factory()
    held = holder.scalars(select(AnonymousPassport).with_for_update(skip_locked=True)).all()
    assert len(held) == 1
    done = []
    worker = threading.Thread(target=lambda: done.append(anonymous_passport.purge_expired()))
    worker.start()
    worker.join(10)
    assert done == [0]
    holder.rollback()
    holder.close()
    assert anonymous_passport.purge_expired() == 1


def test_saving_never_extends_a_passport_past_ninety_days(anon, db, neighbors):
    token = make(anon).json()["token"]
    row = db.scalars(select(AnonymousPassport)).one()
    row.created_at = datetime.now(UTC) - timedelta(days=80)
    db.commit()
    assert make(anon, token).status_code == 200
    db.expire_all()
    row = db.scalars(select(AnonymousPassport)).one()
    assert row.expires_at <= row.created_at + timedelta(days=anonymous_passport.PASSPORT_MAX_DAYS)
    assert row.expires_at < datetime.now(UTC) + timedelta(days=11)


def test_a_passport_past_ninety_days_starts_over(anon, db, neighbors):
    token = make(anon).json()["token"]
    old = db.scalars(select(AnonymousPassport)).one()
    old_public = old.public_token
    old.created_at = datetime.now(UTC) - timedelta(days=91)
    db.commit()
    again = make(anon, token)
    assert again.status_code == 200, again.text
    assert again.json()["passport"]["token"] != old_public
    db.expire_all()
    assert len(db.scalars(select(AnonymousPassport)).all()) == 1


def exif_jpeg() -> bytes:
    picture = Image.new("RGB", (400, 560), (90, 160, 120))
    exif = Image.Exif()
    exif[0x010E] = "private description"
    exif[0x8825] = {1: "N", 2: (40.0, 30.0, 0.0)}
    out = io.BytesIO()
    picture.save(out, "JPEG", exif=exif, icc_profile=b"profile-bytes" * 20)
    return out.getvalue()


def test_re_encoded_pictures_carry_no_metadata():
    raw = exif_jpeg()
    assert b"private description" in raw
    out = uploads.portrait_photo(raw)
    assert b"private description" not in out
    assert b"Exif" not in out and b"ICC_PROFILE" not in out
    reread = Image.open(io.BytesIO(out))
    assert "exif" not in reread.info and "icc_profile" not in reread.info
    assert len(reread.getexif()) == 0
    for variant in uploads.screenshot_variants(raw).values():
        assert b"private description" not in variant and b"EXIF" not in variant
        assert b"ICCP" not in variant


def test_the_limiter_forgets_idle_keys_and_caps_its_size(monkeypatch):
    limiter = RateLimiter()
    for number in range(50):
        limiter.check(f"idle-{number}", 5, window=1)
    assert limiter.size() == 50
    limiter._swept -= 1000
    for key in limiter._hits:
        limiter._hits[key][0] -= 10
    limiter.check("fresh", 5, window=1)
    assert limiter.size() == 1
    with pytest.raises(HTTPException):
        for _ in range(6):
            limiter.check("fresh", 5)
    limiter.check("peek", 5, record=False)
    assert limiter.size() == 1
    monkeypatch.setattr(RateLimiter, "MAX_KEYS", 20)
    for number in range(40):
        limiter.check(f"burst-{number}", 5, window=3600)
    assert limiter.size() <= 20
    limiter.refund("burst-39")
    assert limiter.size() <= 20


def test_a_global_daily_cap_covers_visitor_lookups_that_reach_the_outside(
    make_client, uid_market, monkeypatch
):
    upstream = Upstream(monkeypatch, player())
    monkeypatch.setattr(uid_import, "ANONYMOUS_LOOKUPS_PER_DAY_TOTAL", 2)
    base = "/api/editor/uid-import/anonymous"
    codes = []
    for number, uid in enumerate(["700000001", "700000002", "700000003", "700000001"]):
        who = make_client()
        sent = who.post(
            f"{base}/preview", json={"uid": uid}, headers={"X-Real-IP": f"10.8.0.{number}"}
        )
        codes.append(sent.status_code)
    assert codes == [200, 200, 429, 200]
    assert len(upstream.calls) == 2


def test_appearance_changes_do_not_use_the_strict_save_limit(anon, neighbors):
    token = make(anon, ip="10.9.1.1").json()["token"]
    themes = ["sunset", "night", "starsea", "paper", "classic"] * 3
    for theme in themes:
        sent = make(anon, token, ip="10.9.1.1", theme=theme)
        assert sent.status_code == 200, sent.text
    sent = make(anon, token, ip="10.9.1.1", shape="tall", showUid=True)
    assert sent.status_code == 200
    assert len(themes) + 1 > anonymous_passport.SAVES_PER_MINUTE
    for number in range(anonymous_passport.SAVES_PER_MINUTE + 1):
        sent = make(anon, token, ip="10.9.1.1", planetName=f"Edit {number}")
        if sent.status_code == 429:
            break
    assert sent.status_code == 429
    assert sent.json()["detail"] == "limit:minute"


def test_a_daily_limit_says_so(make_client, neighbors, monkeypatch):
    monkeypatch.setattr(anonymous_passport, "NEW_PER_DAY", 1)
    assert make(make_client(), ip="10.9.2.1").status_code == 200
    refused = make(make_client(), ip="10.9.2.1")
    assert refused.status_code == 429
    assert refused.json()["detail"] == "limit:day"
    assert int(refused.headers["retry-after"]) > 3600


def test_the_favorite_is_not_repeated_as_a_best_friend(anon, neighbors):
    public = make(anon).json()["passport"]["token"]
    shown = card(anon, public)
    assert shown["friends"] == []
    assert shown["favorite"]["id"] == "neighbor.yuzu"
    with_friend = make(
        anon, make(anon, ip="10.9.3.1").json()["token"], ip="10.9.3.1", friends=["neighbor.heyu"]
    )
    again = card(anon, with_friend.json()["passport"]["token"])
    assert [friend["id"] for friend in again["friends"]] == ["neighbor.heyu"]


BARE = {"name": "Pip", "uid": "800712398", "server": "asia", "starCode": "", "neighbor": ""}


def test_a_visitor_look_asks_the_card_for_an_empty_portrait_frame(anon, neighbors, studio):
    token = make(anon, player=BARE, look={"pieces": {"hat": 10}}).json()
    shown = card(anon, token["passport"]["token"])
    assert shown["kind"] == "passport" and shown["frame"] is True
    assert shown["favorite"] is None and "look" not in shown and "photo" in shown
    assert token["passport"]["kind"] == "passport"


def test_without_a_look_there_is_no_frame_and_the_card_is_as_before(anon, neighbors, studio):
    plain = make(anon, player=BARE).json()["passport"]
    shown = card(anon, plain["token"])
    assert shown["frame"] is False and shown["kind"] == "minimal"
    friend = make(anon, ip="9.9.9.9").json()["passport"]
    assert card(anon, friend["token"])["frame"] is False


def test_the_frame_follows_the_look_and_never_the_request(anon, neighbors, studio):
    made = make(anon, player=BARE, look={"pieces": {"hat": 10}}).json()
    public = made["passport"]["token"]
    assert (
        anon.get(f"{BASE}/passports/{public}/card", params={"frame": "1"}).json()["frame"] is True
    )
    other = make(anon, ip="8.8.8.8", player=BARE).json()["passport"]["token"]
    forced = anon.get(f"{BASE}/passports/{other}/card", params={"frame": "1"}).json()
    assert forced["frame"] is False and forced["kind"] == "minimal"


def test_a_member_card_has_no_frame(login, anon, neighbors):
    member = login("member")
    token = member.get(f"{BASE}/passport").json()["token"]
    assert passport_card(anon, token).json()["frame"] is False
