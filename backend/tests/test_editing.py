import uuid

import pytest
from sqlalchemy import select

from app.models import Entity, Revision
from app.services import editing
from tests.data import UNNAMED_KEY
from tests.test_public import assert_no_leak

KOI = "/api/editor/entities/critter.starlit-koi"
UNNAMED = f"/api/editor/entities/{UNNAMED_KEY}"


def entity(db, key: str) -> Entity:
    db.expire_all()
    return db.scalars(select(Entity).where(Entity.key == key)).one()


def test_anonymous_cannot_write_and_members_can_only_suggest(anon, login, seeded, db):
    edit = {"description": {"eng": "Vandalised."}}
    assert anon.post(f"{KOI}/edits", json=edit).status_code == 401
    assert anon.get("/api/editor/naming-queue").status_code == 401
    member = login("member")
    assert member.post(f"{KOI}/visibility", json={"visibility": "held"}).status_code == 403
    assert member.get("/api/editor/review-queue").status_code == 403
    for url in ["/api/editor/naming-queue", f"{KOI}/history", KOI]:
        assert member.get(url).status_code == 200, url
    sent = member.post(f"{KOI}/edits", json=edit)
    assert sent.status_code == 201 and sent.json()["status"] == "pending"
    assert entity(db, "critter.starlit-koi").description["eng"] != "Vandalised."


def test_roles_are_enforced_in_the_service_layer_too(seeded, db):
    member = editing.Actor(uuid.uuid4(), "member")
    admin_bot = editing.Actor(uuid.uuid4(), "admin", is_bot=True, scopes=frozenset(["edits:write"]))
    for actor in (member, admin_bot):
        with pytest.raises(editing.Forbidden):
            editing.set_visibility(db, actor, "critter.starlit-koi", "held")
        with pytest.raises(editing.Forbidden):
            editing.approve(db, actor, uuid.uuid4())
        with pytest.raises(editing.Forbidden):
            editing.reject(db, actor, uuid.uuid4(), "no")
        with pytest.raises(editing.Forbidden):
            editing.revert(db, actor, uuid.uuid4())
        with pytest.raises(editing.Forbidden):
            editing.review_queue(db, actor)


def test_a_member_cannot_flood_the_review_queue(login, seeded, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "max_pending_per_member", 2)
    member = login("member")
    for n in range(2):
        sent = member.post(f"{KOI}/edits", json={"description": {"eng": f"Try {n}."}})
        assert sent.status_code == 201
    refused = member.post(f"{KOI}/edits", json={"description": {"eng": "Try 3."}})
    assert refused.status_code == 409
    editor = login("editor")
    for n in range(3):
        sent = editor.post(f"{KOI}/edits", json={"description": {"eng": f"Edit {n}."}})
        assert sent.status_code == 201 and sent.json()["status"] == "approved"


def test_suggestions_and_decisions_are_announced_in_discord(login, seeded, monkeypatch):
    from app.config import get_settings
    from app.services import notify

    sent = []
    monkeypatch.setattr(get_settings(), "discord_review_webhook_url", "https://discord.test/hook")
    monkeypatch.setattr(notify.httpx, "post", lambda url, json, timeout: sent.append(json) or Ok())

    member, editor = login("member"), login("editor")
    edit = {"description": {"eng": "Shimmers."}, "comment": "Seen in game @everyone"}
    revision = member.post(f"{KOI}/edits", json=edit).json()
    assert len(sent) == 1
    text = sent[0]["content"]
    assert "**member** suggested an edit to the critter **Starlit Koi** (description)." in text
    assert "> Seen in game @everyone" in text and "/contribute/review" in text
    assert sent[0]["allowed_mentions"] == {"parse": []}

    editor.post(f"{KOI}/edits", json={"notes": {"eng": "Direct."}})
    assert len(sent) == 1

    editor.post(f"/api/editor/edits/{revision['id']}/approve")
    assert (
        "**editor** approved the suggestion by **member** for **Starlit Koi**."
        in sent[1]["content"]
    )

    guide = {"name": {"eng": "Fishing Basics"}, "notes": {"eng": "Cast."}}
    made = member.post("/api/editor/guides", json=guide).json()
    assert "suggested a new guide **Fishing Basics**" in sent[2]["content"]
    editor.post(f"/api/editor/edits/{made['revision']['id']}/reject", json={"note": "Too short."})
    assert "declined the suggestion by **member** for **Fishing Basics**" in sent[3]["content"]
    assert "> Too short." in sent[3]["content"]


class Ok:
    def raise_for_status(self):
        return None


def test_editor_edit_is_pending_and_invisible_until_approved(anon, login, seeded):
    editor, senior = login("member"), login("editor")
    response = editor.post(
        f"{KOI}/edits",
        json={"description": {"eng": "Shimmers at night."}, "override": {"sellPrice": 500}},
    )
    assert response.status_code == 201
    revision = response.json()
    assert revision["status"] == "pending"
    assert {d["path"]: (d["before"], d["after"]) for d in revision["diff"]} == {
        "description.eng": ("A graceful koi whose scales shimmer.", "Shimmers at night."),
        "override.sellPrice": (None, 500),
    }

    public = anon.get("/api/critter/starlit-koi").json()
    assert public["description"]["eng"] == "A graceful koi whose scales shimmer."
    assert public["sellPrice"] == {"game": 450, "value": 450}
    assert [u["id"] for u in anon.get("/api/updates").json()] == ["upd-001"]

    assert [r["id"] for r in editor.get("/api/editor/edits/mine").json()] == [revision["id"]]
    assert editor.get("/api/editor/edits/mine?status=approved").json() == []
    assert [r["id"] for r in senior.get("/api/editor/review-queue").json()] == [revision["id"]]
    assert editor.get("/api/editor/review-queue").status_code == 403
    assert editor.post(f"/api/editor/edits/{revision['id']}/approve").status_code == 403

    approved = senior.post(f"/api/editor/edits/{revision['id']}/approve", json={"note": "ok"})
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"
    assert approved.json()["reviewer"]["username"] == "editor"
    public = anon.get("/api/critter/starlit-koi").json()
    assert public["description"]["eng"] == "Shimmers at night."
    assert public["sellPrice"] == {"game": 450, "override": 500, "value": 500}
    newest = anon.get("/api/updates").json()[0]
    assert (newest["change"], newest["entity"]["id"]) == ("corrected", "critter.starlit-koi")
    assert senior.get("/api/editor/review-queue").json() == []
    assert senior.post(f"/api/editor/edits/{revision['id']}/approve").status_code == 409


def test_rejected_edit_needs_a_note_and_never_goes_live(anon, login, seeded):
    editor, admin = login("member"), login("admin")
    revision = editor.post(f"{KOI}/edits", json={"name": {"eng": "Starlight Koi"}}).json()
    assert admin.post(f"/api/editor/edits/{revision['id']}/reject", json={}).status_code == 422
    rejected = admin.post(
        f"/api/editor/edits/{revision['id']}/reject", json={"note": "Not the in-game name."}
    ).json()
    assert (rejected["status"], rejected["reviewNote"]) == ("rejected", "Not the in-game name.")
    assert anon.get("/api/critter/starlit-koi").json()["name"]["eng"] == "Starlit Koi"
    assert admin.post(f"/api/editor/edits/{revision['id']}/approve").status_code == 409
    mine = editor.get("/api/editor/edits/mine").json()
    assert mine[0]["reviewNote"] == "Not the in-game name."


def test_senior_and_admin_edits_are_live_at_once(anon, login, seeded):
    for role, text in [("editor", "Senior text."), ("admin", "Admin text.")]:
        user = login(role)
        revision = user.post(
            f"{KOI}/edits", json={"description": {"eng": text}, "comment": "seen in game"}
        ).json()
        assert revision["status"] == "approved"
        assert revision["comment"] == "seen in game"
        assert revision["author"]["username"] == role
        assert anon.get("/api/critter/starlit-koi").json()["description"]["eng"] == text


def test_bot_edit_is_always_pending_whatever_its_role(anon, login, make_bot, seeded, db):
    for role in ["member", "editor", "admin"]:
        bot = make_bot(role=role, name=f"bot-{role}")
        response = bot.post(f"{KOI}/edits", json={"notes": {"eng": f"Note from {role} bot."}})
        assert response.status_code == 201
        revision = response.json()
        assert (revision["status"], revision["byBot"]) == ("pending", True)
        assert "notes" not in anon.get("/api/critter/starlit-koi").json()
        assert bot.post(f"/api/editor/edits/{revision['id']}/approve").status_code == 403
        assert bot.post(f"{KOI}/visibility", json={"visibility": "held"}).status_code == 403
        assert bot.get("/api/editor/review-queue").status_code == 403
    assert {r.status for r in db.scalars(select(Revision))} == {"pending"}
    senior = login("editor")
    queue = senior.get("/api/editor/review-queue").json()
    assert len(queue) == 3
    assert senior.post(f"/api/editor/edits/{queue[0]['id']}/approve").status_code == 200
    assert "notes" in anon.get("/api/critter/starlit-koi").json()


def test_naming_queue_lists_unnamed_entities_with_their_facts(login, seeded):
    editor = login("member")
    queue = editor.get("/api/editor/naming-queue").json()
    assert queue["total"] == 1
    item = queue["items"][0]
    assert item["id"] == item["gameId"] == UNNAMED_KEY
    assert item["visibility"] == "unnamed" and item["name"] == {}
    assert item["category"] == "fish"
    assert item["sellPrice"] == {"game": 77, "value": 77}
    assert editor.get("/api/editor/naming-queue?kind=critter").json()["total"] == 1
    assert editor.get("/api/editor/naming-queue?kind=crop").json()["total"] == 0
    assert editor.get("/api/editor/naming-queue?kind=bogus").status_code == 422


def test_naming_an_unnamed_entity_publishes_it_on_approval(anon, login, seeded):
    editor, senior = login("member"), login("editor")
    revision = editor.post(
        f"{UNNAMED}/edits",
        json={
            "name": {"eng": "Glass Minnow", "jpn": "ガラスメダカ"},
            "description": {"eng": "Tiny."},
        },
    ).json()
    assert revision["status"] == "pending"
    assert anon.get("/api/critter/glass-minnow").status_code == 404
    assert_no_leak(anon)

    approved = senior.post(f"/api/editor/edits/{revision['id']}/approve").json()
    paths = {d["path"]: d["after"] for d in approved["diff"]}
    assert paths["visibility"] == "public" and paths["slug"] == "glass-minnow"
    public = anon.get("/api/critter/glass-minnow").json()
    assert public["visibility"] == "public"
    assert public["name"] == {"eng": "Glass Minnow", "jpn": "ガラスメダカ"}
    assert public["gameId"] == UNNAMED_KEY and public["addedInPatch"] == "0.3"
    assert "internalTag" not in public
    assert "glass-minnow" in anon.get("/api/slugs").json()["slugs"]["gallery"]
    newest = anon.get("/api/updates").json()[0]
    assert (newest["change"], newest["patch"], newest["target"]["slug"]) == (
        "added",
        "0.3",
        "glass-minnow",
    )
    assert editor.get("/api/editor/naming-queue").json()["total"] == 0


def test_a_name_without_english_does_not_publish(anon, login, seeded, db):
    senior = login("editor")
    revision = senior.post(f"{UNNAMED}/edits", json={"name": {"jpn": "ガラスメダカ"}}).json()
    assert revision["status"] == "approved"
    assert entity(db, UNNAMED_KEY).visibility == "unnamed"
    assert anon.get("/api/critter?q=ガラス&locale=jpn").json() == []


def test_dormant_cannot_be_published_by_any_edit(anon, login, seeded, db):
    editor, senior, admin = login("member"), login("editor"), login("admin")
    dormant = "/api/editor/entities/critter.void-ray"
    assert editor.get(dormant).status_code == 404
    assert editor.post(f"{dormant}/edits", json={"name": {"eng": "Void Manta"}}).status_code == 404
    revision = senior.post(f"{dormant}/edits", json={"name": {"eng": "Void Manta"}}).json()
    assert revision["status"] == "approved"
    assert entity(db, "critter.void-ray").visibility == "dormant"
    for user in (senior, admin):
        for target in ("public", "unnamed", "held"):
            response = user.post(f"{dormant}/visibility", json={"visibility": target})
            assert response.status_code == 409, (target, response.text)
    assert entity(db, "critter.void-ray").visibility == "dormant"
    assert anon.get("/api/critter/void-manta").status_code == 404
    assert anon.get("/api/critter/void-ray").status_code == 404


def test_reverting_a_move_to_dormant_cannot_lift_it_either(login, seeded, db):
    senior = login("editor")
    hide = senior.post(f"{KOI}/visibility", json={"visibility": "dormant"}).json()
    assert entity(db, "critter.starlit-koi").visibility == "dormant"
    assert senior.post(f"/api/editor/revisions/{hide['id']}/revert").status_code == 409
    assert entity(db, "critter.starlit-koi").visibility == "dormant"


def test_only_senior_and_admin_change_release_state(anon, login, seeded, db):
    editor, senior = login("member"), login("editor")
    throne = "/api/editor/entities/furniture.nebula-throne"
    assert editor.post(f"{KOI}/visibility", json={"visibility": "held"}).status_code == 403
    assert editor.get(throne).status_code == 404

    senior.post(f"{throne}/edits", json={"description": {"eng": "Confirmed in game."}})
    assert entity(db, "furniture.nebula-throne").visibility == "held"
    assert anon.get("/api/furniture/nebula-throne").status_code == 404

    released = senior.post(f"{throne}/visibility", json={"visibility": "public", "comment": "seen"})
    assert released.status_code == 200 and released.json()["action"] == "visibility"
    assert anon.get("/api/furniture/nebula-throne").status_code == 200
    assert anon.get("/api/recipe/nebula-throne-recipe").status_code == 200

    senior.post(f"{KOI}/visibility", json={"visibility": "held"})
    assert anon.get("/api/critter/starlit-koi").status_code == 404
    assert anon.get("/api/updates").json()[0]["entity"]["id"] != "critter.starlit-koi"
    assert senior.post(f"{KOI}/visibility", json={"visibility": "bogus"}).status_code == 422


def test_an_entity_cannot_be_public_without_an_english_name(login, seeded, db):
    senior, editor = login("editor"), login("member")
    response = senior.post(f"{UNNAMED}/visibility", json={"visibility": "public"})
    assert response.status_code == 422
    assert entity(db, UNNAMED_KEY).visibility == "unnamed"
    assert editor.post(f"{KOI}/edits", json={"name": {"eng": None}}).status_code == 422
    assert senior.post(f"{KOI}/edits", json={"name": {"eng": "  "}}).status_code == 422


def test_history_lists_every_revision_with_author_time_comment_and_diff(login, seeded):
    editor, senior = login("member"), login("editor")
    first = editor.post(
        f"{KOI}/edits", json={"override": {"sellPrice": 500}, "comment": "checked the shop"}
    ).json()
    senior.post(f"/api/editor/edits/{first['id']}/approve")
    senior.post(f"{KOI}/edits", json={"notes": {"eng": "Only at night."}})
    history = senior.get(f"{KOI}/history").json()
    assert [(r["action"], r["status"], r["author"]["username"]) for r in history] == [
        ("edit", "approved", "editor"),
        ("edit", "approved", "member"),
    ]
    oldest = history[-1]
    assert oldest["comment"] == "checked the shop" and oldest["createdAt"]
    (change,) = oldest["diff"]
    assert (change["path"], change["before"], change["after"]) == ("override.sellPrice", None, 500)
    assert isinstance(change["game"], int)
    assert editor.get(f"{KOI}/history").status_code == 200


def test_revert_restores_the_old_state_as_a_new_revision(anon, login, seeded, db):
    editor, senior = login("member"), login("editor")
    edit = senior.post(
        f"{KOI}/edits",
        json={"override": {"sellPrice": 999}, "description": {"eng": "Wrong text."}},
    ).json()
    assert anon.get("/api/critter/starlit-koi").json()["sellPrice"]["value"] == 999
    assert anon.get("/api/updates").json()[0]["change"] == "corrected"

    assert editor.post(f"/api/editor/revisions/{edit['id']}/revert").status_code == 403
    response = senior.post(
        f"/api/editor/revisions/{edit['id']}/revert", json={"comment": "mistake"}
    )
    assert response.status_code == 200
    revert = response.json()
    assert (revert["action"], revert["status"], revert["revertsId"]) == (
        "revert",
        "approved",
        edit["id"],
    )
    assert revert["comment"] == "mistake" and revert["id"] != edit["id"]
    assert {d["path"]: d["after"] for d in revert["diff"]} == {
        "override.sellPrice": None,
        "description.eng": "A graceful koi whose scales shimmer.",
    }

    public = anon.get("/api/critter/starlit-koi").json()
    assert public["sellPrice"] == {"game": 450, "value": 450}
    assert public["description"]["eng"] == "A graceful koi whose scales shimmer."
    assert [u["id"] for u in anon.get("/api/updates").json()] == ["upd-001"]

    history = senior.get(f"{KOI}/history").json()
    assert [(r["action"], r["status"]) for r in history] == [
        ("revert", "approved"),
        ("edit", "reverted"),
    ]
    assert senior.post(f"/api/editor/revisions/{edit['id']}/revert").status_code == 409
    assert senior.post(f"/api/editor/revisions/{revert['id']}/revert").status_code == 200
    assert anon.get("/api/critter/starlit-koi").json()["sellPrice"]["value"] == 999
    assert len(db.scalars(select(Revision)).all()) == 3


def test_reverting_a_naming_takes_the_entity_back_out_of_public(anon, login, seeded, db):
    senior = login("editor")
    naming = senior.post(f"{UNNAMED}/edits", json={"name": {"eng": "Glass Minnow"}}).json()
    assert anon.get("/api/critter/glass-minnow").status_code == 200
    assert senior.post(f"/api/editor/revisions/{naming['id']}/revert").status_code == 200
    assert entity(db, UNNAMED_KEY).visibility == "unnamed"
    assert entity(db, UNNAMED_KEY).name == {}
    assert anon.get("/api/critter/glass-minnow").status_code == 404
    assert "glass-minnow" not in str(anon.get("/api/slugs").json())
    assert all(u["entity"]["id"] != UNNAMED_KEY for u in anon.get("/api/updates").json())


def test_revert_is_refused_when_a_later_revision_touched_the_same_field(login, seeded):
    senior = login("editor")
    first = senior.post(f"{KOI}/edits", json={"override": {"sellPrice": 500}}).json()
    senior.post(f"{KOI}/edits", json={"override": {"sellPrice": 600}})
    assert senior.post(f"/api/editor/revisions/{first['id']}/revert").status_code == 409
    assert [r["status"] for r in senior.get(f"{KOI}/history").json()] == ["approved", "approved"]


def test_a_pending_edit_cannot_be_reverted(login, seeded):
    editor, senior = login("member"), login("editor")
    pending = editor.post(f"{KOI}/edits", json={"notes": {"eng": "x"}}).json()
    assert senior.post(f"/api/editor/revisions/{pending['id']}/revert").status_code == 409


def test_human_edit_locks_the_locale_per_field(login, seeded, db):
    editor, senior = login("member"), login("editor")
    assert entity(db, "critter.starlit-koi").locale_locks == {}
    revision = editor.post(
        f"{KOI}/edits", json={"description": {"jpn": "夜空のようなコイ。"}}
    ).json()
    assert entity(db, "critter.starlit-koi").locale_locks == {}
    senior.post(f"/api/editor/edits/{revision['id']}/approve")
    assert entity(db, "critter.starlit-koi").locale_locks == {"description": ["jpn"]}
    senior.post(f"{KOI}/edits", json={"name": {"jpn": "ほしゴイ"}, "notes": {"eng": "Night only."}})
    assert entity(db, "critter.starlit-koi").locale_locks == {
        "description": ["jpn"],
        "name": ["jpn"],
        "notes": ["eng"],
    }
    assert senior.get(KOI).json()["localeLocks"]["name"] == ["jpn"]
    senior.post(
        "/api/editor/entities/planetoid.pearl-shoal/edits",
        json={"override": {"unlock": {"eng": "Open from the start.", "jpn": "最初から。"}}},
    )
    assert entity(db, "planetoid.pearl-shoal").locale_locks == {"unlock": ["jpn"]}


def test_bot_edits_do_not_lock_and_cannot_overwrite_a_locked_locale(login, make_bot, seeded, db):
    bot, senior = make_bot(), login("editor")
    machine = bot.post(f"{KOI}/edits", json={"description": {"jpn": "機械翻訳。"}}).json()
    assert senior.post(f"/api/editor/edits/{machine['id']}/approve").status_code == 200
    assert entity(db, "critter.starlit-koi").locale_locks == {}
    assert entity(db, "critter.starlit-koi").description["jpn"] == "機械翻訳。"

    stale = bot.post(f"{KOI}/edits", json={"description": {"jpn": "機械翻訳2。"}}).json()
    senior.post(f"{KOI}/edits", json={"description": {"jpn": "人が書いた文。"}})
    assert entity(db, "critter.starlit-koi").locale_locks == {"description": ["jpn"]}
    assert senior.post(f"/api/editor/edits/{stale['id']}/approve").status_code == 409
    assert bot.post(f"{KOI}/edits", json={"description": {"jpn": "機械翻訳3。"}}).status_code == 409
    assert entity(db, "critter.starlit-koi").description["jpn"] == "人が書いた文。"
    assert bot.post(f"{KOI}/edits", json={"notes": {"jpn": "メモ。"}}).status_code == 201


def test_renaming_changes_the_slug_and_keeps_a_redirect(anon, login, seeded):
    senior = login("editor")
    renamed = senior.post(f"{KOI}/edits", json={"name": {"eng": "Starlight Koi"}}).json()
    assert {"path": "slug", "before": "starlit-koi", "after": "starlight-koi"} in renamed["diff"]
    assert anon.get("/api/critter/starlight-koi").json()["id"] == "critter.starlit-koi"
    old = anon.get("/api/critter/starlit-koi")
    assert old.status_code == 301
    assert old.headers["location"] == "/api/critter/starlight-koi"
    index = anon.get("/api/slugs").json()
    assert "starlight-koi" in index["slugs"]["gallery"]
    assert "starlit-koi" not in index["slugs"]["gallery"]
    assert index["redirects"]["gallery"] == {"starlit-koi": "starlight-koi"}

    senior.post(f"{KOI}/edits", json={"name": {"eng": "Night Koi"}})
    assert anon.get("/api/slugs").json()["redirects"]["gallery"] == {
        "starlit-koi": "night-koi",
        "starlight-koi": "night-koi",
    }
    senior.post(f"{KOI}/edits", json={"name": {"eng": "Starlit Koi"}})
    index = anon.get("/api/slugs").json()
    assert "starlit-koi" in index["slugs"]["gallery"]
    assert index["redirects"]["gallery"] == {
        "starlight-koi": "starlit-koi",
        "night-koi": "starlit-koi",
    }


def test_slugs_are_unique_within_a_section_including_old_ones(anon, login, seeded):
    senior = login("editor")
    senior.post(f"{KOI}/edits", json={"name": {"eng": "Night Koi"}})
    senior.post(f"{UNNAMED}/edits", json={"name": {"eng": "Starlit Koi"}})
    assert anon.get("/api/critter/starlit-koi-2").json()["gameId"] == UNNAMED_KEY
    senior.post(
        "/api/editor/entities/critter.ember-firefly/edits", json={"name": {"eng": "Moon Melon"}}
    )
    assert anon.get("/api/critter/moon-melon-2").json()["id"] == "critter.ember-firefly"
    assert anon.get("/api/crop/moon-melon").json()["id"] == "crop.moon-melon"


def test_a_hidden_entitys_old_slug_is_not_a_redirect(anon, login, seeded):
    senior = login("editor")
    senior.post(f"{KOI}/edits", json={"name": {"eng": "Night Koi"}})
    senior.post(f"{KOI}/visibility", json={"visibility": "held"})
    assert anon.get("/api/critter/starlit-koi").status_code == 404
    assert anon.get("/api/slugs").json()["redirects"]["gallery"] == {}


def test_override_values_must_fit_the_field_type_of_the_kind(login, seeded, db):
    senior = login("editor")

    def status(key: str, body: dict) -> int:
        return senior.post(f"/api/editor/entities/{key}/edits", json=body).status_code

    bad = [
        ("critter.starlit-koi", {"sellPrice": "450"}),
        ("critter.starlit-koi", {"sellPrice": -1}),
        ("critter.starlit-koi", {"sellPrice": 4.5}),
        ("critter.starlit-koi", {"sellPrice": True}),
        ("critter.starlit-koi", {"rarity": 6}),
        ("critter.starlit-koi", {"growthDays": 3}),
        ("critter.starlit-koi", {"category": "bug"}),
        ("critter.starlit-koi", {"spawn": []}),
        ("crop.moon-melon", {"regrows": "yes"}),
        ("neighbor.mochi", {"pronouns": "angry"}),
        ("neighbor.mochi", {"birthday": {"month": 2, "day": 30}}),
        ("neighbor.mochi", {"birthday": {"month": 3}}),
        ("neighbor.mochi", {"unlock": "plain text"}),
        ("neighbor.mochi", {"unlock": {"xyz": "Bonjour"}}),
        ("furniture.moon-lamp", {"size": {"w": 1, "h": 0}}),
        ("furniture.moon-lamp", {"size": {"w": 1, "h": 1, "d": 1}}),
        ("furniture.moon-lamp", {"setTheme": ""}),
    ]
    for key, override in bad:
        assert status(key, {"override": override}) == 422, (key, override)
    assert db.scalars(select(Revision)).all() == []

    good = [
        ("critter.starlit-koi", {"sellPrice": 0, "rarity": 5}),
        ("crop.moon-melon", {"regrows": True, "growthDays": 6, "seedPrice": 40}),
        ("neighbor.mochi", {"birthday": {"month": 2, "day": 29}, "pronouns": "they"}),
        ("neighbor.mochi", {"galaxy": "hexia"}),
        ("neighbor.mochi", {"unlock": {"eng": "Arrives on day 2."}}),
        ("furniture.moon-lamp", {"size": {"w": 2, "h": 1}, "setTheme": "Moonlit"}),
    ]
    for key, override in good:
        assert status(key, {"override": override}) == 201, (key, override)
    assert status("critter.starlit-koi", {"override": {"sellPrice": None}}) == 201
    assert entity(db, "critter.starlit-koi").override == {"rarity": 5}


def test_edit_payload_is_validated(login, seeded):
    senior = login("editor")
    for body in [
        {},
        {"comment": "nothing else"},
        {"name": {"xyz": "Koï"}},
        {"name": {"eng": "x" * 201}},
        {"visibility": "public"},
        {"game": {"sellPrice": 1}},
        {"slug": "my-slug"},
        {"description": {"eng": "A graceful koi whose scales shimmer."}},
    ]:
        assert senior.post(f"{KOI}/edits", json=body).status_code == 422, body
    assert senior.post("/api/editor/entities/critter.nope/edits", json={}).status_code == 404


def test_edits_take_any_game_locale_and_refuse_others(login, seeded, db):
    editor, senior = login("member"), login("editor")
    texts = {"fra": "Carpe étoilée", "chs": "星光锦鲤", "tha": "ปลาคาร์ปแสงดาว"}
    revision = editor.post(f"{KOI}/edits", json={"name": texts}).json()
    assert sorted(change["path"] for change in revision["diff"]) == [
        "name.chs",
        "name.fra",
        "name.tha",
    ]
    senior.post(f"/api/editor/edits/{revision['id']}/approve")
    koi = entity(db, "critter.starlit-koi")
    assert {locale: koi.name[locale] for locale in texts} == texts
    assert koi.name["eng"] == "Starlit Koi"
    assert sorted(koi.locale_locks["name"]) == ["chs", "fra", "tha"]
    assert senior.post(f"{KOI}/edits", json={"name": {"xyz": "Koi"}}).status_code == 422
    assert senior.post(f"{KOI}/edits", json={"notes": {"en": "Koi"}}).status_code == 422
    cleared = senior.post(f"{KOI}/edits", json={"name": {"fra": None}}).json()
    assert cleared["status"] == "approved"
    assert "fra" not in entity(db, "critter.starlit-koi").name


def test_bots_cannot_replace_a_locale_a_person_wrote(login, make_bot, seeded, db):
    senior, bot = login("editor"), make_bot()
    senior.post(f"{KOI}/edits", json={"description": {"deu": "Ein Koi wie der Nachthimmel."}})
    assert bot.post(f"{KOI}/edits", json={"description": {"deu": "Maschine."}}).status_code == 409
    assert bot.post(f"{KOI}/edits", json={"description": {"ita": "Macchina."}}).status_code == 201
    assert entity(db, "critter.starlit-koi").description["deu"] == "Ein Koi wie der Nachthimmel."
