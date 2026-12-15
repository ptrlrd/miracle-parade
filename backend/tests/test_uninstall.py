def survey(client, **answers):
    return client.post("/api/editor/uninstall-feedback", json=answers)


def test_uninstall_survey_is_stored_and_only_admins_read_it(anon, login):
    assert (
        survey(anon, reason="bugs", reasonDetail="Map would not load", rating=4).status_code == 204
    )
    assert survey(anon, improvement="  Faster search  ", wouldReturn="maybe").status_code == 204
    assert survey(anon, reason="reinstalling", reasonDetail="ignored here").status_code == 204

    assert anon.get("/api/editor/uninstall-feedback").status_code == 401
    assert login("editor").get("/api/editor/uninstall-feedback").status_code == 403
    result = login("admin").get("/api/editor/uninstall-feedback").json()
    assert result["total"] == 3
    assert result["reasons"]["bugs"] == 1 and result["reasons"]["reinstalling"] == 1
    assert result["wouldReturn"] == {"yes": 0, "maybe": 1, "no": 0}
    assert result["averageRating"] == 4.0
    newest = result["recent"][0]
    assert newest["reason"] == "reinstalling" and newest["reasonDetail"] is None
    assert any(row["improvement"] == "Faster search" for row in result["recent"])


def test_uninstall_survey_rejects_empty_and_bad_answers(anon):
    assert survey(anon).status_code == 422
    assert survey(anon, rating=5).status_code == 422
    assert survey(anon, reason="aliens").status_code == 422
    assert survey(anon, reason="bugs", rating=11).status_code == 422
    assert survey(anon, reason="bugs", wouldReturn="never").status_code == 422
