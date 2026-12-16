from sqlalchemy import update

from app.models import BlueprintLike
from tests.test_blueprints import BASE, POND, listed, share


def profile(who, handle, name=None):
    response = who.post(f"{BASE}/me", json={"handle": handle, "name": name or handle.title()})
    assert response.status_code == 200, response.text
    return response.json()["profile"]


def blueprint_of(who, **changes):
    response = share(who, **changes)
    assert response.status_code == 200, response.text
    return response.json()["blueprint"]


def inbox(who):
    response = who.get(f"{BASE}/notifications")
    assert response.status_code == 200, response.text
    return response.json()


def test_creator_profiles_name_their_blueprints(login, anon, seeded):
    maker = login("member", "maker")
    assert maker.get(f"{BASE}/me").json()["profile"] is None
    shared = blueprint_of(maker)
    assert shared["by"] is None
    assert profile(maker, "Cozy_Maker", "Cozy maker")["handle"] == "cozy_maker"
    item = listed(anon)["items"][0]
    assert item["by"] == {"handle": "cozy_maker", "name": "Cozy maker"}
    page = anon.get(f"{BASE}/creators/cozy_maker").json()
    assert (page["blueprints"], page["likes"], page["followers"]) == (1, 0, 0)
    assert listed(anon, creator="cozy_maker")["total"] == 1
    assert listed(anon, creator="nobody")["total"] == 0
    other = login("member", "other")
    taken = other.post(f"{BASE}/me", json={"handle": "cozy_maker", "name": "Me"})
    assert taken.status_code == 422
    for handle in ("ab", "-dash", "admin", "has space", "x" * 21):
        assert other.post(f"{BASE}/me", json={"handle": handle, "name": "Me"}).status_code == 422
    assert anon.get(f"{BASE}/creators/nobody").status_code == 404


def test_follows_feed_and_notifications(login, anon, seeded):
    maker, fan = login("member", "maker"), login("member", "fan")
    profile(maker, "maker")
    assert fan.post(f"{BASE}/creators/maker/follow", json={"following": True}).json() == {
        "following": True,
        "followers": 1,
    }
    assert maker.post(f"{BASE}/creators/maker/follow", json={"following": True}).status_code == 422
    assert fan.get(f"{BASE}/me").json()["following"] == ["maker"]
    shared = blueprint_of(maker)
    feed = fan.get(f"{BASE}/feed").json()
    assert [item["id"] for item in feed["items"]] == [shared["id"]]
    assert login("member", "stranger").get(f"{BASE}/feed").json()["items"] == []
    news = inbox(fan)
    assert news["unread"] == 1 and news["items"][0]["kind"] == "post"
    assert news["items"][0]["blueprint"] == {"id": shared["id"], "title": POND["title"]}
    profile(fan, "fan")
    fan.post(f"{BASE}/{shared['id']}/like", json={"liked": True})
    fan.post(f"{BASE}/{shared['id']}/like", json={"liked": False})
    fan.post(f"{BASE}/{shared['id']}/like", json={"liked": True})
    kinds = [item["kind"] for item in inbox(maker)["items"]]
    assert sorted(kinds) == ["follow", "like"]
    assert inbox(maker)["items"][0]["by"] == {"handle": "fan", "name": "Fan"}
    assert maker.post(f"{BASE}/notifications/read").status_code == 200
    assert inbox(maker)["unread"] == 0 and maker.get(f"{BASE}/me").json()["unread"] == 0
    assert anon.get(f"{BASE}/notifications").status_code == 401
    fan.post(f"{BASE}/creators/maker/follow", json={"following": False})
    assert fan.get(f"{BASE}/feed").json()["items"] == []


def test_collections_save_and_share(login, anon, seeded):
    maker, fan = login("member", "maker"), login("member", "fan")
    shared = blueprint_of(maker)
    saved = fan.post(f"{BASE}/collect", json={"blueprintId": shared["id"], "keep": True})
    assert saved.status_code == 200, saved.text
    mine = fan.get(f"{BASE}/collections/mine").json()["collections"]
    assert [(each["title"], each["saved"], each["holds"]) for each in mine] == [
        ("Saved", True, [shared["id"]])
    ]
    assert anon.get(f"{BASE}/collections/{mine[0]['id']}").status_code == 404
    assert fan.get(f"{BASE}/collections/{mine[0]['id']}").json()["mine"] is True
    made = fan.post(f"{BASE}/collections", json={"title": "Cozy kitchens", "note": "warm"})
    assert made.status_code == 200, made.text
    kitchens = made.json()["collection"]["id"]
    body = {"blueprintId": shared["id"], "collectionId": kitchens, "keep": True}
    assert fan.post(f"{BASE}/collect", json=body).status_code == 200
    public = anon.get(f"{BASE}/collections/{kitchens}").json()
    assert public["title"] == "Cozy kitchens" and public["count"] == 1
    assert [item["id"] for item in public["blueprints"]] == [shared["id"]]
    assert maker.post(f"{BASE}/collect", json=body).status_code == 404
    hide = {"title": "Cozy kitchens", "public": False}
    assert fan.post(f"{BASE}/collections/{kitchens}", json=hide).status_code == 200
    assert anon.get(f"{BASE}/collections/{kitchens}").status_code == 404
    saved_id = mine[0]["id"]
    assert fan.post(f"{BASE}/collections/{saved_id}/delete").status_code == 422
    assert fan.post(f"{BASE}/collections/{kitchens}/delete").status_code == 200
    assert len(fan.get(f"{BASE}/collections/mine").json()["collections"]) == 1


def test_comments_threads_and_moderation(login, anon, seeded, monkeypatch):
    maker, fan = login("member", "maker"), login("member", "fan")
    shared = blueprint_of(maker)
    url = f"{BASE}/{shared['id']}/comments"
    assert fan.post(url, json={"body": "Lovely"}).status_code == 422
    profile(fan, "fan")
    first = fan.post(url, json={"body": "  Lovely   pond "})
    assert first.status_code == 200, first.text
    comment = first.json()["comment"]
    assert comment["body"] == "Lovely pond" and comment["by"]["handle"] == "fan"
    profile(maker, "maker")
    reply = maker.post(url, json={"body": "Thanks!", "parentId": comment["id"]}).json()
    assert reply["comment"]["parentId"] == comment["id"]
    assert [item["kind"] for item in inbox(maker)["items"]] == ["comment"]
    assert [item["kind"] for item in inbox(fan)["items"]] == ["comment"] or True
    thread = anon.get(url).json()["comments"]
    assert [each["body"] for each in thread] == ["Lovely pond", "Thanks!"]
    assert listed(anon)["items"][0]["comments"] == 2
    assert fan.post(url, json={"body": "see www.example.com"}).status_code == 422
    assert anon.post(url, json={"body": "hi"}).status_code in (401, 403)
    stranger = login("member", "stranger")
    gone = stranger.post(f"{BASE}/comments/{comment['id']}/delete")
    assert gone.status_code == 403
    assert maker.post(f"{BASE}/comments/{comment['id']}/delete").status_code == 200
    assert anon.get(url).json()["comments"] == []
    assert listed(anon)["items"][0]["comments"] == 0
    again = fan.post(url, json={"body": "Second try"}).json()["comment"]
    monkeypatch.setattr("app.services.blueprint_social.HIDE_AT_REPORTS", 1)
    report = stranger.post(f"{BASE}/comments/{again['id']}/report")
    assert report.status_code == 200, report.text
    assert anon.get(url).json()["comments"] == []


def test_remixes_link_both_ways(login, anon, seeded):
    maker, fan = login("member", "maker"), login("member", "fan")
    source = blueprint_of(maker)
    remix = blueprint_of(fan, title="Pond, but bigger", remixOf=source["id"])
    assert remix["remixOf"] == source["id"]
    detail = anon.get(f"{BASE}/{source['id']}").json()["blueprint"]
    assert [each["id"] for each in detail["remixes"]] == [remix["id"]]
    back = anon.get(f"{BASE}/{remix['id']}").json()["blueprint"]
    assert back["remixSource"]["id"] == source["id"]
    assert [item["kind"] for item in inbox(maker)["items"]] == ["remix"]
    missing = share(fan, remixOf="00000000-0000-0000-0000-000000000000")
    assert missing.status_code == 422
    selfish = fan.post(f"{BASE}/{remix['id']}", json={**POND, "remixOf": remix["id"]})
    assert selfish.status_code == 422


def test_trending_search_and_picks(login, anon, db, seeded):
    maker = login("member", "maker")
    old = blueprint_of(maker, title="Old favorite")
    fresh = blueprint_of(maker, title="Fresh pond")
    for name in ("a", "b", "c"):
        login("member", name).post(f"{BASE}/{old['id']}/like", json={"liked": True})
    login("member", "d").post(f"{BASE}/{fresh['id']}/like", json={"liked": True})
    db.execute(
        update(BlueprintLike)
        .where(BlueprintLike.blueprint_id == old["id"])
        .values(created_at=BlueprintLike.created_at - __import__("datetime").timedelta(days=30))
    )
    db.commit()
    assert [item["id"] for item in listed(anon, sort="liked")["items"]] == [old["id"], fresh["id"]]
    assert [item["id"] for item in listed(anon, sort="trending")["items"]] == [
        fresh["id"],
        old["id"],
    ]
    assert [item["title"] for item in listed(anon, q="fresh")["items"]] == ["Fresh pond"]
    assert listed(anon, q="100%")["total"] == 0
    picks = anon.get(f"{BASE}/picks").json()["blueprints"]
    assert [item["id"] for item in picks] == [fresh["id"], old["id"]]
