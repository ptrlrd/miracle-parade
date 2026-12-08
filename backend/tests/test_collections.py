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
