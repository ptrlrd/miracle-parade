import pytest
from sqlalchemy import func, select

from app.deps import create_limiter
from app.kinds import FieldError, entity_path, section_name, site_path
from app.services import notify
from app.services.indexnow import changed_paths

PAGE = {
    "kind": "page",
    "name": {"eng": "Waving Hello", "jpn": "てをふる"},
    "description": {"eng": "How to unlock the wave emote."},
    "notes": {"eng": "## Unlock\n\nTalk to a neighbor three days in a row."},
    "facts": {"section": "Emotes"},
    "comment": "Seen in game",
}


def page(name: str, section: str | None = "Emotes") -> dict:
    facts = {} if section is None else {"section": section}
    return {**PAGE, "name": {"eng": name}, "facts": facts}


def add(account, body: dict) -> dict:
    create_limiter.reset()
    made = account.post("/api/editor/entries", json=body)
    assert made.status_code == 201, made.text
    return made.json()


def test_a_page_in_a_new_section_waits_for_review_then_is_public(anon, login, seeded):
    member, senior = login("member"), login("editor")
    made = add(member, PAGE)
    key, revision = made["key"], made["revision"]
    assert key.startswith("page.") and "community-" not in key
    assert revision["status"] == "pending"
    assert revision["entity"]["section"] == "Emotes"
    assert revision["entity"]["sectionSlug"] == "emotes"

    assert anon.get("/v1/community-sections").json() == []
    assert anon.get("/v1/page").json() == []
    assert anon.get("/api/slugs").json()["slugs"]["wiki"] == []
    queued = senior.get("/api/editor/review-queue").json()
    assert [r["entity"]["section"] for r in queued] == ["Emotes"]
    naming = senior.get("/api/editor/naming-queue").json()
    assert all(item["kind"] != "page" for item in naming["items"])

    approved = senior.post(f"/api/editor/edits/{revision['id']}/approve")
    assert approved.status_code == 200
    assert approved.json()["entity"]["sectionSlug"] == "emotes"
    assert approved.json()["entity"]["slug"] == "waving-hello"

    assert anon.get("/v1/community-sections").json() == [
        {"slug": "emotes", "name": "Emotes", "count": 1}
    ]
    shown = anon.get("/v1/page/waving-hello").json()
    assert shown["id"] == key and shown["kind"] == "page"
    assert shown["section"] == "Emotes" and shown["sectionSlug"] == "emotes"
    assert shown["notes"]["eng"].startswith("## Unlock")
    assert shown["authors"] == ["member"]
    assert shown["createdAt"] and shown["updatedAt"]
    assert "community" not in shown
    assert anon.get("/v1/export").json()["page"] == [shown]
    assert anon.get("/api/updates").json()[0]["target"]["sectionSlug"] == "emotes"


def test_a_page_needs_a_usable_section_name(login, seeded, db):
    member = login("member")
    post = lambda body: member.post("/api/editor/entries", json=body).status_code  # noqa: E731
    assert post(page("No Section", None)) == 422
    assert post(page("Short", "E")) == 422
    assert post(page("Blank", "   ")) == 422
    assert post(page("Long", "E" * 41)) == 422
    assert post(page("Not Text", 7)) == 422
    assert post(page("Link", "visit example.com")) == 422
    assert post(page("Mention", "@everyone here")) == 422
    assert post(page("Hidden", "Emo​tes")) == 422
    assert post(page("No Slug", "音楽")) == 422
    assert post({**page("Extra"), "facts": {"section": "Emotes", "category": "bug"}}) == 422
    assert post(page("Edge", "Em")) == 201
    assert post(page("Edge Two", "E" * 40)) == 201
    assert (
        post({"kind": "guide", "name": {"eng": "A Guide"}, "facts": {"section": "Emotes"}}) == 422
    )


def test_section_names_are_tidied():
    assert section_name("  Emotes   and  Poses ") == "Emotes and Poses"
    assert section_name("Ｍusic") == "Music"
    with pytest.raises(FieldError):
        section_name("!!")


def test_sections_group_by_slug_and_take_the_earliest_name(anon, login, seeded):
    member, senior = login("member"), login("editor")
    add(senior, page("First Song", "Music"))
    add(senior, page("Second Song", "music"))
    add(senior, page("Third Song", "  MUSIC!  "))
    add(senior, page("Wave", "Emotes"))
    add(member, page("Waiting Song", "Music"))
    add(member, page("Waiting Section Page", "Fishing Spots"))

    assert anon.get("/v1/community-sections").json() == [
        {"slug": "music", "name": "Music", "count": 3},
        {"slug": "emotes", "name": "Emotes", "count": 1},
    ]
    in_music = anon.get("/v1/page?section=music").json()
    assert [p["slug"] for p in in_music] == ["first-song", "second-song", "third-song"]
    assert [p["section"] for p in in_music] == ["Music", "music", "MUSIC!"]
    assert {p["sectionSlug"] for p in in_music} == {"music"}
    assert [p["slug"] for p in anon.get("/v1/page?section=emotes").json()] == ["wave"]
    assert anon.get("/v1/page?section=fishing-spots").json() == []
    assert anon.get("/v1/page?section=nowhere").json() == []
    assert len(anon.get("/v1/page").json()) == 4
    assert len(anon.get("/v1/critter?section=music").json()) == len(anon.get("/v1/critter").json())


def test_a_section_leaves_when_its_last_public_page_is_held_back(anon, login, seeded):
    senior = login("editor")
    key = add(senior, page("Wave"))["key"]
    assert [s["slug"] for s in anon.get("/v1/community-sections").json()] == ["emotes"]
    held = senior.post(f"/api/editor/entities/{key}/visibility", json={"visibility": "held"})
    assert held.status_code == 200, held.text
    assert anon.get("/v1/community-sections").json() == []
    assert anon.get("/v1/page/wave").status_code == 404


def test_page_links_carry_the_section_everywhere(anon, login, seeded, db):
    senior = login("editor")
    key = add(senior, page("Waving Hello", "Emotes & Poses"))["key"]

    found = anon.get("/api/search?q=waving&lang=eng").json()
    group = next(g for g in found["groups"] if g["kind"] == "page")
    assert group["results"][0]["href"] == "/wiki/emotes-poses/waving-hello"
    assert group["results"][0]["sectionSlug"] == "emotes-poses"
    index = anon.get("/v1/search-index?lang=eng").json()
    entry = next(e for e in index if e["id"] == key)
    assert entry["slug"] == "waving-hello" and entry["sectionSlug"] == "emotes-poses"
    assert all("sectionSlug" not in e for e in index if e["kind"] != "page")

    slugs = anon.get("/api/slugs").json()
    assert slugs["slugs"]["wiki"] == ["emotes-poses/waving-hello"]
    changed = changed_paths(db, None, db.scalar(select(func.now())))
    assert "/wiki/emotes-poses/waving-hello" in changed
    assert "/gallery/starlit-koi" in changed

    mine = senior.get("/api/editor/edits/mine").json()
    assert mine[0]["entity"]["sectionSlug"] == "emotes-poses"
    assert senior.get(f"/api/editor/entities/{key}").json()["sectionSlug"] == "emotes-poses"
    history = senior.get(f"/api/editor/entities/{key}/history").json()
    assert history[0]["entity"]["section"] == "Emotes & Poses"


def test_a_renamed_page_keeps_its_section_and_its_address(anon, login, seeded):
    senior = login("editor")
    key = add(senior, page("Waving Hello"))["key"]
    edit = {"name": {"eng": "Wave"}, "notes": {"eng": "Rewritten."}}
    assert senior.post(f"/api/editor/entities/{key}/edits", json=edit).status_code == 201
    shown = anon.get("/v1/page/waving-hello").json()
    assert shown["name"]["eng"] == "Wave"
    assert shown["sectionSlug"] == "emotes" and shown["notes"]["eng"] == "Rewritten."
    slugs = anon.get("/api/slugs").json()
    assert slugs["slugs"]["wiki"] == ["emotes/waving-hello"]
    assert slugs["redirects"]["wiki"] == {}
    refused = senior.post(
        f"/api/editor/entities/{key}/edits", json={"override": {"section": "Music"}}
    )
    assert refused.status_code == 422


def test_paths_and_review_messages_name_the_section():
    assert entity_path("page", "wave", {"section": "Emotes & Poses"}) == "/wiki/emotes-poses/wave"
    assert entity_path("critter", "starlit-koi", {"category": "fish"}) == "/gallery/starlit-koi"
    assert site_path("critter", "starlit-koi", {"category": "fish"}) == "/gallery/starlit-koi"
    assert site_path("recipe", "tea") == "/recipes/tea"
    assert site_path("guide", "redeem-codes") == "/redeemable-codes"
    assert site_path("guide", "farming") == "/guides/farming"
    assert site_path("page", "wave", {"section": "Emotes & Poses"}) == "/wiki/emotes-poses/wave"
    assert entity_path("guide", "making-money") == "/guides/making-money"
    revision = {
        "author": {"username": "bo"},
        "entity": {"kind": "page", "name": {}, "section": "Emotes"},
        "diff": [{"path": "name.eng", "before": None, "after": "Wave"}],
    }
    message = notify.review_message(revision, "http://frontend.test")["content"]
    assert message.startswith("**bo** suggested a new page **Wave** in the section **Emotes** (")
