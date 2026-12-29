import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.deps import write_limiter
from app.models import OverlayLink, OverlayToken, User
from app.routes import overlay as overlay_routes
from app.services import daily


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


def site_user(member):
    user = member.get("/api/me").json()["user"]
    return {"id": user["id"], "username": user["username"]}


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
    assert body["user"] == site_user(member) and body["found"] == {}
    profile = me(anon, body["token"])
    assert profile.status_code == 200 and profile.json()["user"] == site_user(member)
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


def test_chest_marks_on_an_islet_sync_through_the_overlay(anon, login):
    token, member = signed_in_overlay(anon, login)
    chest, rare = "islet.ashen-ore-islet:chest", "islet.ashen-ore-islet:rare-chest"

    def change(body):
        return anon.post("/v1/overlay/found", json=body, headers=bearer(token))

    saved = change({"add": {chest: "islet", rare: "islet"}})
    assert saved.status_code == 200 and saved.json() == {"found": {chest: "islet", rare: "islet"}}
    assert change({"remove": [rare]}).json() == {"found": {chest: "islet"}}
    assert member.get("/api/auth/planet").json()["found"] == {chest: "islet"}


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
    assert done["user"] == site_user(member)
    assert me(anon, done["token"]).json()["user"] == site_user(member)


def test_whoever_starts_a_port_link_cannot_get_the_token_without_the_grant(anon, login):
    link = start_with_port(anon)
    victim = login("member", "victim")
    victim.post(f"/api/auth/overlay/{link['linkId']}/approve", json={})
    for _ in range(3):
        assert "token" not in poll(anon, link).json()


def test_made_up_link_ids_share_one_limit_per_address(anon, monkeypatch):
    monkeypatch.setattr(overlay_routes, "POLLS_PER_MINUTE", 4)
    link = start(anon)
    held = write_limiter.size()

    def ask(path, ip, link_id, **more):
        body = {"linkId": link_id, "pollSecret": "x", **more}
        return anon.post(f"/v1/overlay/{path}", json=body, headers={"X-Real-IP": ip}).status_code

    flood = [ask("poll", "203.0.113.5", str(uuid.uuid4())) for _ in range(3)]
    flood.append(ask("redeem", "203.0.113.5", str(uuid.uuid4()), grant="x"))
    assert flood == [404] * 4
    assert ask("poll", "203.0.113.5", str(uuid.uuid4())) == 429
    assert ask("redeem", "203.0.113.5", str(uuid.uuid4()), grant="x") == 429
    assert write_limiter.size() == held + 1
    assert poll(anon, link).json() == {"status": "pending"}


def test_starting_links_is_limited_per_address(anon, monkeypatch):
    monkeypatch.setattr(overlay_routes, "LINKS_PER_MINUTE", 2)

    def ask(ip):
        return anon.post("/v1/overlay/link", headers={"X-Real-IP": ip}).status_code

    assert [ask("2001:db8:1:2::1"), ask("2001:db8:1:2::2")] == [200, 200]
    assert ask("2001:db8:1:2::3") == 429
    assert ask("2001:db8:1:3::1") == 200
    assert ask("203.0.113.9") == 200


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


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    def at(moment):
        monkeypatch.setattr(daily, "now", lambda: datetime.fromisoformat(moment))

    at("2026-12-24T06:47:00+00:00")
    return at


def test_the_daily_list_syncs_with_the_site(anon, login):
    token, member = signed_in_overlay(anon, login)
    assert me(anon, token).json()["daily"] == {"day": "", "done": [], "custom": []}
    whole = {
        "day": TODAY,
        "done": ["water", "custom:Feed the koi"],
        "custom": [" Feed the koi "],
    }
    saved = anon.post("/v1/overlay/daily", json=whole, headers=bearer(token))
    assert saved.status_code == 200
    expected = {**whole, "custom": ["Feed the koi"]}
    assert saved.json() == {"daily": expected}
    assert member.get("/api/auth/planet").json()["daily"] == expected
    assert me(anon, token).json()["daily"] == expected
    bad = {"day": "", "done": [], "custom": ["x" * 61]}
    assert anon.post("/v1/overlay/daily", json=bad, headers=bearer(token)).status_code == 422


STARS = "/v1/overlay/stars"
KOI = "critter.starlit-koi"


def stars_of(level, radiant=False):
    return {"level": level, "radiant": radiant}


def test_stars_sync_both_ways_with_the_site(anon, login):
    token, member = signed_in_overlay(anon, login)
    assert me(anon, token).json()["stars"] == {}
    member.post("/api/auth/planet/stars", json={"set": {KOI: stars_of(2)}})
    assert me(anon, token).json()["stars"] == {KOI: stars_of(2)}

    lower = anon.post(STARS, json={"merge": {KOI: stars_of(1, True)}}, headers=bearer(token))
    assert lower.status_code == 200 and lower.headers["cache-control"] == "no-store"
    assert lower.json() == {"stars": {KOI: stars_of(2, True)}}
    undone = anon.post(STARS, json={"set": {KOI: stars_of(1)}}, headers=bearer(token))
    assert undone.json() == {"stars": {KOI: stars_of(1)}}
    assert member.get("/api/auth/planet").json()["stars"] == {KOI: stars_of(1)}
    cleared = anon.post(STARS, json={"set": {KOI: stars_of(0)}}, headers=bearer(token))
    assert cleared.json() == {"stars": {}}


def test_saving_stars_leaves_the_rest_of_the_planet_alone(anon, login):
    token, member = signed_in_overlay(anon, login)
    member.post("/api/auth/planet", json={"name": "Clover", "found": {KOI: "critter"}})
    before = member.get("/api/auth/planet").json()
    anon.post(STARS, json={"merge": {KOI: stars_of(3)}}, headers=bearer(token))
    after = member.get("/api/auth/planet").json()
    assert after.pop("stars") == {KOI: stars_of(3)}
    assert after == before


def test_bad_stars_and_missing_tokens_are_refused(anon, login):
    token, member = signed_in_overlay(anon, login)
    for body in (
        {"set": {KOI: stars_of(4)}},
        {"merge": {"spaceship.one": stars_of(1)}},
        {"merge": {f"critter.{n}": stars_of(1) for n in range(2001)}},
        {"replace": {}},
    ):
        assert anon.post(STARS, json=body, headers=bearer(token)).status_code == 422
    assert anon.post(STARS, json={}).status_code == 401
    assert "stars" not in member.get("/api/auth/planet").json()


DAILY = "/v1/overlay/daily"
TODAY = "2026-12-23"


def change_daily(client, token, **body):
    return client.post(DAILY, json=body, headers=bearer(token))


def site_daily(member, **daily):
    saved = member.post("/api/auth/planet", json={"daily": daily})
    assert saved.status_code == 200, saved.text


def test_an_overlay_tick_keeps_what_the_site_just_saved(anon, login):
    token, member = signed_in_overlay(anon, login)
    site_daily(member, day=TODAY, done=["water", "mail"], custom=["Feed the koi"])
    saved = change_daily(anon, token, day=TODAY, add=["fish", "mail"], remove=["water"])
    assert saved.status_code == 200 and saved.headers["cache-control"] == "no-store"
    expected = {"day": TODAY, "done": ["mail", "fish"], "custom": ["Feed the koi"]}
    assert saved.json() == {"daily": expected}
    assert member.get("/api/auth/planet").json()["daily"] == expected


def test_each_day_keeps_its_own_ticks(anon, login):
    token, member = signed_in_overlay(anon, login)
    site_daily(member, day=TODAY, done=["water"], custom=["Feed the koi"])
    late = change_daily(anon, token, day="2026-12-22", add=["fish"], remove=["water"])
    yesterday = {"day": "2026-12-22", "done": ["fish"]}
    assert late.json()["daily"] == {
        "day": TODAY,
        "done": ["water"],
        "custom": ["Feed the koi"],
        "otherDays": [yesterday],
    }
    next_day = change_daily(anon, token, day="2026-12-24", add=["fish"])
    assert next_day.json()["daily"] == {
        "day": "2026-12-24",
        "done": ["fish"],
        "custom": ["Feed the koi"],
        "otherDays": [{"day": TODAY, "done": ["water"]}, yesterday],
    }


def test_own_tasks_change_one_at_a_time_and_take_their_tick_with_them(anon, login):
    token, member = signed_in_overlay(anon, login)
    site_daily(
        member, day=TODAY, done=["water", "custom:Feed the koi"], custom=["Feed the koi", "Dust"]
    )
    saved = change_daily(anon, token, addCustom=[" Sweep "], removeCustom=["Feed the koi"])
    assert saved.json()["daily"] == {"day": TODAY, "done": ["water"], "custom": ["Dust", "Sweep"]}


def test_a_bad_daily_change_is_refused_and_never_read_as_a_whole_list(anon, login):
    token, member = signed_in_overlay(anon, login)
    before = {"day": TODAY, "done": ["water"], "custom": [f"task {n}" for n in range(20)]}
    site_daily(member, **before)
    for body in (
        {"add": ["fish"]},
        {"day": "soon", "add": ["fish"]},
        {"day": TODAY, "add": [""]},
        {"day": TODAY, "add": ["x" * 81]},
        {"day": TODAY, "add": ["bell\u0007"]},
        {"day": TODAY, "add": ["fish"], "done": []},
        {"day": TODAY, "add": [f"task-{n}" for n in range(80)]},
        {"addCustom": ["one too many"]},
        {"removeCustom": ["x" * 61]},
    ):
        assert change_daily(anon, token, **body).status_code == 422, body
    assert member.get("/api/auth/planet").json()["daily"] == before


def test_an_installed_overlay_can_still_replace_the_whole_list(anon, login):
    token, member = signed_in_overlay(anon, login)
    site_daily(member, day=TODAY, done=["water"], custom=["Dust"])
    assert change_daily(anon, token, day=TODAY, done=["fish"], custom=[]).json() == {
        "daily": {"day": TODAY, "done": ["fish"], "custom": []}
    }


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("daily", {"day": TODAY, "done": ["fish\x00"], "custom": []}),
        ("daily", {"day": TODAY, "done": [], "custom": ["Feed \x00 the koi"]}),
        ("daily", {"day": TODAY, "add": ["fish\x00"]}),
        ("daily", {"addCustom": ["Feed \x00 the koi"]}),
        ("found", {"add": {"critter.\x00": "critter"}}),
        ("found", {"remove": ["critter.\x00"]}),
        ("stars", {"merge": {"critter.\x00": stars_of(1)}}),
        ("cooklist", {"set": {"101": {"servings": 1, "name": "Soup\x00"}}}),
    ],
)
def test_a_nul_from_the_overlay_is_refused_and_nothing_is_saved(anon, login, path, body):
    token, member = signed_in_overlay(anon, login)
    site_daily(member, day=TODAY, done=["water"], custom=["Dust"])
    before = me(anon, token).json()
    refused = anon.post(f"/v1/overlay/{path}", json=body, headers=bearer(token))
    assert refused.status_code == 400
    assert refused.json() == {"detail": "The request body holds a null character (U+0000)."}
    assert refused.headers["access-control-allow-origin"] == "*"
    assert me(anon, token).json() == before


def test_a_site_save_keeps_what_the_overlay_ticked_meanwhile(anon, login):
    token, member = signed_in_overlay(anon, login)
    site_daily(member, day=TODAY, done=["water", "mail"], custom=["Dust"])
    change_daily(anon, token, day=TODAY, add=["fish"], remove=["mail"], addCustom=["Sweep"])
    page_shows = {"day": TODAY, "done": ["water", "mail", "cook"], "custom": ["Dust"]}
    saved = member.post(
        "/api/auth/planet",
        json={
            "name": "Clover",
            "daily": page_shows,
            "dailyChanges": [{"day": TODAY, "add": ["cook"], "remove": ["water"]}],
        },
    )
    assert saved.status_code == 200, saved.text
    expected = {"day": TODAY, "done": ["fish", "cook"], "custom": ["Dust", "Sweep"]}
    assert saved.json()["daily"] == expected and saved.json()["name"] == "Clover"
    assert "dailyChanges" not in saved.json()
    assert me(anon, token).json()["daily"] == expected


def test_a_site_save_without_daily_changes_leaves_the_list_and_a_late_page_changes_no_ticks(
    anon, login
):
    token, member = signed_in_overlay(anon, login)
    change_daily(anon, token, day=TODAY, add=["fish"], addCustom=["Dust"])
    late = [{"day": "2026-12-22", "add": ["water"], "addCustom": ["Sweep"]}]
    stale = {"day": "2026-12-22", "done": ["water"], "custom": []}
    for changes, custom in (([], ["Dust"]), ([{}], ["Dust"]), (late, ["Dust", "Sweep"])):
        saved = member.post("/api/auth/planet", json={"daily": stale, "dailyChanges": changes})
        assert ticks(saved.json()["daily"]) == {TODAY: ["fish"]} | (
            {"2026-12-22": ["water"]} if changes is late else {}
        )
        assert saved.json()["daily"]["custom"] == custom


def test_a_page_loaded_before_the_update_still_saves_its_whole_list(anon, login):
    token, member = signed_in_overlay(anon, login)
    change_daily(anon, token, day=TODAY, add=["fish"])
    site_daily(member, day=TODAY, done=["water"], custom=["Dust"])
    whole = {"day": TODAY, "done": ["water"], "custom": ["Dust"]}
    assert me(anon, token).json()["daily"] == whole


def ticks(saved):
    days = [saved, *saved.get("otherDays", [])]
    return {each["day"]: each["done"] for each in days if each["day"]}


@pytest.fixture(params=["overlay", "site", "whole list", "old page"])
def write(request, anon, login):
    token, member = signed_in_overlay(anon, login)

    def save(day, *done):
        if request.param == "overlay":
            return change_daily(anon, token, day=day, add=list(done))
        if request.param == "whole list":
            return change_daily(anon, token, day=day, done=list(done), custom=[])
        body = {"daily": {"day": day, "done": list(done), "custom": []}}
        if request.param == "site":
            body["dailyChanges"] = [{"day": day, "add": list(done)}]
        return member.post("/api/auth/planet", json=body)

    save.names_refused_days = request.param == "site"
    save.read = lambda: member.get("/api/auth/planet").json()["daily"]
    return save


def test_ticks_for_europe_and_then_america_both_stay(write):
    assert write("2026-12-24", "water").status_code == 200
    assert write("2026-12-23", "glenn", "diy").status_code == 200
    assert ticks(write.read()) == {"2026-12-24": ["water"], "2026-12-23": ["glenn", "diy"]}
    assert write.read()["day"] == "2026-12-23"


def test_a_day_that_has_not_started_anywhere_is_refused(write):
    write("2026-12-23", "water")
    before = write.read()
    for day in ("2026-12-25", "2026-12-26", "2027-12-31", "9999-12-31"):
        refused = write(day, "fish")
        if write.names_refused_days:
            assert refused.status_code == 200 and refused.json()["refusedDays"] == [day]
        else:
            assert refused.status_code == 422, day
    assert write.read() == before


@pytest.mark.parametrize(
    "moment, latest, next_one",
    [
        ("2026-12-24T04:59:59+00:00", "2026-12-23", "2026-12-24"),
        ("2026-12-24T05:00:00+00:00", "2026-12-24", "2026-12-25"),
        ("2026-12-24T23:59:59+00:00", "2026-12-24", "2026-12-25"),
    ],
)
def test_the_latest_day_is_the_one_europe_is_on(write, clock, moment, latest, next_one):
    clock(moment)
    write(latest, "water")
    write(next_one, "early")
    assert ticks(write.read()) == {latest: ["water"]}
    clock(f"{next_one}T12:00:00+00:00")
    assert next_one not in ticks(write.read())


def test_ticks_from_before_yesterday_are_not_stored(write):
    write("2026-12-23", "water")
    before = write.read()
    answer = write("2026-12-21", "fish")
    assert answer.status_code == 200
    assert answer.json().get("refusedDays") == (
        ["2026-12-21"] if write.names_refused_days else None
    )
    assert write.read() == before
    write("2026-12-22", "fish")
    assert ticks(write.read()) == {"2026-12-23": ["water"], "2026-12-22": ["fish"]}


def test_late_ticks_never_push_out_a_day_that_still_runs(write, db):
    user = db.scalars(select(User).where(User.username == "member")).one()
    others = [{"day": f"2026-12-{day}", "done": ["mail"]} for day in (15, 24, 14, 13)]
    user.planet = {
        "daily": {"day": "2026-12-23", "done": ["fish"], "custom": [], "otherDays": others}
    }
    db.commit()
    write("2026-12-22", "late")
    kept = ticks(write.read())
    assert sorted(kept) == ["2026-12-15", "2026-12-22", "2026-12-23", "2026-12-24"]
    assert kept["2026-12-23"] == ["fish"] and kept["2026-12-24"] == ["mail"]


def test_a_refused_day_from_the_site_takes_nothing_else_with_it(login):
    member = login("member")
    changes = [
        {"day": "2026-12-27", "add": ["water"]},
        {"day": "2026-12-24", "add": ["fish"]},
        {"addCustom": ["Dust"]},
    ]
    saved = member.post("/api/auth/planet", json={"name": "Clover", "dailyChanges": changes})
    assert saved.status_code == 200 and saved.json()["refusedDays"] == ["2026-12-27"]
    account = member.get("/api/auth/planet").json()
    assert account["name"] == "Clover" and "refusedDays" not in account
    assert account["daily"] == {"day": "2026-12-24", "done": ["fish"], "custom": ["Dust"]}


def test_the_reset_starts_a_new_day_and_a_late_tick_leaves_it_alone(write, clock):
    clock("2026-12-24T10:59:59+00:00")
    write("2026-12-23", "water")
    clock("2026-12-24T11:00:00+00:00")
    write("2026-12-24", "fish")
    clock("2026-12-24T22:00:01+00:00")
    write("2026-12-23", "mail")
    saved = write.read()
    assert (saved["day"], saved["done"]) == ("2026-12-24", ["fish"])
    assert "mail" in ticks(saved)["2026-12-23"]


def test_an_account_stuck_in_the_future_heals(write, db):
    user = db.scalars(select(User).where(User.username == "member")).one()
    past = [{"day": "2026-12-23", "done": ["mail"]}]
    poisoned = {"day": "9999-12-31", "done": ["x"], "custom": ["Dust"], "otherDays": past}
    user.planet = {"daily": poisoned}
    db.commit()
    healed = write.read()
    assert healed == {**past[0], "custom": ["Dust"]}
    assert write("2026-12-24", "water").status_code == 200
    assert ticks(write.read()) == {"2026-12-24": ["water"], "2026-12-23": ["mail"]}
    db.refresh(user)
    assert "9999" not in str(user.planet)


def test_only_the_last_four_days_are_kept(write, clock):
    for day in range(19, 25):
        clock(f"2026-12-{day}T12:00:00+00:00")
        write(f"2026-12-{day}", "water")
    assert list(ticks(write.read())) == [f"2026-12-{day}" for day in (24, 23, 22, 21)]


def test_an_empty_overlay_change_leaves_the_list_and_a_whole_one_needs_both_parts(anon, login):
    token, member = signed_in_overlay(anon, login)
    site_daily(member, day=TODAY, done=["water"], custom=["Dust"])
    before = me(anon, token).json()["daily"]
    for body in ({}, {"day": TODAY}, {"add": []}):
        same = change_daily(anon, token, **body)
        assert same.status_code == 200 and same.json() == {"daily": before}, body
    for body in ({"day": TODAY, "done": []}, {"custom": []}):
        assert change_daily(anon, token, **body).status_code == 422, body
    assert me(anon, token).json()["daily"] == before


def test_a_bad_daily_change_from_the_site_saves_nothing(login):
    member = login("member")
    member.post("/api/auth/planet", json={"name": "Before"})
    for changes in ({"add": ["fish"]}, {"day": "soon"}, {"done": []}, {"addCustom": ["x" * 61]}):
        body = {"name": "After", "dailyChanges": [changes]}
        assert member.post("/api/auth/planet", json=body).status_code == 422, changes
    assert member.get("/api/auth/planet").json()["name"] == "Before"
