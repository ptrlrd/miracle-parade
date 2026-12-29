from sqlalchemy import select

from app.models import Entity
from app.services.editing import SCOPE_COLLECTIONS

URL = "/api/editor/collections/discord/id-{name}"


def public_keys(db, kind, count):
    rows = db.scalars(
        select(Entity.key).where(Entity.kind == kind, Entity.visibility == "public").limit(count)
    ).all()
    assert len(rows) == count
    return rows


def mark_found(member, found):
    saved = member.post("/api/auth/planet", json={"name": "Mossball", "galaxy": "", "found": found})
    assert saved.status_code == 200, saved.text


def test_bot_with_the_scope_reads_totals_for_a_discord_user(login, make_bot, db, seeded):
    member = login("member")
    critters = public_keys(db, "critter", 2)
    furniture = public_keys(db, "furniture", 1)
    found = {key: "critter" for key in critters} | {furniture[0]: "furniture"}
    mark_found(member, found | {"critter.not-a-real-entry": "critter"})

    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS,))
    response = bot.get(URL.format(name="member"))
    assert response.status_code == 200, response.text
    body = response.json()
    by_kind = {row["kind"]: row for row in body["kinds"]}
    assert body["planet"]["name"] == "Mossball"
    assert by_kind["critter"]["found"] == 2
    assert by_kind["furniture"]["found"] == 1
    assert by_kind["recipe"]["found"] == 0
    assert by_kind["critter"]["total"] >= 2
    assert body["found"] == 3
    assert body["total"] == sum(row["total"] for row in body["kinds"])


def test_chest_marks_do_not_change_the_collection_totals(login, make_bot, db, seeded):
    member = login("member")
    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS,))
    found = {public_keys(db, "critter", 1)[0]: "critter"}
    mark_found(member, found)
    before = bot.get(URL.format(name="member")).json()
    assert before["found"] == 1

    islet = "islet.ashen-ore-islet"
    chests = {f"{islet}:chest": "islet", f"{islet}:rare-chest": "islet"}
    assert member.post("/api/auth/planet/found", json={"add": chests}).status_code == 200
    assert bot.get(URL.format(name="member")).json() == before


def test_unknown_discord_users_are_not_found(make_bot, seeded):
    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS,))
    assert bot.get(URL.format(name="nobody")).status_code == 404


def test_only_keys_with_the_scope_may_read(login, make_bot, anon, seeded):
    login("member")
    assert anon.get(URL.format(name="member")).status_code == 401
    assert make_bot(name="editorbot").get(URL.format(name="member")).status_code == 403
    assert login("admin").get(URL.format(name="member")).status_code == 403


def test_a_collections_key_cannot_edit(make_bot, seeded):
    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS,))
    assert bot.get("/api/editor/naming-queue").status_code == 403
    assert bot.get("/api/editor/site-stats").status_code == 403


REPORT = {
    "servers": 3,
    "members": 1200,
    "commandsDay": 41,
    "commandsWeek": 230,
    "topCommands": [["lookup", 90], ["catchnow", 60]],
    "largestServers": [{"name": "Dawntreaders", "members": 900}],
    "latencyMs": 68.8,
    "startedAt": "2026-12-08T05:51:39+00:00",
    "version": "57ef614",
}


def test_the_bot_reports_its_usage_and_admins_see_it(login, make_bot, anon, seeded):
    admin = login("admin")
    assert admin.get("/api/editor/site-stats").json()["discordBot"] is None

    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS,))
    assert bot.post("/api/editor/bot-report", json=REPORT).status_code == 204
    assert bot.post("/api/editor/bot-report", json=REPORT | {"servers": 4}).status_code == 204

    shown = admin.get("/api/editor/site-stats").json()["discordBot"]
    assert shown["servers"] == 4
    assert shown["commandsWeek"] == 230
    assert shown["largestServers"] == [{"name": "Dawntreaders", "members": 900}]
    assert shown["stale"] is False and shown["reportedAt"]


def test_only_the_discord_bot_key_may_report(login, make_bot, anon, seeded):
    assert anon.post("/api/editor/bot-report", json=REPORT).status_code == 401
    assert make_bot(name="editorbot").post("/api/editor/bot-report", json=REPORT).status_code == 403
    bot = make_bot(name="mobai", scopes=(SCOPE_COLLECTIONS,))
    assert bot.post("/api/editor/bot-report", json=REPORT | {"token": "x"}).status_code == 422
    assert bot.post("/api/editor/bot-report", json=REPORT | {"servers": -1}).status_code == 422
