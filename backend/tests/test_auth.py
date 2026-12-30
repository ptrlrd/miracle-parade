import json

from sqlalchemy import select

from app.models import ApiKey, User, UserSession
from app.security import sha256
from app.services.daily import running_days
from tests.conftest import sign_in
from tests.data import UNNAMED_KEY


def marker_cookie(response):
    cookies = response.headers.get_list("set-cookie")
    return next((c for c in cookies if c.startswith("mp_signed_in=")), None)


def test_login_redirects_to_discord_with_minimal_scopes():
    from app.discord import SCOPES, DiscordClient

    url = DiscordClient().authorize_url("xyz")
    assert SCOPES == "identify guilds.members.read"
    assert "scope=identify+guilds.members.read" in url
    assert "email" not in url and "state=xyz" in url and "client_id=client-id" in url


def test_callback_maps_guild_roles_to_site_roles(make_client, discord, db):
    cases = {
        "admin": ["role-admin", "role-editor"],
        "editor": ["x", "role-editor-2"],
        "member": ["unrelated"],
    }
    for expected, roles in cases.items():
        discord.register(expected, discord_id=f"d-{expected}", username=expected, roles=roles)
        client = make_client()
        response = sign_in(client, expected, next_path="/gallery")
        assert response.status_code == 302
        assert response.headers["location"] == "http://frontend.test/gallery"
        me = client.get("/api/me").json()
        assert me["user"]["role"] == expected
        assert me["user"]["username"] == expected
        assert me["csrfToken"]
    assert "fetch_member_roles:guild-1" in discord.calls


def test_callback_sets_a_short_lived_signed_in_marker(make_client, discord):
    discord.register("m", discord_id="d-m", username="m", roles=[])
    response = sign_in(make_client(), "m")
    marker = marker_cookie(response)
    assert marker.startswith("mp_signed_in=1;")
    assert "Max-Age=120" in marker and "Path=/" in marker and "SameSite=lax" in marker
    assert "httponly" not in marker.lower()


def test_callback_failure_sets_no_marker(make_client):
    response = sign_in(make_client(), "never-registered")
    assert marker_cookie(response) is None


def test_not_a_guild_member_is_a_member(make_client, discord):
    discord.register("outsider", discord_id="d-out", username="outsider", roles=None)
    client = make_client()
    assert sign_in(client, "outsider").status_code == 302
    me = client.get("/api/me").json()
    assert me["user"]["role"] == "member"
    assert me["permissions"] == {"edit": True, "publishDirectly": False, "review": False}


def test_role_is_refreshed_at_each_login(make_client, discord, db):
    discord.register("pat", discord_id="d-pat", username="pat", roles=["role-editor"])
    assert sign_in(make_client(), "pat").status_code == 302
    discord.register("pat", discord_id="d-pat", username="pat-renamed", roles=[])
    client = make_client()
    sign_in(client, "pat")
    me = client.get("/api/me").json()["user"]
    assert (me["role"], me["username"]) == ("member", "pat-renamed")
    assert len(db.scalars(select(User)).all()) == 1


def test_sign_in_stores_only_id_username_avatar_and_role(make_client, discord, db):
    discord.register("min", discord_id="d-min", username="min", roles=["role-editor"])
    sign_in(make_client(), "min")
    user = db.scalars(select(User)).one()
    assert (user.discord_id, user.username, user.avatar, user.role) == (
        "d-min",
        "min",
        "abc123",
        "editor",
    )
    assert set(User.__table__.columns.keys()) == {
        "id",
        "discord_id",
        "username",
        "avatar",
        "role",
        "is_bot",
        "created_at",
        "last_login_at",
        "planet",
        "passport_photo",
        "passport_show_uid",
        "passport_token",
        "passport_shape",
        "passport_theme",
        "passport_recipe",
        "passport_prices",
        "passport_activities",
    }
    assert user.planet == {}


def test_session_cookie_flags_and_server_side_storage(make_client, discord, db):
    discord.register("c", discord_id="d-c", username="c", roles=[])
    client = make_client()
    response = sign_in(client, "c")
    cookie = next(h for h in response.headers.get_list("set-cookie") if h.startswith("mp_session="))
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie
    row = db.scalars(select(UserSession)).one()
    raw = cookie.split(";")[0].split("=", 1)[1]
    assert row.token_hash not in raw and "." in raw
    other = make_client()
    other.cookies.set("mp_session", raw[:-2] + "xx")
    assert other.get("/api/me").status_code == 401


def test_callback_rejects_wrong_or_missing_state(make_client, discord):
    discord.register("s", discord_id="d-s", username="s", roles=[])
    client = make_client()
    client.get("/api/auth/login")
    bad = client.get("/api/auth/callback", params={"code": "s", "state": "forged"})
    assert bad.status_code == 400
    fresh = make_client()
    assert fresh.get("/api/auth/callback", params={"code": "s", "state": "x"}).status_code == 400
    assert client.get("/api/me").status_code == 401


def test_callback_with_a_bad_code_fails_cleanly(make_client):
    assert sign_in(make_client(), "never-registered").status_code == 502


def test_next_cannot_redirect_off_site(make_client, discord):
    discord.register("n", discord_id="d-n", username="n", roles=[])
    for evil in ["https://evil.test/", "//evil.test/x"]:
        response = sign_in(make_client(), "n", next_path=evil)
        assert response.headers["location"] == "http://frontend.test/"


def test_me_requires_sign_in(anon):
    assert anon.get("/api/me").status_code == 401


def test_csrf_is_enforced_on_state_changing_routes(login, seeded):
    senior = login("editor")
    edit = {"description": {"eng": "Changed."}}
    url = "/api/editor/entities/critter.starlit-koi/edits"
    assert senior.client.post(url, json=edit).status_code == 403
    assert senior.client.post(url, json=edit, headers={"X-CSRF-Token": "wrong"}).status_code == 403
    for path in [
        "/api/editor/entities/critter.starlit-koi/visibility",
        "/api/editor/edits/00000000-0000-0000-0000-000000000000/approve",
        "/api/editor/edits/00000000-0000-0000-0000-000000000000/reject",
        "/api/editor/revisions/00000000-0000-0000-0000-000000000000/revert",
        "/api/auth/logout",
    ]:
        response = senior.client.post(path, json={"visibility": "held", "note": "x"})
        assert response.status_code == 403, path
    assert senior.get("/api/critter/starlit-koi").json()["description"]["eng"] != "Changed."
    assert senior.post(url, json=edit).status_code == 201


def test_csrf_token_of_another_session_is_refused(login, seeded):
    a, b = login("editor", "a"), login("editor", "b")
    response = a.client.post(
        "/api/editor/entities/critter.starlit-koi/edits",
        json={"description": {"eng": "x"}},
        headers={"X-CSRF-Token": b.csrf},
    )
    assert response.status_code == 403


def test_logout_ends_the_session(login, db):
    user = login("member")
    response = user.post("/api/auth/logout")
    assert response.status_code == 204
    cleared = marker_cookie(response)
    assert "Max-Age=0" in cleared
    assert user.get("/api/me").status_code == 401
    assert db.scalars(select(UserSession)).all() == []


def test_api_key_is_stored_as_a_hash_and_tracks_use(make_bot, db, seeded):
    bot = make_bot()
    row = db.scalars(select(ApiKey)).one()
    assert row.key_hash == sha256(bot.key) and bot.key not in (row.prefix, row.key_hash)
    assert row.last_used_at is None
    me = bot.get("/api/me").json()
    assert me["user"]["isBot"] is True and me["csrfToken"] is None
    db.expire_all()
    assert db.scalars(select(ApiKey)).one().last_used_at is not None


def test_bad_or_revoked_api_key_is_refused(make_bot, anon, db):
    bot = make_bot()
    assert anon.get("/api/me", headers={"Authorization": "Bearer mpk_nope"}).status_code == 401
    from app.services.auth import revoke_keys

    assert revoke_keys(db, "assistant") == 1
    db.commit()
    assert bot.get("/api/me").status_code == 401


def test_api_key_scopes_are_enforced(make_bot, seeded):
    reader_bot = make_bot(name="lister", scopes=("queue:read",))
    assert reader_bot.get("/api/editor/naming-queue").status_code == 200
    response = reader_bot.post(
        f"/api/editor/entities/{UNNAMED_KEY}/edits", json={"name": {"eng": "Fish"}}
    )
    assert response.status_code == 403


def test_write_routes_are_rate_limited(login, seeded, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "write_rate_limit_per_minute", 3)
    editor = login("member")
    url = "/api/editor/entities/critter.starlit-koi/edits"
    codes = [
        editor.post(url, json={"description": {"eng": f"Text {i}"}}).status_code for i in range(5)
    ]
    assert codes == [201, 201, 201, 429, 429]
    assert editor.get("/api/editor/edits/mine").status_code == 200


def test_planet_is_saved_to_the_account(login, anon):
    assert anon.get("/api/auth/planet").status_code == 401
    member = login("member")
    empty = {"day": "", "done": [], "custom": []}
    user = member.get("/api/me").json()["user"]["id"]
    assert member.get("/api/auth/planet").json() == {
        "user": user,
        "name": "",
        "galaxy": "",
        "found": {},
        "daily": empty,
    }
    body = {
        "name": "  Clover Hollow ",
        "galaxy": "planetoid.hexia",
        "found": {"neighbor.mochi": "neighbor", "critter.starlit-koi": "critter"},
    }
    saved = member.post("/api/auth/planet", json=body)
    assert saved.status_code == 200 and saved.json()["name"] == "Clover Hollow"
    assert member.get("/api/auth/planet").json() == {
        "user": user,
        **body,
        "name": "Clover Hollow",
        "daily": empty,
    }
    assert login("editor").get("/api/auth/planet").json()["found"] == {}


def test_planet_rejects_bad_input(login):
    member = login("member")
    for body in (
        {"name": "x" * 41},
        {"found": {"neighbor.mochi": "spaceship"}},
        {"found": {"": "neighbor"}},
        {"found": {"x" * 121: "neighbor"}},
    ):
        assert member.post("/api/auth/planet", json=body).status_code == 422, body


def test_a_planet_save_without_found_keeps_the_marks(login):
    member = login("member")
    marks = {"neighbor.mochi": "neighbor"}
    member.post("/api/auth/planet", json={"name": "Clover", "found": marks})
    saved = member.post("/api/auth/planet", json={"name": "Clover Hollow"})
    assert saved.status_code == 200
    assert saved.json()["found"] == marks and saved.json()["name"] == "Clover Hollow"


def test_found_marks_change_one_at_a_time(login, anon):
    url = "/api/auth/planet/found"
    assert anon.post(url, json={"add": {"neighbor.mochi": "neighbor"}}).status_code == 401
    member = login("member")
    member.post("/api/auth/planet", json={"found": {"neighbor.mochi": "neighbor"}})
    changed = member.post(
        url, json={"add": {"critter.starlit-koi": "critter"}, "remove": ["neighbor.mochi", "gone"]}
    )
    assert changed.status_code == 200
    assert changed.json() == {"found": {"critter.starlit-koi": "critter"}}
    assert member.get("/api/auth/planet").json()["found"] == {"critter.starlit-koi": "critter"}
    assert member.client.post(url, json={"add": {}}).status_code == 403
    for body in (
        {"add": {"neighbor.mochi": "spaceship"}},
        {"add": {"": "neighbor"}},
        {"remove": ["x" * 121]},
        {"extra": True},
    ):
        assert member.post(url, json=body).status_code == 422, body


def test_chest_marks_on_an_islet_save_and_come_off_one_by_one(login):
    url = "/api/auth/planet/found"
    chest, rare = "islet.ashen-ore-islet:chest", "islet.ashen-ore-islet:rare-chest"
    member = login("member")
    both = member.post(url, json={"add": {chest: "islet", rare: "islet"}})
    assert both.status_code == 200 and both.json() == {"found": {chest: "islet", rare: "islet"}}
    assert member.post(url, json={"remove": [chest]}).json() == {"found": {rare: "islet"}}
    assert member.get("/api/auth/planet").json()["found"] == {rare: "islet"}


def test_daily_list_is_saved_with_the_planet(login):
    member = login("member")
    assert member.get("/api/auth/planet").json()["daily"] == {"day": "", "done": [], "custom": []}
    daily = {"day": running_days()[0], "done": ["water", "custom:0"], "custom": ["  Feed the koi "]}
    saved = member.post("/api/auth/planet", json={"daily": daily})
    assert saved.status_code == 200
    assert member.get("/api/auth/planet").json()["daily"] == {**daily, "custom": ["Feed the koi"]}
    for bad in ({"custom": ["x" * 61]}, {"custom": [""]}, {"custom": ["a"] * 21}, {"done": [""]}):
        assert member.post("/api/auth/planet", json={"daily": bad}).status_code == 422, bad


def test_character_is_saved_with_the_planet(login):
    member = login("member")
    assert "character" not in member.get("/api/auth/planet").json()
    character = {"pieces": {"hair": 60205, "eyes": 60000}, "skin": "1"}
    saved = member.post("/api/auth/planet", json={"name": "Clover Hollow", "character": character})
    assert saved.status_code == 200 and saved.json()["character"] == character
    assert member.get("/api/auth/planet").json()["character"] == character

    older_client = member.post("/api/auth/planet", json={"name": "Clover Dell"})
    assert older_client.json()["name"] == "Clover Dell"
    assert older_client.json()["character"] == character

    no_skin = member.post("/api/auth/planet", json={"character": {"pieces": {"hair": 60204}}})
    assert no_skin.json()["character"] == {"pieces": {"hair": 60204}}

    colors = {"pieces": {}, "skin": "3", "hair_color": "6", "eye_color": "12"}
    assert member.post("/api/auth/planet", json={"character": colors}).json()["character"] == colors
    only_hair = {"pieces": {"hair": 60204}, "hair_color": "2"}
    assert member.post("/api/auth/planet", json={"character": only_hair}).json()["character"] == (
        only_hair
    )

    cleared = member.post("/api/auth/planet", json={"character": {"pieces": {}}})
    assert cleared.status_code == 200 and "character" not in cleared.json()
    assert "character" not in member.get("/api/auth/planet").json()
    assert "character" not in login("editor").get("/api/auth/planet").json()


def test_character_rejects_bad_input(login):
    member = login("member")
    for character in (
        {"pieces": {"Hair": 1}},
        {"pieces": {"": 1}},
        {"pieces": {"hair style": 1}},
        {"pieces": {"x" * 25: 1}},
        {"pieces": {"hair": 0}},
        {"pieces": {"hair": -3}},
        {"pieces": {"hair": 1.5}},
        {"pieces": {"hair": "60205"}},
        {"pieces": {"hair": True}},
        {"pieces": {"hair": 1_000_000_000}},
        {"pieces": {f"slot{n}": 1 for n in range(25)}},
        {"pieces": ["hair"]},
        {"skin": ""},
        {"skin": "x" * 25},
        {"skin": "<b>"},
        {"skin": 3},
        {"hair_color": ""},
        {"hair_color": "x" * 25},
        {"hair_color": 6},
        {"eye_color": "a b"},
        {"eye_color": ["1"]},
    ):
        body = {"character": character}
        assert member.post("/api/auth/planet", json=body).status_code == 422, character
    assert "character" not in member.get("/api/auth/planet").json()


def test_push_subscriptions_and_the_reset_notice(login, anon, db, monkeypatch):
    from app.config import get_settings
    from app.models import PushSubscription
    from app.services import push

    public, private = push.new_keys()
    member = login("member")
    sub = {
        "endpoint": "https://fcm.googleapis.com/fcm/send/abc",
        "p256dh": "k" * 40,
        "auth": "a" * 16,
        "locale": "jpn",
    }
    assert anon.get("/api/auth/push").status_code == 401
    assert member.post("/api/auth/push", json=sub).status_code == 503

    monkeypatch.setattr(get_settings(), "vapid_public_key", public)
    monkeypatch.setattr(get_settings(), "vapid_private_key", private)
    assert member.get("/api/auth/push").json() == {
        "available": True,
        "publicKey": public,
        "endpoints": [],
        "marketEndpoints": [],
    }
    assert member.post("/api/auth/push", json=sub).json() == {"subscribed": True}
    assert member.post("/api/auth/push", json=sub).json() == {"subscribed": True}
    assert member.post("/api/auth/push", json={**sub, "endpoint": "http://x"}).status_code == 422
    assert member.get("/api/auth/push").json()["endpoints"] == [sub["endpoint"]]

    gone = {**sub, "endpoint": "https://fcm.googleapis.com/fcm/send/gone"}
    assert login("editor").post("/api/auth/push", json=gone).status_code == 200
    sent = []

    class Gone:
        status_code = 410

    def fake(subscription_info, data, **kwargs):
        if subscription_info["endpoint"].endswith("/gone"):
            raise push.WebPushException("gone", response=Gone())
        sent.append((subscription_info["endpoint"], data, kwargs["vapid_claims"]))

    monkeypatch.setattr(push, "webpush", fake)
    assert push.send_reset(db, 22) == {"sent": 0, "removed": 0, "failed": 0, "refused": 0}
    assert member.post("/api/auth/push", json={**sub, "resetHour": 7}).status_code == 422
    assert member.post("/api/auth/push", json={**sub, "resetHour": 22}).status_code == 200
    assert push.send_reset(db, 11) == {"sent": 0, "removed": 1, "failed": 0, "refused": 0}
    assert push.send_reset(db, 22) == {"sent": 1, "removed": 0, "failed": 0, "refused": 0}
    assert sent[0][0] == sub["endpoint"] and "デイリーリセット" in sent[0][1]
    assert json.loads(sent[0][1])["url"] == "/dailies"
    assert sent[0][2] == {"sub": "https://miracleparade.com"}
    assert db.query(PushSubscription).count() == 1

    french = {
        **sub,
        "endpoint": "https://fcm.googleapis.com/fcm/send/fr",
        "locale": "fra",
        "resetHour": 5,
    }
    unknown = {
        **sub,
        "endpoint": "https://fcm.googleapis.com/fcm/send/xx",
        "locale": "xyz",
        "resetHour": 5,
    }
    assert login("admin").post("/api/auth/push", json=french).status_code == 200
    assert login("editor").post("/api/auth/push", json=unknown).status_code == 200
    stored = {row.endpoint: row.locale for row in db.query(PushSubscription).all()}
    assert (stored[french["endpoint"]], stored[unknown["endpoint"]]) == ("fra", "eng")
    del sent[:]
    assert push.send_reset(db, 5) == {"sent": 2, "removed": 0, "failed": 0, "refused": 0}
    assert all(json.loads(data)["title"] == "Daily reset" for _, data, _ in sent)
    for endpoint in (french["endpoint"], unknown["endpoint"]):
        db.query(PushSubscription).filter(PushSubscription.endpoint == endpoint).delete()
    db.commit()

    assert member.post("/api/auth/push/remove", json={"endpoint": sub["endpoint"]}).json() == {
        "subscribed": False
    }
    assert db.query(PushSubscription).count() == 0


def test_next_reset_picks_the_nearest_server():
    from datetime import UTC, datetime

    from app.services import push

    assert push.next_reset(datetime(2026, 12, 6, 10, 59, 0, tzinfo=UTC)) == (60, 11)
    assert push.next_reset(datetime(2026, 12, 6, 11, 0, 0, tzinfo=UTC)) == (11 * 3600, 22)
    assert push.next_reset(datetime(2026, 12, 6, 23, 0, 0, tzinfo=UTC)) == (6 * 3600, 5)


def test_site_stats_are_for_admins_only(anon, login, seeded):
    assert anon.get("/api/editor/site-stats").status_code == 401
    assert login("member").get("/api/editor/site-stats").status_code == 403
    assert login("editor").get("/api/editor/site-stats").status_code == 403
    stats = login("admin").get("/api/editor/site-stats")
    assert stats.status_code == 200, stats.text
    body = stats.json()
    assert body["accounts"]["total"] == 3
    assert body["accounts"]["newToday"] == 3 and body["accounts"]["newThisWeek"] == 3
    assert body["accounts"]["byRole"] == {"member": 1, "editor": 1, "admin": 1}
    assert body["accounts"]["withPlanet"] == 0
    assert body["sessions"] == 3 and body["edits"] == {"pending": 0, "byPeople": 0}
    assert [day["count"] for day in body["signups"]] == [3]


PLAYER = {
    "name": "Mochi",
    "uid": "600123456",
    "server": "asia",
    "starCode": "ASIA-ABCD1234",
    "neighbor": "",
}


def test_player_details_are_saved_with_the_planet(login):
    member = login("member")
    assert "player" not in member.get("/api/auth/planet").json()
    sent = {
        "name": "  Mochi ",
        "uid": " 600123456 ",
        "server": "asia",
        "starCode": " asia-abcd1234 ",
    }
    saved = member.post("/api/auth/planet", json={"name": "Clover Hollow", "player": sent})
    assert saved.status_code == 200 and saved.json()["player"] == PLAYER
    assert member.get("/api/auth/planet").json()["player"] == PLAYER
    assert "player" not in login("editor").get("/api/auth/planet").json()

    partial = member.post("/api/auth/planet", json={"player": {"uid": "123456"}})
    assert partial.json()["player"] == {
        "name": "",
        "uid": "123456",
        "server": "",
        "starCode": "",
        "neighbor": "",
    }


def test_player_details_are_kept_when_a_save_leaves_them_out(login):
    member = login("member")
    member.post("/api/auth/planet", json={"player": PLAYER})
    older_client = member.post("/api/auth/planet", json={"name": "Clover Dell"})
    assert older_client.json()["name"] == "Clover Dell"
    assert older_client.json()["player"] == PLAYER
    assert member.post("/api/auth/planet", json={"player": None}).json()["player"] == PLAYER


def test_an_empty_player_clears_the_details(login, db):
    member = login("member")
    member.post("/api/auth/planet", json={"player": PLAYER})
    cleared = member.post("/api/auth/planet", json={"name": "Clover Hollow", "player": {}})
    assert cleared.status_code == 200 and "player" not in cleared.json()
    assert "player" not in member.get("/api/auth/planet").json()
    blank = {"name": " ", "uid": "", "server": "", "starCode": "  "}
    member.post("/api/auth/planet", json={"player": PLAYER})
    assert "player" not in member.post("/api/auth/planet", json={"player": blank}).json()


def test_player_details_reject_bad_input(login):
    member = login("member")
    for bad in (
        {"name": "x" * 25},
        {"uid": "12345"},
        {"uid": "1234567890123"},
        {"uid": "12a456"},
        {"server": "moon"},
        {"starCode": "a!"},
        {"starCode": "x" * 30},
    ):
        assert member.post("/api/auth/planet", json={"player": bad}).status_code == 422, bad
    assert "player" not in member.get("/api/auth/planet").json()
