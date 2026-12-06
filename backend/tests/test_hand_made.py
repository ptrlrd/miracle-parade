from app.services.importer import import_data

ENTRY = {
    "kind": "critter",
    "name": {"eng": "Snow Moth", "jpn": "ユキガ"},
    "notes": {"eng": "Seen near lamps on snowy nights.\\n\\n## Where\\n\\nBy the pond."},
    "facts": {"category": "bug"},
    "override": {"sellPrice": 120},
    "comment": "New in the winter update",
}


def test_an_editor_can_add_an_entry_and_it_is_reviewed(anon, login, seeded):
    editor, senior = login("editor"), login("senior_editor")
    made = editor.post("/api/editor/entries", json=ENTRY)
    assert made.status_code == 201, made.text
    key, revision = made.json()["key"], made.json()["revision"]
    assert key.startswith("critter.community-") and revision["status"] == "pending"
    assert anon.get("/api/critter/snow-moth").status_code == 404
    queue = senior.get("/api/editor/naming-queue").json()
    assert all(item["id"] != key for item in queue["items"])

    assert senior.post(f"/api/editor/edits/{revision['id']}/approve").status_code == 200
    moth = anon.get("/v1/critter/snow-moth").json()
    assert moth["community"] is True and "gameId" not in moth
    assert moth["category"] == "bug"
    assert moth["sellPrice"] == {"override": 120, "value": 120}
    assert moth["rarity"] == {"value": None} and moth["spawn"] == []
    assert "snow-moth" in anon.get("/api/slugs").json()["slugs"]["gallery"]


def test_rules_for_hand_made_entries(login, seeded):
    editor = login("editor")
    post = lambda body: editor.post("/api/editor/entries", json=body).status_code  # noqa: E731
    assert login("reader").post("/api/editor/entries", json=ENTRY).status_code == 403
    assert post({**ENTRY, "kind": "dragon"}) == 422
    assert post({**ENTRY, "name": {"jpn": "ユキガ"}}) == 422
    assert post({**ENTRY, "facts": {}}) == 422
    assert post({**ENTRY, "facts": {"category": "bug", "sellPrice": 5}}) == 422
    assert post({**ENTRY, "facts": {"category": "dragon"}}) == 422
    assert post({**ENTRY, "name": {"eng": "starlit koi"}}) == 409


def test_an_import_takes_over_a_hand_made_entry(anon, login, seeded, db):
    senior = login("senior_editor")
    key = senior.post("/api/editor/entries", json=ENTRY).json()["key"]
    assert anon.get("/api/critter/snow-moth").json()["community"] is True

    row = {
        "key": "critter.50123",
        "gameId": "critter:50123",
        "kind": "critter",
        "visibility": "public",
        "name": {"eng": "Snow Moth"},
        "description": {"eng": "The file's own text."},
        "game": {"category": "bug", "sellPrice": 90, "rarity": 2},
    }
    report = import_data(db, {"format": 1, "entities": [row]})
    db.commit()
    assert report.created == 0 and report.adopted == [f"{key} -> critter.50123"]

    moth = anon.get("/api/critter/snow-moth").json()
    assert moth["id"] == "critter.50123" and moth["gameId"] == "critter:50123"
    assert "community" not in moth
    assert moth["name"]["jpn"] == "ユキガ" and moth["notes"]["eng"].startswith("Seen near")
    assert moth["sellPrice"] == {"game": 90, "override": 120, "value": 120}
    assert moth["rarity"]["value"] == 2
    again = import_data(db, {"format": 1, "entities": [row]})
    assert (again.created, again.updated, again.adopted) == (0, 0, [])
