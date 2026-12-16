from datetime import UTC, datetime

import httpx
import pytest

from app.models import Dataset
from app.services import notify
from app.services.code_feed import (
    CodesSyncError,
    localize_reward,
    merge_feed,
    parse_reward,
    sync_codes,
)

NOW = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
NAMES = {
    "lucasprout": {"eng": "Lucasprout", "jpn": "ルカの芽"},
    "sea whistle": {"eng": "Sea Whistle", "jpn": "海笛"},
    "curio sea whistle": {"eng": "Curio Sea Whistle"},
    "quartz": {"eng": "Quartz"},
    "stone": {"eng": "Stone"},
    "dough": {"eng": "Dough"},
}


def table(*rows):
    return {"title": {"eng": "Redeem codes"}, "sections": [{"id": "codes", "rows": list(rows)}]}


def test_parse_reward_reads_numbers_and_words():
    assert parse_reward("60 lucasprouts and one sea whistle") == [
        (60, "lucasprouts"),
        (1, "sea whistle"),
    ]
    assert parse_reward("one quartz, ten stone, and 100 dough") == [
        (1, "quartz"),
        (10, "stone"),
        (100, "dough"),
    ]
    assert parse_reward("") is None
    assert parse_reward("mystery gift") is None


def test_localize_reward_uses_item_names_in_every_locale():
    reward, matched = localize_reward("60 lucasprouts and one sea whistle", NAMES)
    assert matched
    assert reward == {"eng": "Lucasprout ×60, Sea Whistle ×1", "jpn": "ルカの芽 ×60, 海笛 ×1"}
    assert localize_reward("ten curio sea whistles", NAMES) == (
        {"eng": "Curio Sea Whistle ×10"},
        True,
    )


def test_localize_reward_keeps_unknown_text_in_english():
    assert localize_reward("five shiny pebbles", NAMES) == ({"eng": "Five shiny pebbles"}, False)
    assert localize_reward("", NAMES) == (None, True)


def test_new_feed_code_is_added_once_as_reported():
    data = table({"code": "PTPL1204", "state": "reported", "checked": "2026-12-10"})
    memory = {}
    feed = [
        {"code": "ptpl1204", "status": "OK", "rewards": "ten curio sea whistles"},
        {"code": "NEWCODE2026", "status": "OK", "rewards": "60 lucasprouts"},
    ]
    report = merge_feed(data, memory, feed, NAMES, NOW)
    rows = data["sections"][0]["rows"]
    assert [r["code"] for r in rows] == ["NEWCODE2026", "PTPL1204"]
    new = rows[0]
    assert new["state"] == "reported" and new["source"] == "feed"
    assert new["reward"] == {"eng": "Lucasprout ×60", "jpn": "ルカの芽 ×60"}
    assert new["firstSeen"] == "2026-12-15"
    assert rows[1] == {"code": "PTPL1204", "state": "reported", "checked": "2026-12-10"}
    assert report["added"] == [{"code": "NEWCODE2026", "reward": "60 lucasprouts", "matched": True}]

    reseeded = table({"code": "PTPL1204", "state": "reported"})
    again = merge_feed(reseeded, memory, feed, NAMES, datetime(2026, 12, 16, tzinfo=UTC))
    assert again["added"] == []
    readded = reseeded["sections"][0]["rows"][0]
    assert readded["code"] == "NEWCODE2026" and readded["firstSeen"] == "2026-12-15"


def test_code_that_stops_working_is_marked_expired_once():
    data = table(
        {"code": "OLDCODE1", "state": "reported"},
        {"code": "KEEPMINE", "until": "2027-01-01T00:00:00+08:00"},
    )
    memory = {}
    feed = [
        {"code": "OLDCODE1", "status": "NOT_OK", "rewards": ""},
        {"code": "KEEPMINE", "status": "NOT_OK", "rewards": ""},
        {"code": "GONEBEFORE", "status": "NOT_OK", "rewards": "50 dough"},
    ]
    report = merge_feed(data, memory, feed, NAMES, NOW)
    rows = {r["code"]: r for r in data["sections"][0]["rows"]}
    assert rows["OLDCODE1"]["until"] == "2026-12-14T23:59:59+00:00"
    assert rows["KEEPMINE"]["until"] == "2027-01-01T00:00:00+08:00"
    assert "GONEBEFORE" not in rows
    assert report["expired"] == ["OLDCODE1"]
    assert merge_feed(data, memory, feed, NAMES, NOW)["expired"] == []


def test_feed_message_lists_new_and_expired_codes():
    message = notify.code_feed_message(
        {
            "added": [{"code": "NEWCODE2026", "reward": "five shiny pebbles", "matched": False}],
            "expired": ["OLDCODE1"],
        },
        "https://miracleparade.com",
    )
    assert "NEWCODE2026" in message["content"] and "check the item names" in message["content"]
    assert "OLDCODE1" in message["content"]
    assert notify.code_feed_message({"added": [], "expired": []}, "x") is None


def feed_client(body, status=200):
    return httpx.Client(
        transport=httpx.MockTransport(lambda request: httpx.Response(status, json=body))
    )


def test_sync_codes_writes_table_and_memory(db):
    db.add(Dataset(key="redeem-codes", data=table({"code": "PTPL1204"})))
    db.commit()
    body = {"codes": [{"code": "NEWCODE2026", "status": "OK", "rewards": "60 dough"}]}
    report = sync_codes(db, feed_client(body), now=NOW)
    db.commit()
    assert report["added"][0]["code"] == "NEWCODE2026"
    rows = db.get(Dataset, "redeem-codes").data["sections"][0]["rows"]
    assert rows[0]["code"] == "NEWCODE2026"
    assert (
        db.get(Dataset, "redeem-codes-feed").data["seen"]["NEWCODE2026"]["firstSeen"]
        == "2026-12-15"
    )


def test_sync_codes_refuses_an_empty_or_broken_feed(db):
    db.add(Dataset(key="redeem-codes", data=table()))
    db.commit()
    with pytest.raises(CodesSyncError):
        sync_codes(db, feed_client({"codes": []}), now=NOW)
    with pytest.raises(CodesSyncError):
        sync_codes(db, feed_client({}, status=500), now=NOW)


def test_sync_record_is_not_served_publicly(db, anon):
    db.add(
        Dataset(key="redeem-codes-feed", data={"seen": {"PTPL1204": {"firstSeen": "2026-12-16"}}})
    )
    db.commit()
    for base in ("/api", "/v1"):
        assert anon.get(f"{base}/datasets/redeem-codes-feed").status_code == 404
        assert "redeem-codes-feed" not in [t["key"] for t in anon.get(f"{base}/datasets").json()]
