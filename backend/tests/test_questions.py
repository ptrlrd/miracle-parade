import logging
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.models import Question, QuestionReply, User
from app.services import notify, questions

BASE = "/api/editor/questions"
QUESTION = {
    "title": "Where do koi show up?",
    "body": "I only find them at night.\n\nIs that right?",
}


def ask(who, **changes):
    return who.post(f"{BASE}/ask", json={**QUESTION, **changes})


def answer(who, question_id, body="Try the pond after rain."):
    return who.post(f"{BASE}/{question_id}/replies", json={"body": body})


def listed(client, **params):
    response = client.get(f"{BASE}/list", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def test_anonymous_can_read_but_not_write(anon, login):
    assert listed(anon)["questions"] == []
    assert anon.post(f"{BASE}/ask", json=QUESTION).status_code == 401
    asked = ask(login("member")).json()["question"]
    assert anon.post(f"{BASE}/{asked['id']}/replies", json={"body": "hi"}).status_code == 401
    assert anon.post(f"{BASE}/{asked['id']}/delete").status_code == 401
    seen = anon.get(f"{BASE}/{asked['id']}")
    assert seen.status_code == 200 and seen.json()["question"]["mine"] is False


def test_a_member_asks_and_others_reply_in_one_thread(login, anon, db):
    member, editor = login("member"), login("editor")
    saved = ask(
        member, title="  Where do   koi show up? ", body=" line one \r\n\r\n\r\n  line  two "
    )
    assert saved.status_code == 200, saved.text
    asked = saved.json()["question"]
    assert asked["title"] == "Where do koi show up?"
    assert asked["body"] == "line one\n\nline two"
    assert (asked["author"], asked["replies"]) == ("member", 0)

    first = answer(editor, asked["id"], "  Try the pond  after rain. ")
    assert first.status_code == 200, first.text
    assert first.json()["reply"]["body"] == "Try the pond after rain."
    assert first.json()["reply"]["author"] == "editor" and first.json()["reply"]["mine"] is True
    answer(member, asked["id"], "Thank you!")

    thread = anon.get(f"{BASE}/{asked['id']}").json()
    assert [entry["body"] for entry in thread["replies"]] == [
        "Try the pond after rain.",
        "Thank you!",
    ]
    assert [entry["author"] for entry in thread["replies"]] == ["editor", "member"]
    assert thread["question"]["replies"] == 2 and thread["full"] is False
    mine = editor.get(f"{BASE}/{asked['id']}").json()
    assert [entry["mine"] for entry in mine["replies"]] == [True, False]
    assert mine["question"]["mine"] is False
    assert member.get(f"{BASE}/{asked['id']}").json()["question"]["mine"] is True
    assert set(thread["replies"][0]) == {"id", "body", "author", "postedAt", "mine"}
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert str(user.id) not in anon.get(f"{BASE}/{asked['id']}").text


def test_newest_activity_comes_first_and_titles_are_searched(login, anon, db):
    member, editor = login("member"), login("editor")
    old = ask(member, title="How do I catch fireflies?").json()["question"]
    new = ask(member, title="Where is the reef?").json()["question"]
    db.execute(
        update(Question)
        .where(Question.id == uuid.UUID(old["id"]))
        .values(active_at=datetime.now(UTC) - timedelta(days=2))
    )
    db.commit()
    assert [entry["id"] for entry in listed(anon)["questions"]] == [new["id"], old["id"]]
    answer(editor, old["id"])
    page = listed(anon)
    assert [entry["id"] for entry in page["questions"]] == [old["id"], new["id"]]
    assert page["questions"][0]["replies"] == 1 and page["more"] is False
    assert [entry["id"] for entry in listed(anon, q=" FIREflies ")["questions"]] == [old["id"]]
    assert listed(anon, q="100%")["questions"] == [] and listed(anon, q="_")["questions"] == []
    assert [entry["id"] for entry in listed(anon, offset=1)["questions"]] == [new["id"]]


def test_the_list_comes_in_pages(login, anon, monkeypatch):
    monkeypatch.setattr(questions, "PAGE", 2)
    monkeypatch.setattr(questions, "POSTS_PER_MINUTE", 50)
    member = login("member")
    for at in range(3):
        ask(member, title=f"Question number {at}")
    first = listed(anon)
    assert len(first["questions"]) == 2 and first["more"] is True and first["page"] == 2
    rest = listed(anon, offset=2)
    assert len(rest["questions"]) == 1 and rest["more"] is False


@pytest.mark.parametrize(
    "body",
    [
        {"title": "", "body": "x"},
        {"title": "   ", "body": "x"},
        {"title": "t" * 101, "body": "x"},
        {"title": "see www.example.com", "body": "x"},
        {"title": "ask @mochi", "body": "x"},
        {"title": "Fine", "body": ""},
        {"title": "Fine", "body": " \n \n "},
        {"title": "Fine", "body": "b" * 1001},
        {"title": "Fine", "body": "join https://example.com now"},
        {"title": "Fine", "body": "first line\nfind me at discord.gg/abc"},
        {"title": "Fine", "body": "add @mochi"},
        {"title": "Fine", "body": "hidden\u202etext"},
        {"title": "Fine", "body": "za\u0301\u0302\u0303lgo"},
        {"title": "Fine"},
        {"title": "Fine", "body": "x", "extra": 1},
    ],
)
def test_bad_questions_are_refused(login, anon, body):
    response = login("member").post(f"{BASE}/ask", json=body)
    assert response.status_code == 422, response.text
    assert listed(anon)["questions"] == []


def test_bad_replies_are_refused(login, anon, monkeypatch):
    monkeypatch.setattr(questions, "POSTS_PER_MINUTE", 100)
    member = login("member")
    asked = ask(member).json()["question"]
    other = login("editor")
    for body in ("", "  ", "r" * 1001, "see www.example.com", "ping @mochi", "bell\u0007"):
        assert answer(other, asked["id"], body).status_code == 422, body
    assert answer(other, str(uuid.uuid4())).status_code == 404
    assert anon.get(f"{BASE}/{asked['id']}").json()["replies"] == []
    assert answer(other, asked["id"], "é" * 1000).status_code == 200


def test_a_thread_holds_only_so_many_replies(login, monkeypatch):
    monkeypatch.setattr(questions, "REPLIES_MAX", 2)
    member = login("member")
    asked = ask(member).json()["question"]
    assert answer(member, asked["id"], "one").status_code == 200
    assert answer(member, asked["id"], "two").status_code == 200
    full = answer(member, asked["id"], "three")
    assert full.status_code == 422 and "as many replies" in full.json()["detail"]
    assert member.get(f"{BASE}/{asked['id']}").json()["full"] is True


def test_owners_delete_their_own_and_admins_remove_either(login, anon, make_bot, db, caplog):
    member, editor = login("member"), login("editor")
    asked = ask(member).json()["question"]
    reply = answer(editor, asked["id"]).json()["reply"]
    reply_url = f"{BASE}/replies/{reply['id']}/delete"
    assert anon.post(reply_url).status_code == 401
    assert member.post(reply_url).status_code == 403
    assert make_bot(role="admin").post(reply_url).status_code == 403
    assert editor.client.post(reply_url).status_code == 403
    gone = editor.post(reply_url)
    assert gone.status_code == 200
    assert gone.json() == {"deleted": reply["id"], "questionId": asked["id"]}
    assert editor.post(reply_url).status_code == 404

    second = answer(editor, asked["id"], "Another idea").json()["reply"]
    with caplog.at_level(logging.WARNING, logger="miracleparade.questions"):
        assert login("admin").post(f"{BASE}/replies/{second['id']}/delete").status_code == 200
    assert "reply" in caplog.text and "removed by admin" in caplog.text

    answer(editor, asked["id"], "Stays until the question goes")
    assert editor.post(f"{BASE}/{asked['id']}/delete").status_code == 403
    assert member.post(f"{BASE}/{asked['id']}/delete").status_code == 200
    assert anon.get(f"{BASE}/{asked['id']}").status_code == 404
    assert db.scalars(select(QuestionReply)).all() == []

    other = ask(member, title="Second question").json()["question"]
    assert login("admin", "again").post(f"{BASE}/{other['id']}/delete").status_code == 200
    assert listed(anon)["questions"] == []


def test_bots_cannot_post_and_posts_are_limited(login, make_bot, monkeypatch):
    assert make_bot(role="editor").post(f"{BASE}/ask", json=QUESTION).status_code == 403
    member = login("member")
    codes = [ask(member).status_code for _ in range(questions.POSTS_PER_MINUTE + 1)]
    assert codes == [200] * questions.POSTS_PER_MINUTE + [429]


def test_questions_per_day_are_limited(login, monkeypatch):
    monkeypatch.setattr(questions, "POSTS_PER_MINUTE", 100)
    monkeypatch.setattr(questions, "QUESTIONS_PER_DAY", 2)
    member = login("member")
    assert [ask(member).status_code for _ in range(3)] == [200, 200, 429]


def test_questions_and_replies_are_announced_for_moderation(login, monkeypatch):
    sent = []
    monkeypatch.setattr(notify, "send", sent.append)
    member = login("member")
    asked = ask(member).json()["question"]
    answer(login("editor"), asked["id"])
    assert len(sent) == 2
    assert "Question asked by member" in sent[0]["content"]
    assert "Where do koi show up?" in sent[0]["content"]
    assert f"http://frontend.test/minicorner/questions/{asked['id']}" in sent[0]["content"]
    assert "Reply by editor" in sent[1]["content"] and "Try the pond" in sent[1]["content"]
    assert all(message["allowed_mentions"] == {"parse": []} for message in sent)
    ask(member, title="see www.example.com")
    assert len(sent) == 2
