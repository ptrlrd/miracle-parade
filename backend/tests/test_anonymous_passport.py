# ruff: noqa: F811
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.config import get_settings
from app.models import AnonymousPassport, BlueprintCreator, MarketListing, User
from app.services import anonymous_passport, uid_import
from tests.test_market import BASE, TOKEN, open_market, post, stocked  # noqa: F401
from tests.test_market_passport import CROPS, neighbors  # noqa: F401
from tests.test_passport_photo import portrait, storage  # noqa: F401
from tests.test_uid_import import UID, Upstream, market, player, switched_on  # noqa: F401

ANON = f"{BASE}/anonymous-passport"
PLAYER = {
    "name": "Pip",
    "uid": "800712398",
    "server": "asia",
    "starCode": "",
    "neighbor": "neighbor.yuzu",
}


def make(who, token=None, ip=None, **changes):
    headers = {}
    if token:
        headers[TOKEN] = token
    if ip:
        headers["X-Real-IP"] = ip
    body = {"player": PLAYER, "planetName": "Moonlit", **changes}
    return who.post(ANON, json=body, headers=headers)


def keep(who, token, ip=None):
    headers = {TOKEN: token, **({"X-Real-IP": ip} if ip else {})}
    return who.get(ANON, headers=headers)


def passport_card(who, token):
    return who.get(f"{BASE}/passports/{token}/card")


def test_a_visitor_makes_a_passport_and_gets_a_device_key(anon, db, neighbors):
    made = make(anon)
    assert made.status_code == 200, made.text
    body = made.json()
    assert body["token"]
    passport = body["passport"]
    assert passport["kind"] == "passport"
    assert passport["player"] == PLAYER
    assert passport["planetName"] == "Moonlit"
    assert passport["theme"] == "classic" and passport["shape"] == "wide"
    row = db.scalars(select(AnonymousPassport)).one()
    assert row.token_hash != body["token"] and row.public_token == passport["token"]
    assert row.expires_at > datetime.now(UTC) + timedelta(days=29)

    shown = card(anon, passport["token"])
    assert shown["name"] == "Pip" and shown["kind"] == "passport"
    assert shown["favorite"]["id"] == "neighbor.yuzu"
    assert shown["uid"] is None and shown["crops"] == []
    assert "800712398" not in passport_card(anon, passport["token"]).text


def card(who, token):
    response = passport_card(who, token)
    assert response.status_code == 200, response.text
    return response.json()


def test_saving_again_with_the_key_updates_the_same_passport(anon, db, neighbors):
    first = make(anon).json()
    second = make(anon, first["token"], theme="night", shape="tall", showUid=True)
    assert second.status_code == 200, second.text
    assert second.json()["token"] is None
    again = second.json()["passport"]
    assert again["token"] == first["passport"]["token"]
    assert again["theme"] == "night" and again["shape"] == "tall" and again["showUid"] is True
    assert len(db.scalars(select(AnonymousPassport)).all()) == 1
    shown = card(anon, again["token"])
    assert shown["uid"] == "800712398" and shown["theme"] == "night"


def test_the_state_follows_the_device_key(anon, neighbors):
    assert anon.get(ANON).json() == {"passport": None}
    token = make(anon).json()["token"]
    assert keep(anon, token).json()["passport"]["player"]["name"] == "Pip"
    assert keep(anon, "someone-else").json() == {"passport": None}


@pytest.mark.parametrize(
    "changes",
    [
        {"player": {**PLAYER, "name": ""}},
        {"player": {**PLAYER, "uid": "12ab"}},
        {"player": {**PLAYER, "server": "mars"}},
        {"player": {**PLAYER, "neighbor": "neighbor.ghost"}},
        {"player": {**PLAYER, "starCode": "xyz"}},
        {"player": {**PLAYER, "starCode": "EUR-ABCD1234"}},
        {"player": {**PLAYER, "uid": ""}, "showUid": True},
        {"friends": ["neighbor.ghost"]},
        {"friends": ["neighbor.yuzu", "neighbor.heyu", "neighbor.mochi", "neighbor.rebella"]},
        {"theme": "neon"},
        {"shape": "square"},
        {"planetName": "x" * 41},
        {"extra": 1},
    ],
)
def test_the_details_are_checked_like_a_members(anon, db, neighbors, changes):
    assert make(anon, **changes).status_code == 422
    assert db.scalars(select(AnonymousPassport)).all() == []


def test_a_good_star_code_and_friends_are_kept(anon, neighbors):
    saved = make(
        anon,
        player={**PLAYER, "starCode": "ASIA-ABCD1234"},
        friends=["neighbor.heyu", "neighbor.mochi"],
    )
    assert saved.status_code == 200, saved.text
    shown = card(anon, saved.json()["passport"]["token"])
    assert shown["starCode"] == "ASIA-ABCD1234"
    assert [friend["id"] for friend in shown["friends"]] == ["neighbor.heyu", "neighbor.mochi"]


def test_saves_are_limited_per_address(anon, neighbors):
    token = make(anon, ip="10.0.0.1").json()["token"]
    codes = [make(anon, token, ip="10.0.0.1").status_code for _ in range(7)]
    assert codes[:4] == [200] * 4
    assert 429 in codes[4:]
    assert make(anon, token, ip="10.0.0.2").status_code == 200


def test_new_passports_are_limited_per_address(make_client, neighbors):
    codes = [make(make_client(), ip="10.0.0.9").status_code for _ in range(5)]
    assert codes == [200] * anonymous_passport.NEW_PER_DAY + [429, 429]
    assert make(make_client(), ip="10.0.0.10").status_code == 200


def test_a_cross_site_write_is_refused(anon, db, neighbors):
    refused = anon.post(
        ANON,
        json={"player": PLAYER},
        headers={"Origin": "https://evil.example", "Sec-Fetch-Site": "cross-site"},
    )
    assert refused.status_code == 403
    assert db.scalars(select(AnonymousPassport)).all() == []


def test_an_expired_passport_is_gone_and_its_photo_deleted(anon, db, neighbors, storage):
    token = make(anon).json()["token"]
    anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    public = db.scalars(select(AnonymousPassport)).one().public_token
    row = db.scalars(select(AnonymousPassport)).one()
    row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.commit()
    assert keep(anon, token).json() == {"passport": None}
    assert passport_card(anon, public).status_code == 404
    sent = len(storage)
    other = make(anon, ip="10.0.0.5")
    assert other.status_code == 200
    assert [request.method for request in storage[sent:]] == ["DELETE"]
    db.expire_all()
    assert [row.public_token for row in db.scalars(select(AnonymousPassport)).all()] != [public]


def test_unknown_and_malformed_tokens_are_404(anon, neighbors):
    assert passport_card(anon, "A" * 22).status_code == 404
    assert passport_card(anon, "short").status_code == 422


def test_the_picture_alone_can_be_removed(anon, db, neighbors, storage):
    token = make(anon).json()["token"]
    anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    gone = anon.post(f"{ANON}/photo/remove", json={}, headers={TOKEN: token})
    assert gone.status_code == 200, gone.text
    assert (
        gone.json()["passport"]["photo"] == ""
        and gone.json()["passport"]["player"]["name"] == "Pip"
    )
    assert storage[-1].method == "DELETE"
    assert anon.post(f"{ANON}/photo/remove", json={}).status_code == 404


def test_a_passport_can_be_deleted_from_the_device(anon, db, neighbors, storage):
    token = make(anon).json()["token"]
    anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    public = db.scalars(select(AnonymousPassport)).one().public_token
    gone = anon.post(f"{ANON}/delete", json={}, headers={TOKEN: token})
    assert gone.json() == {"passport": None}
    assert storage[-1].method == "DELETE"
    assert db.scalars(select(AnonymousPassport)).all() == []
    assert passport_card(anon, public).status_code == 404
    assert anon.post(f"{ANON}/delete", json={}, headers={TOKEN: "unknown"}).status_code == 200


def test_the_card_shows_the_prices_of_the_same_device(anon, db, stocked, neighbors):
    open_market(db)
    token = make(anon).json()["token"]
    saved = post(anon, token=token, crops=CROPS)
    assert saved.status_code == 200, saved.text
    assert saved.json()["token"] is None
    public = keep(anon, token).json()["passport"]["token"]
    shown = card(anon, public)
    assert {crop["id"] for crop in shown["crops"]} == {"wheat", "tomato"}
    assert shown["name"] == "Pip" and shown["favorite"]["id"] == "neighbor.yuzu"
    listing = card_of_listing(anon, saved.json()["listing"]["id"])
    assert listing["kind"] == "passport" and listing["name"] == "Pip"


def card_of_listing(who, listing_id):
    response = who.get(f"{BASE}/listings/{listing_id}/card")
    assert response.status_code == 200, response.text
    return response.json()


def test_a_photo_needs_the_uid_and_the_key(anon, neighbors, storage):
    assert anon.post(f"{ANON}/photo", json={"data": portrait()}).status_code == 404
    token = make(anon, player={**PLAYER, "uid": ""}).json()["token"]
    refused = anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    assert refused.status_code == 422
    assert storage == []


def test_a_photo_is_stored_with_the_fixed_recipe_and_replaced(anon, db, neighbors, storage):
    token = make(anon).json()["token"]
    first = anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    assert first.status_code == 200, first.text
    passport = first.json()["passport"]
    assert passport["photo"].startswith("https://uploads.test/anon-passport/")
    assert passport["recipe"] == anonymous_passport.DEFAULT_RECIPE
    second = anon.post(
        f"{ANON}/photo", json={"data": portrait(400, 560, "JPEG")}, headers={TOKEN: token}
    )
    assert second.json()["passport"]["photo"] != passport["photo"]
    assert [request.method for request in storage] == ["PUT", "PUT", "DELETE"]
    shown = card(anon, passport["token"])
    assert shown["photo"] == second.json()["passport"]["photo"]


def test_changing_the_uid_drops_the_picture(anon, db, neighbors, storage):
    token = make(anon).json()["token"]
    anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    changed = make(anon, token, player={**PLAYER, "uid": "800712399"})
    assert changed.json()["passport"]["photo"] == ""
    assert storage[-1].method == "DELETE"


def test_a_photo_cannot_carry_a_recipe_or_other_fields(anon, neighbors, storage):
    token = make(anon).json()["token"]
    sent = anon.post(
        f"{ANON}/photo",
        json={"data": portrait(), "recipe": {"v": 1}},
        headers={TOKEN: token},
    )
    assert sent.status_code == 422
    assert storage == []


@pytest.mark.parametrize(
    "data", ["not base64!", portrait(100, 100), portrait(360, 360), portrait(720, 1008, "GIF")]
)
def test_a_bad_picture_is_refused(anon, neighbors, storage, data):
    token = make(anon).json()["token"]
    sent = anon.post(f"{ANON}/photo", json={"data": data}, headers={TOKEN: token})
    assert sent.status_code == 422
    assert storage == []


def test_pictures_can_be_switched_off_for_visitors_only(
    anon, login, db, neighbors, storage, monkeypatch
):
    monkeypatch.setattr(get_settings(), "anonymous_passport_photos", False)
    token = make(anon).json()["token"]
    refused = anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    assert refused.status_code == 503
    assert keep(anon, token).json()["passport"]["photosAvailable"] is False
    assert storage == []
    member = login("member")
    assert member.post(f"{BASE}/passport/photo", json={"data": portrait()}).status_code == 200


def test_pictures_off_without_storage_say_so(anon, neighbors):
    token = make(anon).json()["token"]
    assert keep(anon, token).json()["passport"]["photosAvailable"] is False
    refused = anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    assert refused.status_code == 503


def test_pictures_are_limited_per_address_and_per_key(anon, neighbors, storage):
    token = make(anon, ip="10.1.0.1").json()["token"]

    def send(ip, key=token, tint=0):
        return anon.post(
            f"{ANON}/photo",
            json={"data": portrait(360 + tint * 4, 504 + tint * 5)},
            headers={TOKEN: key, "X-Real-IP": ip},
        )

    codes = [send("10.1.0.1", tint=n).status_code for n in range(5)]
    assert codes == [200] * anonymous_passport.PHOTOS_PER_HOUR + [429, 429]
    assert send("10.1.0.2", tint=9).status_code == 429


def test_pictures_are_capped_per_day_across_visitors(make_client, neighbors, storage, monkeypatch):
    monkeypatch.setattr(anonymous_passport, "PHOTOS_PER_DAY_TOTAL", 2)
    codes = []
    for number in range(4):
        who = make_client()
        ip = f"10.2.0.{number}"
        token = make(who, ip=ip).json()["token"]
        sent = who.post(
            f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token, "X-Real-IP": ip}
        )
        codes.append(sent.status_code)
    assert codes == [200, 200, 429, 429]


def test_the_admin_can_remove_a_visitors_photo_from_a_listing(
    anon, login, db, stocked, neighbors, storage
):
    open_market(db)
    token = make(anon).json()["token"]
    anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    saved = post(anon, token=token, crops=CROPS).json()["listing"]
    admin = login("admin")
    removed = admin.post(f"{BASE}/listings/{saved['id']}/photo/remove")
    assert removed.status_code == 200, removed.text
    assert storage[-1].method == "DELETE"
    assert keep(anon, token).json()["passport"]["photo"] == ""
    assert db.scalars(select(MarketListing)).one().token_hash


def test_signing_in_moves_the_passport_to_the_account(anon, login, db, neighbors, storage):
    token = make(
        anon, friends=["neighbor.heyu"], theme="sunset", shape="tall", showUid=True
    ).json()["token"]
    anon.post(f"{ANON}/photo", json={"data": portrait()}, headers={TOKEN: token})
    public = db.scalars(select(AnonymousPassport)).one().public_token
    photo = db.scalars(select(AnonymousPassport)).one().photo
    member = login("member")
    claimed = member.post(f"{ANON}/claim", json={}, headers={TOKEN: token})
    assert claimed.status_code == 200, claimed.text
    state = claimed.json()
    assert state["token"] == public
    assert state["photo"].endswith(f"{photo}.jpg")
    assert state["theme"] == "sunset" and state["showUid"] is True
    assert state["player"]["name"] == "Pip" and state["planetName"] == "Moonlit"
    db.expire_all()
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert user.planet["player"]["name"] == "Pip" and user.planet["name"] == "Moonlit"
    assert user.passport_photo == photo and user.passport_shape == "tall"
    assert db.get(BlueprintCreator, user.id).neighbors == ["neighbor.heyu"]
    assert db.scalars(select(AnonymousPassport)).all() == []
    assert all(request.method != "DELETE" for request in storage)
    assert member.get(f"{BASE}/passport").json()["photo"] == state["photo"]
    shown = card(anon, public)
    assert shown["name"] == "Pip"
    assert keep(anon, token).json() == {"passport": None}


def test_a_claim_never_overwrites_without_asking(anon, login, db, neighbors):
    token = make(anon).json()["token"]
    member = login("member")
    saved = member.post("/api/auth/planet", json={"player": {"name": "Old Name"}})
    assert saved.status_code == 200
    refused = member.post(f"{ANON}/claim", json={}, headers={TOKEN: token})
    assert refused.status_code == 409
    db.expire_all()
    assert db.scalars(select(AnonymousPassport)).one()
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert user.planet["player"]["name"] == "Old Name"
    replaced = member.post(f"{ANON}/claim", json={"overwrite": True}, headers={TOKEN: token})
    assert replaced.status_code == 200, replaced.text
    db.expire_all()
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert user.planet["player"]["name"] == "Pip"
    assert db.scalars(select(AnonymousPassport)).all() == []


def test_a_claim_keeps_the_account_photo_when_the_visitor_has_none(
    anon, login, db, neighbors, storage
):
    member = login("member")
    kept = member.post(f"{BASE}/passport/photo", json={"data": portrait()}).json()["photo"]
    token = make(anon).json()["token"]
    done = member.post(f"{ANON}/claim", json={"overwrite": True}, headers={TOKEN: token})
    assert done.json()["photo"] == kept


def test_a_claim_needs_an_account_and_a_passport(anon, login, neighbors):
    token = make(anon).json()["token"]
    assert anon.post(f"{ANON}/claim", json={}, headers={TOKEN: token}).status_code == 401
    member = login("member")
    assert member.post(f"{ANON}/claim", json={}).status_code == 404
    assert member.post(f"{ANON}/claim", json={}, headers={TOKEN: "unknown"}).status_code == 404
    assert member.client.post(f"{ANON}/claim", json={}, headers={TOKEN: token}).status_code == 403


def test_a_claim_keeps_the_account_link_when_it_has_one(anon, login, db, neighbors):
    member = login("member")
    own = member.get(f"{BASE}/passport").json()["token"]
    token = make(anon).json()["token"]
    assert member.post(f"{ANON}/claim", json={}, headers={TOKEN: token}).json()["token"] == own


def test_visitors_may_import_a_player_with_stricter_limits(anon, market, monkeypatch):
    upstream = Upstream(monkeypatch, player())
    base = "/api/editor/uid-import/anonymous"
    assert anon.get(f"{base}/status").json() == {"available": True}
    first = anon.post(f"{base}/preview", json={"uid": UID})
    assert first.status_code == 200, first.text
    assert first.json()["name"] == "Pip Tester"
    codes = [anon.post(f"{base}/preview", json={"uid": UID}).status_code for _ in range(4)]
    assert codes == [200, 200, 429, 429]
    assert len(upstream.calls) == 1
    other = anon.post(f"{base}/preview", json={"uid": UID}, headers={"X-Real-IP": "10.9.9.9"})
    assert other.status_code == 200
    assert uid_import.ANONYMOUS_LOOKUPS_PER_MINUTE < uid_import.LOOKUPS_PER_MINUTE


def test_visitor_imports_can_be_switched_off_alone(anon, login, market, monkeypatch):
    upstream = Upstream(monkeypatch, player())
    monkeypatch.setattr(get_settings(), "uid_import_anonymous_enabled", False)
    base = "/api/editor/uid-import/anonymous"
    assert anon.get(f"{base}/status").json() == {"available": False}
    assert anon.post(f"{base}/preview", json={"uid": UID}).status_code == 503
    assert upstream.calls == []
    member = login("member")
    assert member.post("/api/editor/uid-import/preview", json={"uid": UID}).status_code == 200


def test_visitor_imports_are_checked(anon, market, monkeypatch):
    upstream = Upstream(monkeypatch, player())
    base = "/api/editor/uid-import/anonymous"
    assert anon.post(f"{base}/preview", json={"uid": "12ab"}).status_code == 422
    cross = anon.post(
        f"{base}/preview", json={"uid": UID}, headers={"Sec-Fetch-Site": "cross-site"}
    )
    assert cross.status_code == 403
    assert upstream.calls == []
    monkeypatch.setattr(get_settings(), "uid_import_enabled", False)
    assert anon.post(f"{base}/preview", json={"uid": UID}).status_code == 503
