from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.models import CodeReport, Dataset
from app.services import code_reports, notify

BASE = "/api/editor/codes"


@pytest.fixture()
def codes(db):
    db.add(
        Dataset(
            key="redeem-codes",
            data={
                "title": {"eng": "Redeem codes"},
                "sections": [
                    {
                        "id": "codes",
                        "columns": [{"key": "code", "label": {"eng": "Code"}}],
                        "rows": [{"code": "PTPLCOZYGIFT"}, {"code": "EB6BZW2FK4YV"}],
                    }
                ],
            },
        )
    )
    db.commit()


@pytest.fixture()
def sent(monkeypatch):
    messages = []
    monkeypatch.setattr(notify, "send", messages.append)
    return messages


def report(who, code, ip=None):
    headers = {"X-Real-IP": ip} if ip else {}
    return who.post(f"{BASE}/{code}/report", headers=headers)


def test_anyone_reports_a_code_and_the_channel_hears_once(anon, db, codes, sent):
    done = report(anon, "ptplcozygift", ip="10.0.0.1")
    assert done.status_code == 200, done.text
    assert done.json() == {"reported": "PTPLCOZYGIFT"}
    stored = db.scalars(select(CodeReport)).one()
    assert stored.code == "PTPLCOZYGIFT"
    assert stored.reporter_hash == code_reports.reporter_hash("ip:10.0.0.1")
    assert "10.0.0.1" not in stored.reporter_hash
    assert report(anon, "PTPLCOZYGIFT", ip="10.0.0.2").status_code == 200
    assert len(sent) == 1
    assert "`PTPLCOZYGIFT`" in sent[0]["content"]
    assert sent[0]["content"].endswith("http://frontend.test/account#code-reports")
    assert sent[0]["allowed_mentions"] == {"parse": []}


def test_a_visitor_reports_a_code_once(anon, login, codes, sent):
    assert report(anon, "PTPLCOZYGIFT", ip="10.0.0.1").status_code == 200
    again = report(anon, "PTPLCOZYGIFT", ip="10.0.0.1")
    assert again.status_code == 409
    member = login("member")
    assert report(member, "PTPLCOZYGIFT").status_code == 200
    assert report(member, "PTPLCOZYGIFT").status_code == 409


def test_unknown_codes_are_not_found(anon, db, codes, sent):
    assert report(anon, "NOSUCHCODE", ip="10.0.0.1").status_code == 404
    assert report(anon, "BAD-CODE", ip="10.0.0.1").status_code == 422
    assert db.scalars(select(CodeReport)).all() == [] and sent == []


def test_unknown_codes_are_not_found_without_the_dataset(anon, sent):
    assert report(anon, "PTPLCOZYGIFT", ip="10.0.0.1").status_code == 404


def test_signed_in_reports_need_the_csrf_token(login, codes, sent):
    member = login("member")
    refused = member.client.post(f"{BASE}/PTPLCOZYGIFT/report")
    assert refused.status_code == 403


def test_code_reports_are_rate_limited(anon, codes, sent, monkeypatch):
    monkeypatch.setattr(code_reports, "REPORTS_PER_MINUTE", 1)
    assert report(anon, "PTPLCOZYGIFT", ip="10.0.0.9").status_code == 200
    limited = report(anon, "EB6BZW2FK4YV", ip="10.0.0.9")
    assert limited.status_code == 429 and limited.headers["retry-after"]
    assert report(anon, "EB6BZW2FK4YV", ip="10.0.0.8").status_code == 200


def test_admins_see_counts_and_clear_a_code(anon, login, codes, sent):
    for ip in ("10.0.0.1", "10.0.0.2", "10.0.0.3"):
        report(anon, "PTPLCOZYGIFT", ip=ip)
    report(anon, "EB6BZW2FK4YV", ip="10.0.0.4")
    admin = login("admin", "boss")
    listed = admin.get(f"{BASE}/reports")
    assert listed.status_code == 200, listed.text
    rows = listed.json()["codes"]
    assert {row["code"]: row["reports"] for row in rows} == {
        "PTPLCOZYGIFT": 3,
        "EB6BZW2FK4YV": 1,
    }
    assert rows[0]["code"] == "EB6BZW2FK4YV" and all(row["lastReportedAt"] for row in rows)

    cleared = admin.post(f"{BASE}/PTPLCOZYGIFT/reports/clear")
    assert cleared.status_code == 200 and cleared.json() == {"cleared": "PTPLCOZYGIFT"}
    assert [row["code"] for row in admin.get(f"{BASE}/reports").json()["codes"]] == ["EB6BZW2FK4YV"]
    assert admin.post(f"{BASE}/PTPLCOZYGIFT/reports/clear").status_code == 404
    assert report(anon, "PTPLCOZYGIFT", ip="10.0.0.1").status_code == 200


def end_date(anon, code):
    rows = anon.get("/v1/datasets/redeem-codes").json()["sections"][0]["rows"]
    return next(row.get("until") for row in rows if row["code"] == code)


def before_today(until):
    return datetime.fromisoformat(until).date() < datetime.now(UTC).date()


def set_end_date(db, code, until):
    table = db.get(Dataset, "redeem-codes", populate_existing=True)
    sections = [
        {**part, "rows": [{**r, "until": until} if r["code"] == code else r for r in part["rows"]]}
        for part in table.data["sections"]
    ]
    table.data = {**table.data, "sections": sections}
    db.commit()


def test_an_admin_ends_a_code_and_its_reports_go(anon, login, db, codes, sent):
    report(anon, "PTPLCOZYGIFT", ip="10.0.0.1")
    report(anon, "EB6BZW2FK4YV", ip="10.0.0.1")
    ended = f"{datetime.now(UTC).date() - timedelta(days=1)}T23:59:59+00:00"
    done = login("admin", "boss").post(f"{BASE}/ptplcozygift/expire")
    assert done.status_code == 200, done.text
    until = end_date(anon, "PTPLCOZYGIFT")
    assert done.json() == {"expired": "PTPLCOZYGIFT", "until": until}
    assert until == ended
    assert end_date(anon, "EB6BZW2FK4YV") is None
    assert db.scalars(select(CodeReport.code)).all() == ["EB6BZW2FK4YV"]


def test_ending_a_code_brings_a_later_end_forward_and_keeps_an_earlier_one(anon, login, db, codes):
    admin = login("admin", "boss")
    set_end_date(db, "PTPLCOZYGIFT", "2026-01-31")
    assert admin.post(f"{BASE}/PTPLCOZYGIFT/expire").json()["until"] == "2026-01-31"
    later = (datetime.now(UTC) + timedelta(days=30)).isoformat(timespec="seconds")
    set_end_date(db, "PTPLCOZYGIFT", later)
    until = admin.post(f"{BASE}/PTPLCOZYGIFT/expire").json()["until"]
    assert before_today(until)
    assert end_date(anon, "PTPLCOZYGIFT") == until


@pytest.mark.parametrize("unusable", ["soon", "2027-1-5", 20270105])
def test_ending_a_code_replaces_an_end_date_nobody_can_read(anon, login, db, codes, unusable):
    set_end_date(db, "PTPLCOZYGIFT", unusable)
    assert login("admin", "boss").post(f"{BASE}/PTPLCOZYGIFT/expire").status_code == 200
    assert before_today(end_date(anon, "PTPLCOZYGIFT"))


def test_ending_a_code_that_ended_earlier_today_takes_effect_at_once(anon, login, db, codes):
    set_end_date(db, "PTPLCOZYGIFT", f"{datetime.now(UTC).date()}T00:00:00+00:00")
    assert login("admin", "boss").post(f"{BASE}/PTPLCOZYGIFT/expire").status_code == 200
    assert before_today(end_date(anon, "PTPLCOZYGIFT"))


def test_an_unknown_code_cannot_be_ended(login, codes):
    assert login("admin", "boss").post(f"{BASE}/NOSUCHCODE/expire").status_code == 404


def test_only_admins_list_clear_and_end_code_reports(anon, login, make_bot, codes, sent):
    report(anon, "PTPLCOZYGIFT", ip="10.0.0.1")
    clear = f"{BASE}/PTPLCOZYGIFT/reports/clear"
    expire = f"{BASE}/PTPLCOZYGIFT/expire"
    assert anon.get(f"{BASE}/reports").status_code == 401
    assert anon.post(clear).status_code == 401
    assert anon.post(expire).status_code == 401
    for who in (login("member"), login("editor"), make_bot(role="admin")):
        assert who.get(f"{BASE}/reports").status_code == 403
        assert who.post(clear).status_code == 403
        assert who.post(expire).status_code == 403
