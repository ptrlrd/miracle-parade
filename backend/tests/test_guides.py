from sqlalchemy import select

from app.models import Entity

GUIDE = {
    "name": {"eng": "Making Money Early"},
    "description": {"eng": "What to sell in your first week."},
    "notes": {"eng": "## Fishing\n\nSell fish at night.\n\n## Crops\n\n" + "Grow things. " * 800},
    "override": {"category": "money"},
    "comment": "First draft",
}


def test_only_writers_can_start_a_guide(anon, login, seeded, db):
    assert anon.post("/api/editor/guides", json=GUIDE).status_code == 401
    assert login("reader").post("/api/editor/guides", json=GUIDE).status_code == 403
    assert db.scalars(select(Entity).where(Entity.kind == "guide")).all() == []


def test_an_editors_guide_waits_for_review_then_is_public_everywhere(anon, login, seeded):
    editor, senior = login("editor"), login("senior_editor")
    made = editor.post("/api/editor/guides", json=GUIDE)
    assert made.status_code == 201, made.text
    key, revision = made.json()["key"], made.json()["revision"]
    assert revision["status"] == "pending"

    assert anon.get("/api/guide").json() == []
    assert anon.get("/api/slugs").json()["slugs"]["guides"] == []
    assert "Making Money" not in anon.get("/v1/export").text
    queue = senior.get("/api/editor/naming-queue").json()
    assert all(item["kind"] != "guide" for item in queue["items"])
    assert [r["id"] for r in senior.get("/api/editor/review-queue").json()] == [revision["id"]]

    assert senior.post(f"/api/editor/edits/{revision['id']}/approve").status_code == 200
    listed = anon.get("/api/guide").json()
    assert [g["id"] for g in listed] == [key]
    guide = anon.get("/v1/guide/making-money-early").json()
    assert guide["name"]["eng"] == "Making Money Early"
    assert guide["notes"]["eng"].startswith("## Fishing")
    assert guide["category"]["value"] == "money"
    assert guide["authors"] == ["editor"]
    assert guide["createdAt"] and guide["updatedAt"]
    assert anon.get("/api/slugs").json()["slugs"]["guides"] == ["making-money-early"]
    found = anon.get("/api/search?q=money&lang=eng").json()
    assert found["groups"][0]["results"][0]["href"] == "/guides/making-money-early"
    assert anon.get("/v1/export").json()["guide"][0]["id"] == key
    assert anon.get("/api/updates").json()[0]["entity"] == {"kind": "guide", "id": key}

    edit = {"notes": {"eng": "## Fishing\n\nRewritten."}}
    assert senior.post(f"/api/editor/entities/{key}/edits", json=edit).status_code == 201
    guide = anon.get("/api/guide/making-money-early").json()
    assert guide["notes"]["eng"].endswith("Rewritten.")
    assert guide["authors"] == ["editor", "senior_editor"]


def test_a_senior_editors_guide_is_public_at_once(anon, login, seeded):
    made = login("senior_editor").post("/api/editor/guides", json=GUIDE)
    assert made.json()["revision"]["status"] == "approved"
    assert anon.get("/api/guide/making-money-early").status_code == 200


def test_a_rejected_guide_never_appears(anon, login, seeded):
    made = login("editor").post("/api/editor/guides", json=GUIDE).json()
    rejected = login("senior_editor").post(
        f"/api/editor/edits/{made['revision']['id']}/reject", json={"note": "Too thin."}
    )
    assert rejected.status_code == 200
    assert anon.get("/api/guide").json() == []
    assert anon.get("/api/slugs").json()["slugs"]["guides"] == []


def test_guide_rules(login, seeded):
    editor = login("editor")
    assert editor.post("/api/editor/guides", json={"notes": {"eng": "x"}}).status_code == 422
    untitled = {**GUIDE, "name": {"jpn": "お金"}}
    assert editor.post("/api/editor/guides", json=untitled).status_code == 422
    bad = {**GUIDE, "override": {"category": "cheats"}}
    assert editor.post("/api/editor/guides", json=bad).status_code == 422
    huge = {**GUIDE, "notes": {"eng": "x" * 60_001}}
    assert editor.post("/api/editor/guides", json=huge).status_code == 422
    senior = login("senior_editor")
    assert senior.post("/api/editor/guides", json=GUIDE).status_code == 201
    assert senior.post("/api/editor/guides", json=GUIDE).status_code == 201
    slugs = senior.get("/api/slugs").json()["slugs"]["guides"]
    assert len(slugs) == 2 and len(set(slugs)) == 2


def test_new_pages_are_limited_per_account(login, seeded):
    senior = login("senior_editor")
    for n in range(3):
        made = senior.post("/api/editor/guides", json={**GUIDE, "name": {"eng": f"Guide {n}"}})
        assert made.status_code == 201
    refused = senior.post("/api/editor/guides", json={**GUIDE, "name": {"eng": "Guide 4"}})
    assert refused.status_code == 429
    other = login("editor").post("/api/editor/guides", json=GUIDE)
    assert other.status_code == 201
