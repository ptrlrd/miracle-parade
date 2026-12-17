import logging
import re
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.models import FriendCard, User
from app.services import friends, notify

CARD = {
    "starCode": "eur-abcd1234",
    "name": "Mochi",
    "server": "europe",
    "galaxy": "hexia",
    "note": "Open most evenings, come pick peaches",
}
PUBLIC_FIELDS = {
    "id",
    "starCode",
    "name",
    "server",
    "galaxy",
    "note",
    "languages",
    "lookingFor",
    "playTime",
    "adult",
    "profile",
    "postedOn",
}


def post_card(who, **changes):
    if changes.get("server") in friends.STAR_CODE_PREFIXES and "starCode" not in changes:
        changes["starCode"] = f"{friends.STAR_CODE_PREFIXES[changes['server']]}-ABCD1234"
    return who.post("/api/editor/friends/mine", json={**CARD, **changes})


def listed(client, **params):
    response = client.get("/api/editor/friends/cards", params=params)
    assert response.status_code == 200, response.text
    return response.json()["cards"]


def test_anonymous_can_read_but_not_post(anon):
    assert listed(anon) == []
    assert anon.get("/api/editor/friends/mine").status_code == 401
    assert anon.post("/api/editor/friends/mine", json=CARD).status_code == 401
    assert anon.post("/api/editor/friends/mine/delete").status_code == 401
    assert listed(anon) == []


def test_member_posts_a_card_and_sees_it(login, anon):
    member = login("member")
    assert member.get("/api/editor/friends/mine").json() == {"card": None}
    saved = post_card(member, starCode="  eur-abcd1234 ", name="  Mochi  ")
    assert saved.status_code == 200, saved.text
    card = saved.json()["card"]
    today = datetime.now(UTC).date()
    assert card["starCode"] == "EUR-ABCD1234"
    assert card["name"] == "Mochi"
    assert card["postedOn"] == today.isoformat()
    assert card["expiresOn"] == (today + timedelta(days=friends.CARD_DAYS)).isoformat()
    assert member.get("/api/editor/friends/mine").json()["card"] == card
    public = listed(anon)
    assert [entry["id"] for entry in public] == [card["id"]]
    assert public[0]["note"] == CARD["note"]


def test_posting_again_replaces_the_card(login, anon, db):
    member = login("member")
    first = post_card(member).json()["card"]
    second = post_card(member, starCode="EUR-ZZZZ9999", name="", note="").json()["card"]
    assert second["id"] == first["id"]
    assert len(db.scalars(select(FriendCard)).all()) == 1
    public = listed(anon)
    assert len(public) == 1
    assert (public[0]["starCode"], public[0]["name"], public[0]["note"]) == ("EUR-ZZZZ9999", "", "")


def test_posting_requires_the_csrf_token(login, anon):
    member = login("member")
    assert member.client.post("/api/editor/friends/mine", json=CARD).status_code == 403
    assert member.client.post("/api/editor/friends/mine/delete").status_code == 403
    assert listed(anon) == []


@pytest.mark.parametrize(
    "changes",
    [
        {"starCode": ""},
        {"starCode": "abc"},
        {"starCode": "A" * 25},
        {"starCode": "ABCD 1234"},
        {"starCode": "----"},
        {"starCode": "ABCD_1234"},
        {"starCode": "<b>ABCD</b>"},
        {"starCode": "ＡＢＣＤ"},
        {"name": "M" * 21},
        {"note": "n" * 121},
        {"note": "join https://example.com now"},
        {"note": "see www.example.com"},
        {"note": "my site is example.com"},
        {"note": "cheap gems at shop.example.xyz/deal"},
        {"note": "discord.gg/abcdef"},
        {"note": "DISCORD.GG/abcdef"},
        {"note": "find me on example．com"},
        {"note": "ftp://files"},
        {"note": "add @mochi on discord"},
        {"name": "@mochi"},
        {"name": "mochi.gg"},
        {"note": "hidden\u202etext"},
        {"note": "bell\u0007"},
        {"name": "zero\u200bwidth"},
        {"name": "join\u200der"},
        {"note": "soft\u00adhyphen"},
        {"note": "za\u0301\u0302\u0303lgo"},
        {"note": "visit mochi\u3002com"},
        {"server": "moon"},
        {"server": ""},
        {"galaxy": "andromeda"},
        {"extra": "field"},
    ],
)
def test_bad_cards_are_refused(login, anon, changes):
    member = login("member")
    response = post_card(member, **changes)
    assert response.status_code == 422, response.text
    assert listed(anon) == []


def test_required_fields(login):
    member = login("member")
    for field in ("starCode", "server", "galaxy"):
        body = {key: value for key, value in CARD.items() if key != field}
        assert member.post("/api/editor/friends/mine", json=body).status_code == 422


def test_text_is_tidied_and_ordinary_punctuation_is_fine(login):
    member = login("member")
    note = "Hi.  Come over\tany time,\nI have 3.5 stars... and peaches!"
    card = post_card(member, note=note, name="Ｍochi 🍑").json()["card"]
    assert card["note"] == "Hi. Come over any time, I have 3.5 stars... and peaches!"
    assert card["name"] == "Mochi 🍑"
    longest = post_card(member, name="é" * 20, note="ü" * 120)
    assert longest.status_code == 200, longest.text


def test_expired_cards_are_hidden_and_saving_renews(login, anon, db):
    member = login("member")
    post_card(member)
    past = datetime.now(UTC) - timedelta(minutes=1)
    db.execute(update(FriendCard).values(expires_at=past))
    db.commit()
    assert listed(anon) == []
    assert member.get("/api/editor/friends/mine").json() == {"card": None}
    renewed = post_card(member).json()["card"]
    assert [entry["id"] for entry in listed(anon)] == [renewed["id"]]


def test_expired_cards_of_others_are_cleared_on_a_save(login, db):
    post_card(login("member", "old"))
    db.execute(update(FriendCard).values(expires_at=datetime.now(UTC) - timedelta(days=1)))
    db.commit()
    post_card(login("member", "new"))
    assert len(db.scalars(select(FriendCard)).all()) == 1


def test_filters_and_order(login, anon, db):
    for index, (name, server, galaxy) in enumerate(
        [("ann", "europe", "hexia"), ("ben", "asia", "hexia"), ("cat", "europe", "taffeh")]
    ):
        card = post_card(login("member", name), name=name, server=server, galaxy=galaxy).json()
        db.execute(
            update(FriendCard)
            .where(FriendCard.id == card["card"]["id"])
            .values(saved_at=datetime.now(UTC) - timedelta(hours=10 - index))
        )
    db.commit()
    assert [card["name"] for card in listed(anon)] == ["cat", "ben", "ann"]
    assert [card["name"] for card in listed(anon, server="europe")] == ["cat", "ann"]
    assert [card["name"] for card in listed(anon, galaxy="hexia")] == ["ben", "ann"]
    assert [card["name"] for card in listed(anon, server="europe", galaxy="hexia")] == ["ann"]
    assert listed(anon, server="tw") == []
    assert anon.get("/api/editor/friends/cards", params={"server": "moon"}).status_code == 422
    assert anon.get("/api/editor/friends/cards", params={"galaxy": "moon"}).status_code == 422


def test_the_list_is_capped(login, anon, db, monkeypatch):
    monkeypatch.setattr(friends, "LIST_LIMIT", 2)
    for name in ("ann", "ben", "cat"):
        post_card(login("member", name), name=name)
    assert len(listed(anon)) == 2


def test_public_payload_has_no_account_details(login, anon, db):
    member = login("member", "secret-discord-name")
    post_card(member)
    user = db.scalars(select(User)).one()
    response = anon.get("/api/editor/friends/cards")
    assert set(response.json()["cards"][0]) == PUBLIC_FIELDS
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", response.json()["cards"][0]["postedOn"])
    for secret in (str(user.id), user.discord_id, user.username, user.avatar):
        assert secret and secret not in response.text
    assert "T" not in response.json()["cards"][0]["postedOn"]
    assert "cache-control" not in response.headers or "public" not in response.headers.get(
        "cache-control", ""
    )


def test_owner_deletes_their_card(login, anon):
    member = login("member")
    post_card(member)
    deleted = member.post("/api/editor/friends/mine/delete")
    assert deleted.status_code == 200 and deleted.json() == {"card": None}
    assert listed(anon) == []
    assert member.get("/api/editor/friends/mine").json() == {"card": None}
    assert member.post("/api/editor/friends/mine/delete").status_code == 200


def test_admin_removes_another_accounts_card(login, anon, db, caplog):
    card = post_card(login("member")).json()["card"]
    admin = login("admin")
    assert admin.client.post(f"/api/editor/friends/cards/{card['id']}/remove").status_code == 403
    with caplog.at_level(logging.WARNING, logger="miracleparade.friends"):
        removed = admin.post(f"/api/editor/friends/cards/{card['id']}/remove")
    assert removed.status_code == 200, removed.text
    assert listed(anon) == []
    admin_id = db.scalar(select(User.id).where(User.username == "admin"))
    assert card["id"] in caplog.text and str(admin_id) in caplog.text
    assert admin.post(f"/api/editor/friends/cards/{card['id']}/remove").status_code == 404


def test_only_admins_remove_other_cards(login, anon, make_bot):
    card = post_card(login("member", "owner")).json()["card"]
    url = f"/api/editor/friends/cards/{card['id']}/remove"
    assert anon.post(url).status_code == 401
    assert login("member", "other").post(url).status_code == 403
    assert login("editor").post(url).status_code == 403
    assert make_bot(role="admin").post(url).status_code == 403
    other = login("member", "third")
    assert other.post("/api/editor/friends/mine/delete").status_code == 200
    assert [entry["id"] for entry in listed(anon)] == [card["id"]]


def test_bot_keys_cannot_post(make_bot, anon):
    bot = make_bot(role="editor")
    assert bot.post("/api/editor/friends/mine", json=CARD).status_code == 403
    assert bot.get("/api/editor/friends/mine").status_code == 403
    assert bot.post("/api/editor/friends/mine/delete").status_code == 403
    assert listed(anon) == []


def test_saves_are_limited_per_account(login):
    member = login("member")
    codes = [post_card(member).status_code for _ in range(friends.SAVES_PER_MINUTE + 2)]
    assert codes == [200] * friends.SAVES_PER_MINUTE + [429, 429]
    assert post_card(login("member", "someone-else")).status_code == 200


def test_a_saved_card_is_announced_for_moderation(login, monkeypatch):
    sent = []
    monkeypatch.setattr(notify, "send", sent.append)
    member = login("member", "secret-discord-name")
    post_card(member)
    assert len(sent) == 1
    content = sent[0]["content"]
    assert "EUR-ABCD1234" in content and CARD["note"] in content and "Mochi" in content
    assert "http://frontend.test/tools/friend-board" in content
    assert sent[0]["allowed_mentions"] == {"parse": []}
    post_card(member, note="see www.example.com")
    member.post("/api/editor/friends/mine/delete")
    assert len(sent) == 1


def test_a_failing_webhook_does_not_fail_the_save(login, monkeypatch):
    import httpx

    from app.config import get_settings

    def refuse(*_args, **_kwargs):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(get_settings(), "discord_review_webhook_url", "http://hook.test/x")
    monkeypatch.setattr(httpx, "post", refuse)
    assert post_card(login("member")).status_code == 200
