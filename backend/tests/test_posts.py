import logging
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.models import CommunityPost, User
from app.services import notify, posts

BASE = "/api/editor/posts"
BLUEPRINT = {
    "kind": "blueprint",
    "title": "Cozy koi pond",
    "code": "BP-7Q2K-99",
    "note": "Fits a small yard",
}
EVENT = {"kind": "event", "title": "Lantern night", "link": "https://example.com/invite/abc?x=1"}
TEAM = {
    "kind": "team",
    "title": "Fishing trip to the reef",
    "server": "europe",
    "starCode": "abcd-1234",
    "note": "Evenings, bring bait",
}
PUBLIC_FIELDS = {
    "id",
    "kind",
    "title",
    "code",
    "link",
    "server",
    "starCode",
    "note",
    "endsOn",
    "postedOn",
}


def save(who, post, **changes):
    return who.post(f"{BASE}/mine", json={**post, **changes})


def listed(client, **params):
    response = client.get(f"{BASE}/list", params=params)
    assert response.status_code == 200, response.text
    return response.json()["posts"]


def test_anonymous_can_read_but_not_post(anon):
    assert listed(anon) == []
    assert anon.get(f"{BASE}/mine").status_code == 401
    assert anon.post(f"{BASE}/mine", json=BLUEPRINT).status_code == 401
    assert anon.post(f"{BASE}/mine/delete", json={"kind": "blueprint"}).status_code == 401


def test_a_member_keeps_one_post_of_each_kind(login, anon, db):
    member = login("member")
    assert member.get(f"{BASE}/mine").json() == {
        "posts": {"blueprint": None, "event": None, "team": None}
    }
    today = datetime.now(UTC).date()
    blueprint = save(member, BLUEPRINT, title="  Cozy   koi pond ", code=" BP-7Q2K-99 ")
    assert blueprint.status_code == 200, blueprint.text
    first = blueprint.json()["post"]
    assert (first["title"], first["code"], first["link"]) == ("Cozy koi pond", "BP-7Q2K-99", "")
    assert first["expiresOn"] == (today + timedelta(days=30)).isoformat()
    event = save(member, EVENT).json()["post"]
    assert (event["link"], event["code"], event["endsOn"]) == (EVENT["link"], "", None)
    assert event["expiresOn"] == (today + timedelta(days=14)).isoformat()
    team = save(member, TEAM).json()["post"]
    assert (team["server"], team["starCode"]) == ("europe", "ABCD-1234")
    assert team["expiresOn"] == (today + timedelta(days=7)).isoformat()

    again = save(member, BLUEPRINT, title="Koi pond two", note="").json()["post"]
    assert again["id"] == first["id"] and again["title"] == "Koi pond two"
    assert len(db.scalars(select(CommunityPost)).all()) == 3
    mine = member.get(f"{BASE}/mine").json()["posts"]
    assert {kind: post["id"] for kind, post in mine.items()} == {
        "blueprint": first["id"],
        "event": event["id"],
        "team": team["id"],
    }
    assert {post["kind"] for post in listed(anon)} == {"blueprint", "event", "team"}
    assert [post["id"] for post in listed(anon, kind="team")] == [team["id"]]
    assert [post["id"] for post in listed(anon, server="europe")] == [team["id"]]
    assert listed(anon, kind="team", server="asia") == []
    assert anon.get(f"{BASE}/list", params={"kind": "poem"}).status_code == 422


def test_an_event_takes_a_code_or_a_link_and_an_end_date(login, anon, db):
    member = login("member")
    today = datetime.now(UTC).date()
    ends = today + timedelta(days=3)
    saved = save(member, EVENT, link="", code="PARTY-2026", endsOn=ends.isoformat())
    assert saved.status_code == 200, saved.text
    post = saved.json()["post"]
    assert (post["code"], post["link"], post["endsOn"]) == ("PARTY-2026", "", ends.isoformat())
    stored = db.scalars(select(CommunityPost)).one()
    assert stored.expires_at == datetime.combine(
        ends + timedelta(days=1), datetime.min.time(), UTC
    ) + timedelta(hours=12)
    assert save(member, EVENT, endsOn=today.isoformat()).status_code == 200
    other = login("editor")
    for bad in (
        {"endsOn": (today - timedelta(days=1)).isoformat()},
        {"endsOn": (today + timedelta(days=91)).isoformat()},
        {"endsOn": "soon"},
        {"link": "", "code": ""},
        {"code": "BOTH-1234"},
    ):
        assert save(other, EVENT, **bad).status_code == 422, bad


@pytest.mark.parametrize(
    "link",
    [
        "http://example.com/invite",
        "ftp://example.com/x",
        "javascript:alert(1)",
        "//example.com/x",
        "example.com/invite",
        "https://",
        "https://localhost/x",
        "https://user:pass@example.com/x",
        "https://example.com:8443/x",
        "https://exa mple.com/x",
        'https://example.com/"><script>',
        "https://example.com/<b>",
        "https://exаmple.com/x",
        "https://example.com/" + "a" * 200,
        "https://example.com/x\ny",
    ],
)
def test_only_plain_https_links_are_taken(login, anon, link):
    response = save(login("member"), EVENT, link=link)
    assert response.status_code == 422, response.text
    assert listed(anon) == []


@pytest.mark.parametrize(
    ("post", "changes"),
    [
        (BLUEPRINT, {"title": ""}),
        (BLUEPRINT, {"title": "t" * 61}),
        (BLUEPRINT, {"title": "see www.example.com"}),
        (BLUEPRINT, {"title": "@mochi"}),
        (BLUEPRINT, {"note": "n" * 121}),
        (BLUEPRINT, {"note": "join https://example.com now"}),
        (BLUEPRINT, {"note": "hidden‮text"}),
        (BLUEPRINT, {"code": ""}),
        (BLUEPRINT, {"code": "abc"}),
        (BLUEPRINT, {"code": "A" * 41}),
        (BLUEPRINT, {"code": "AB CD"}),
        (BLUEPRINT, {"code": "<b>ABCD</b>"}),
        (TEAM, {"server": ""}),
        (TEAM, {"server": "moon"}),
        (TEAM, {"starCode": ""}),
        (TEAM, {"starCode": "abc"}),
        (TEAM, {"kind": "poem"}),
        (TEAM, {"extra": "field"}),
    ],
)
def test_bad_posts_are_refused(login, anon, post, changes):
    response = save(login("member"), post, **changes)
    assert response.status_code == 422, response.text
    assert listed(anon) == []


def test_fields_of_other_kinds_are_not_stored(login):
    member = login("member")
    blueprint = save(
        member, BLUEPRINT, link="https://example.com/x", server="asia", starCode="ABCD-1234"
    ).json()["post"]
    assert (blueprint["link"], blueprint["server"], blueprint["starCode"]) == ("", "", "")
    team = save(member, TEAM, code="BP-7Q2K-99", link="https://example.com/x").json()["post"]
    assert (team["code"], team["link"], team["endsOn"]) == ("", "", None)


def test_posting_requires_the_csrf_token(login, anon):
    member = login("member")
    assert member.client.post(f"{BASE}/mine", json=BLUEPRINT).status_code == 403
    assert member.client.post(f"{BASE}/mine/delete", json={"kind": "team"}).status_code == 403
    assert listed(anon) == []


def test_expired_posts_are_hidden_and_cleared_on_a_save(login, anon, db):
    member = login("member")
    save(member, TEAM)
    save(member, BLUEPRINT)
    past = datetime.now(UTC) - timedelta(minutes=1)
    db.execute(update(CommunityPost).where(CommunityPost.kind == "team").values(expires_at=past))
    db.commit()
    assert [post["kind"] for post in listed(anon)] == ["blueprint"]
    assert member.get(f"{BASE}/mine").json()["posts"]["team"] is None
    save(login("editor"), BLUEPRINT)
    assert {post.kind for post in db.scalars(select(CommunityPost)).all()} == {"blueprint"}
    assert save(member, TEAM).status_code == 200
    assert len(listed(anon, kind="team")) == 1


def test_newest_first_and_the_list_is_capped(login, anon, db, monkeypatch):
    first = save(login("member"), BLUEPRINT).json()["post"]
    second = save(login("editor"), BLUEPRINT, title="Second").json()["post"]
    assert [post["id"] for post in listed(anon)] == [second["id"], first["id"]]
    monkeypatch.setattr(posts, "LIST_LIMIT", 1)
    body = anon.get(f"{BASE}/list").json()
    assert len(body["posts"]) == 1 and body["limit"] == 1


def test_public_payload_has_no_account_details(login, anon, db):
    member = login("member")
    save(member, TEAM)
    user = db.scalars(select(User).where(User.username == "member")).one()
    public = listed(anon)
    assert set(public[0]) == PUBLIC_FIELDS
    text = anon.get(f"{BASE}/list").text
    assert str(user.id) not in text and "member" not in text and "id-member" not in text


def test_owner_deletes_one_kind(login, anon):
    member = login("member")
    save(member, TEAM)
    save(member, BLUEPRINT)
    gone = member.post(f"{BASE}/mine/delete", json={"kind": "team"})
    assert gone.status_code == 200 and gone.json() == {"post": None}
    assert [post["kind"] for post in listed(anon)] == ["blueprint"]
    assert member.post(f"{BASE}/mine/delete", json={"kind": "poem"}).status_code == 422


def test_admins_remove_posts_and_others_cannot(login, anon, make_bot, caplog):
    post = save(login("member"), TEAM).json()["post"]
    url = f"{BASE}/{post['id']}/remove"
    assert anon.post(url).status_code == 401
    assert login("editor").post(url).status_code == 403
    assert make_bot(role="admin").post(url).status_code == 403
    with caplog.at_level(logging.WARNING, logger="miracleparade.posts"):
        removed = login("admin").post(url)
    assert removed.status_code == 200 and removed.json() == {"removed": post["id"]}
    assert "removed by admin" in caplog.text
    assert listed(anon) == []
    assert login("admin", "again").post(url).status_code == 404


def test_bot_keys_cannot_post(make_bot, anon):
    bot = make_bot(role="editor")
    assert bot.post(f"{BASE}/mine", json=TEAM).status_code == 403
    assert bot.get(f"{BASE}/mine").status_code == 403
    assert listed(anon) == []


def test_saves_are_limited_per_account(login):
    member = login("member")
    codes = [save(member, BLUEPRINT).status_code for _ in range(posts.SAVES_PER_MINUTE + 1)]
    assert codes == [200] * posts.SAVES_PER_MINUTE + [429]


def test_a_saved_post_is_announced_for_moderation(login, monkeypatch):
    sent = []
    monkeypatch.setattr(notify, "send", sent.append)
    member = login("member")
    save(member, EVENT)
    assert len(sent) == 1
    content = sent[0]["content"]
    assert "Event invite saved" in content and "Lantern night" in content
    assert f"<{EVENT['link']}>" in content
    assert "http://frontend.test/tools/code-board" in content
    assert sent[0]["allowed_mentions"] == {"parse": []}
    save(member, EVENT, link="http://example.com/x")
    assert len(sent) == 1
