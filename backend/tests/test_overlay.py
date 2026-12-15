import uuid
from datetime import UTC, datetime, timedelta

from app.models import OverlayLink, OverlayToken


def start(client):
    response = client.post("/v1/overlay/link")
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    return response.json()


def poll(client, link):
    return client.post(
        "/v1/overlay/poll", json={"linkId": link["linkId"], "pollSecret": link["pollSecret"]}
    )


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def approve(member, link, code=None):
    return member.post(
        f"/api/auth/overlay/{link['linkId']}/approve", json={"code": code or link["code"]}
    )


def me(client, token):
    return client.post("/v1/overlay/me", headers=bearer(token))


def signed_in_overlay(anon, login, name="member"):
    link = start(anon)
    member = login("member", name)
    assert approve(member, link).status_code == 200
    done = poll(anon, link).json()
    assert done["status"] == "done"
    return done["token"], member


def test_overlay_signs_in_through_the_site(anon, login):
    link = start(anon)
    assert link["loginUrl"].endswith(f"/overlay-link?link={link['linkId']}")
    assert len(link["code"]) == 7 and link["code"][3] == "-"
    assert poll(anon, link).json() == {"status": "pending"}

    page = anon.get(f"/api/auth/overlay/{link['linkId']}").json()
    assert page["status"] == "pending" and "code" not in page

    member = login("member")
    assert approve(member, link, link["code"].lower().replace("-", " ")).status_code == 200
    assert anon.get(f"/api/auth/overlay/{link['linkId']}").json()["status"] == "approved"

    done = poll(anon, link)
    assert done.headers["cache-control"] == "no-store"
    body = done.json()
    assert body["status"] == "done" and body["token"].startswith("mpo_")
    assert body["user"]["username"] == "member" and body["found"] == {}
    profile = me(anon, body["token"])
    assert profile.status_code == 200 and profile.json()["user"] == {"username": "member"}
    assert profile.headers["cache-control"] == "no-store"


def test_poll_needs_the_secret(anon):
    link = start(anon)
    wrong = anon.post("/v1/overlay/poll", json={"linkId": link["linkId"], "pollSecret": "nope"})
    assert wrong.status_code == 404
    unknown = anon.post("/v1/overlay/poll", json={"linkId": "not-a-uuid", "pollSecret": "x"})
    assert unknown.status_code == 404


def test_approve_needs_a_site_session_and_csrf(anon, login, make_bot):
    link = start(anon)
    path = f"/api/auth/overlay/{link['linkId']}/approve"
    assert anon.post(path, json={"code": link["code"]}).status_code == 401
    member = login("member")
    no_csrf = member.client.post(path, json={"code": link["code"]})
    assert no_csrf.status_code == 403
    bot = make_bot()
    assert bot.post(path, json={"code": link["code"]}).status_code == 403
    assert poll(anon, link).json() == {"status": "pending"}


def test_a_link_belongs_to_the_first_account_that_approves_it(anon, login):
    link = start(anon)
    first = login("member", "first")
    second = login("member", "second")
    assert approve(first, link).status_code == 200
    assert approve(first, link).status_code == 200
    assert approve(second, link).status_code == 409
    assert poll(anon, link).json()["user"]["username"] == "first"


def test_expired_links_cannot_be_approved(anon, login, db):
    link = start(anon)
    row = db.get(OverlayLink, uuid.UUID(link["linkId"]))
    row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    assert poll(anon, link).json() == {"status": "expired"}
    member = login("member")
    assert approve(member, link).status_code == 422
    assert anon.get(f"/api/auth/overlay/{link['linkId']}").json()["status"] == "expired"


def test_found_marks_sync_with_the_site_planet(anon, login):
    token, member = signed_in_overlay(anon, login)
    member.post("/api/auth/planet", json={"found": {"neighbor.mochi": "neighbor"}})

    assert me(anon, token).json()["found"] == {"neighbor.mochi": "neighbor"}

    saved = anon.post(
        "/v1/overlay/found",
        json={"add": {"critter.41001": "critter"}, "remove": ["neighbor.mochi"]},
        headers=bearer(token),
    )
    assert saved.status_code == 200 and saved.json() == {"found": {"critter.41001": "critter"}}
    assert member.get("/api/auth/planet").json()["found"] == {"critter.41001": "critter"}

    for bad in ({"add": {"critter.1": "spaceship"}}, {"add": {"": "critter"}}):
        assert anon.post("/v1/overlay/found", json=bad, headers=bearer(token)).status_code == 422


def test_overlay_tokens_only_open_overlay_routes(anon, login):
    token, _member = signed_in_overlay(anon, login)
    assert anon.get("/api/me", headers=bearer(token)).status_code == 401
    assert anon.get("/api/auth/planet", headers=bearer(token)).status_code == 401
    assert me(anon, "mpk_whatever").status_code == 401
    assert anon.post("/v1/overlay/me").status_code == 401


def test_sign_out_and_expiry_end_the_token(anon, login, db):
    token, _member = signed_in_overlay(anon, login)
    assert anon.post("/v1/overlay/signout", headers=bearer(token)).status_code == 204
    assert me(anon, token).status_code == 401

    second, _ = signed_in_overlay(anon, login, "again")
    row = db.query(OverlayToken).filter(OverlayToken.revoked_at.is_(None)).one()
    db.refresh(row)
    row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    assert me(anon, second).status_code == 401


def test_using_a_token_keeps_it_alive(anon, login, db):
    token, _member = signed_in_overlay(anon, login)
    row = db.query(OverlayToken).one()
    row.expires_at = datetime.now(UTC) + timedelta(days=1)
    db.commit()
    assert me(anon, token).status_code == 200
    db.expire_all()
    assert db.query(OverlayToken).one().expires_at > datetime.now(UTC) + timedelta(days=80)


def test_public_api_answers_preflight(anon):
    response = anon.options(
        "/v1/overlay/me",
        headers={
            "Origin": "overwolf-extension://abc",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert response.status_code == 204
    assert response.headers["access-control-allow-origin"] == "*"
    assert "authorization" in response.headers["access-control-allow-headers"]


def test_a_wrong_code_is_refused_and_five_burn_the_link(anon, login):
    link = start(anon)
    member = login("member")
    for _ in range(4):
        assert approve(member, link, "AAA-AAA").status_code == 422
    assert poll(anon, link).json() == {"status": "pending"}
    assert approve(member, link, "AAA-AAA").status_code == 422
    assert approve(member, link).status_code == 422
    assert poll(anon, link).json() == {"status": "expired"}


def test_a_lost_poll_answer_can_be_fetched_again_once(anon, login, db):
    link = start(anon)
    member = login("member")
    assert approve(member, link).status_code == 200
    first = poll(anon, link).json()["token"]
    second = poll(anon, link).json()["token"]
    assert first != second
    assert me(anon, first).status_code == 401
    assert me(anon, second).status_code == 200
    row = db.get(OverlayLink, uuid.UUID(link["linkId"]))
    row.claimed_at = datetime.now(UTC) - timedelta(minutes=5)
    db.commit()
    assert poll(anon, link).json() == {"status": "expired"}


def test_the_site_can_sign_out_every_overlay(anon, login):
    token, member = signed_in_overlay(anon, login)
    assert member.get("/api/auth/overlay/tokens").json() == {"active": 1}
    assert member.client.post("/api/auth/overlay/revoke-all").status_code == 403
    assert member.post("/api/auth/overlay/revoke-all").status_code == 204
    assert me(anon, token).status_code == 401
    assert member.get("/api/auth/overlay/tokens").json() == {"active": 0}


def test_tokens_end_a_year_after_sign_in(anon, login, db):
    token, _member = signed_in_overlay(anon, login)
    row = db.query(OverlayToken).one()
    row.created_at = datetime.now(UTC) - timedelta(days=366)
    db.commit()
    assert me(anon, token).status_code == 401


def start_with_port(client, port=51731):
    response = client.post("/v1/overlay/link", json={"port": port})
    assert response.status_code == 200, response.text
    return response.json()


def redeem(client, link, grant):
    return client.post(
        "/v1/overlay/redeem",
        json={"linkId": link["linkId"], "pollSecret": link["pollSecret"], "grant": grant},
    )


def test_a_port_link_hands_the_grant_to_the_browser_without_a_code(anon, login):
    link = start_with_port(anon)
    assert anon.get(f"/api/auth/overlay/{link['linkId']}").json()["handoff"] is True
    member = login("member")
    approved = member.post(f"/api/auth/overlay/{link['linkId']}/approve", json={})
    assert approved.status_code == 200
    handoff = approved.json()["handoff"]
    assert handoff["port"] == 51731 and handoff["grant"]

    assert poll(anon, link).json() == {"status": "approved"}
    assert redeem(anon, link, "wrong").status_code == 404
    done = redeem(anon, link, handoff["grant"]).json()
    assert done["status"] == "done" and done["token"].startswith("mpo_")
    assert me(anon, done["token"]).json()["user"] == {"username": "member"}


def test_whoever_starts_a_port_link_cannot_get_the_token_without_the_grant(anon, login):
    link = start_with_port(anon)
    victim = login("member", "victim")
    victim.post(f"/api/auth/overlay/{link['linkId']}/approve", json={})
    for _ in range(3):
        assert "token" not in poll(anon, link).json()


def test_port_links_reject_odd_ports(anon):
    for port in (0, 80, 70000):
        assert anon.post("/v1/overlay/link", json={"port": port}).status_code == 422


def test_a_port_link_falls_back_to_the_code_when_the_handoff_is_blocked(anon, login):
    link = start_with_port(anon)
    member = login("member")
    member.post(f"/api/auth/overlay/{link['linkId']}/approve", json={})
    assert poll(anon, link).json() == {"status": "approved"}
    assert approve(member, link, "AAA-AAA").status_code == 422
    assert approve(member, link).status_code == 200
    done = poll(anon, link).json()
    assert done["status"] == "done" and done["token"].startswith("mpo_")
    assert anon.get(f"/api/auth/overlay/{link['linkId']}").json()["status"] == "claimed"


def test_the_daily_list_syncs_with_the_site(anon, login):
    token, member = signed_in_overlay(anon, login)
    assert me(anon, token).json()["daily"] == {"day": "", "done": [], "custom": []}
    daily = {
        "day": "2026-12-14",
        "done": ["water", "custom:Feed the koi"],
        "custom": [" Feed the koi "],
    }
    saved = anon.post("/v1/overlay/daily", json=daily, headers=bearer(token))
    assert saved.status_code == 200
    expected = {**daily, "custom": ["Feed the koi"]}
    assert saved.json() == {"daily": expected}
    assert member.get("/api/auth/planet").json()["daily"] == expected
    assert me(anon, token).json()["daily"] == expected
    bad = {"day": "", "done": [], "custom": ["x" * 61]}
    assert anon.post("/v1/overlay/daily", json=bad, headers=bearer(token)).status_code == 422
