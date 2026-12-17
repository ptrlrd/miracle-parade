import json
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.models import ScanEvent
from app.services import scan_stats
from tests.test_blueprint_scan import STUDIO_SCAN, answer_with, png
from tests.test_blueprints import BASE

QUIET = {"dressUp": True, "icon": 0, "tab": "", "name": ""}
OUTCOME = f"{STUDIO_SCAN}/outcome"


def rows(db):
    db.expire_all()
    return db.scalars(select(ScanEvent).order_by(ScanEvent.created_at)).all()


def test_a_scan_writes_one_row_even_with_several_pictures(anon, db, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET))
    response = anon.post(
        STUDIO_SCAN, json={"pictures": [png(), png(), png()]}, headers={"X-Real-IP": "9.9.8.1"}
    )
    assert response.status_code == 200
    found = rows(db)
    assert len(found) == 1
    row = found[0]
    assert (row.source, row.signed_in, row.pictures, row.dress_up) == ("dresser", False, 3, 3)
    assert row.outcome == "shown"
    assert row.duration_ms is not None
    assert response.json()["id"] == str(row.id)


def test_a_row_holds_counts_only(db):
    columns = {column.name for column in ScanEvent.__table__.columns}
    assert columns == {
        "id",
        "created_at",
        "source",
        "signed_in",
        "pictures",
        "dress_up",
        "ordinary",
        "by_name",
        "by_icon",
        "by_visual",
        "found_nothing",
        "skipped_covered",
        "confidence",
        "outcome",
        "duration_ms",
        "changed",
    }


def test_the_player_can_answer_once(anon, db, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET))
    here = {"X-Real-IP": "9.9.8.2"}
    event = anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).json()["id"]
    done = anon.post(OUTCOME, json={"id": event, "outcome": "applied", "changed": 2}, headers=here)
    assert done.status_code == 204
    again = anon.post(OUTCOME, json={"id": event, "outcome": "dismissed"}, headers=here)
    assert again.status_code == 204
    row = rows(db)[0]
    assert (row.outcome, row.changed) == ("applied", 2)
    bad = anon.post(OUTCOME, json={"id": event, "outcome": "shown"}, headers=here)
    assert bad.status_code == 422


def test_errors_and_limits_are_counted(anon, db, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET))
    here = {"X-Real-IP": "9.9.8.3"}
    for _ in range(3):
        anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here)
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429
    outcomes = [row.outcome for row in rows(db)]
    assert outcomes.count("shown") == 3
    assert outcomes.count("limited") == 1


def test_the_other_scan_callers_are_counted_by_source(login, db, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps({"screen": "list", "items": []}))
    member = login("member")
    member.post(f"{BASE}/scan", json={"data": png(), "kind": "outfit"})
    member.post(f"{BASE}/scan", json={"data": png()})
    assert sorted(row.source for row in rows(db)) == ["blueprint", "outfit-post"]


def event(db, days_ago=0, **fields):
    values = {
        "source": "dresser",
        "signed_in": False,
        "pictures": 1,
        "dress_up": 1,
        "ordinary": 0,
        "by_name": 1,
        "by_icon": 0,
        "by_visual": 0,
        "found_nothing": 0,
        "skipped_covered": 0,
        "confidence": 0.95,
        "outcome": "applied",
        "duration_ms": 1000,
        "changed": 0,
        **fields,
    }
    row = ScanEvent(**values)
    row.created_at = datetime.now(UTC) - timedelta(days=days_ago, hours=1)
    db.add(row)


def test_the_report_aggregates_and_forgets_old_rows(db):
    event(db)
    event(db, by_name=0, by_icon=1, confidence=0.75, duration_ms=3000, changed=1, days_ago=3)
    event(
        db,
        by_name=0,
        by_visual=2,
        confidence=0.35,
        outcome="dismissed",
        duration_ms=5000,
        days_ago=10,
        dress_up=0,
        ordinary=1,
        source="outfit-post",
    )
    event(db, outcome="error", duration_ms=None, days_ago=1)
    event(db, outcome="limited", duration_ms=None)
    event(db, days_ago=200)
    db.commit()
    report = scan_stats.report(db)
    assert (report["today"], report["week"], report["month"]) == (1, 2, 3)
    assert report["bySource"] == {"dresser": 2, "outfit-post": 1}
    assert report["pictures"] == {"dressUp": 2, "ordinary": 1}
    assert report["slots"] == {"name": 1, "icon": 1, "visual": 2, "nothing": 0, "covered": 0}
    assert report["confidence"] == round((0.95 + 0.75 + 0.35 * 2) / 4, 3)
    assert report["applyRate"] == round(2 / 3, 3)
    assert report["correctionRate"] == round(1 / 2, 3)
    assert (report["errors"], report["limited"]) == (1, 1)
    assert report["medianMs"] == 3000
    assert len(report["byDay"]) == 3
    assert len(rows(db)) == 5


def test_the_numbers_are_admin_only_and_never_public(login, anon, db, seeded):
    event(db)
    db.commit()
    assert anon.get("/api/editor/site-stats").status_code == 401
    assert login("member").get("/api/editor/site-stats").status_code == 403
    assert login("editor").get("/api/editor/site-stats").status_code == 403
    admin = login("admin").get("/api/editor/site-stats")
    assert admin.status_code == 200
    assert admin.json()["scans"]["month"] == 1
    for path in ("/v1/export", "/v1/health", "/v1/updates", "/v1/clothing"):
        text = anon.get(path).text
        assert "scan_events" not in text and "applyRate" not in text


def test_a_failing_statistics_write_never_breaks_a_scan_or_the_limit(anon, seeded, monkeypatch):
    answer_with(monkeypatch, json.dumps(QUIET))

    def broken(*args, **kwargs):
        raise RuntimeError("table missing")

    monkeypatch.setattr(scan_stats, "ScanEvent", broken)
    here = {"X-Real-IP": "9.9.8.60"}
    for _ in range(3):
        response = anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here)
        assert response.status_code == 200
        assert response.json()["id"] is None
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429


def test_old_rows_are_forgotten_when_a_new_one_is_written(db):
    event(db, days_ago=200)
    db.commit()
    scan_stats.record(db, "dresser", False, "shown", {"pictures": 1})
    db.commit()
    assert len(rows(db)) == 1
