from sqlalchemy import select

from app.models import ApiKey, User, UserSession
from app.security import sha256
from tests.conftest import sign_in
from tests.data import UNNAMED_KEY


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
    assert user.post("/api/auth/logout").status_code == 204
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
    assert member.get("/api/auth/planet").json() == {"name": "", "galaxy": "", "found": {}}
    body = {
        "name": "  Clover Hollow ",
        "galaxy": "planetoid.hexia",
        "found": {"neighbor.mochi": "neighbor", "critter.starlit-koi": "critter"},
    }
    saved = member.post("/api/auth/planet", json=body)
    assert saved.status_code == 200 and saved.json()["name"] == "Clover Hollow"
    assert member.get("/api/auth/planet").json() == {**body, "name": "Clover Hollow"}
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
