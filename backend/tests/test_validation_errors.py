def test_a_rejected_request_keeps_its_shape_but_never_echoes_the_input(anon):
    long_text = "x" * 5000
    response = anon.post("/api/editor/market/anonymous-passport", json={"player": long_text})
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert isinstance(detail, list) and detail
    for error in detail:
        assert set(error) <= {"type", "loc", "msg"}
        assert isinstance(error["msg"], str) and isinstance(error["loc"], list)
    assert long_text not in response.text and len(response.text) < 1500


def test_hobbies_that_are_not_text_are_not_echoed(anon):
    nested = [["y" * 5000]]
    response = anon.post(
        "/api/editor/market/anonymous-passport",
        json={"player": {"name": "Pip"}, "activities": nested},
    )
    assert response.status_code == 422
    assert "y" * 100 not in response.text


def test_the_error_text_the_site_reads_is_still_there(anon):
    response = anon.post(
        "/api/editor/studio-cards/bad.code", content=b"", headers={"content-type": "image/png"}
    )
    assert response.status_code == 422
    assert any("msg" in error for error in response.json()["detail"])


def test_error_lists_are_cut_and_long_names_in_the_location_are_shortened(anon):
    long_key = "k" * 5000
    response = anon.post(
        "/api/editor/market/anonymous-passport",
        json={"player": {"name": "Pip"}, long_key: 1, **{f"extra{n}": 1 for n in range(60)}},
    )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert len(detail) <= 20
    assert long_key not in response.text and "k" * 100 not in response.text
    assert len(response.text) < 6000
    first = detail[0]
    assert first["loc"][0] == "body" and set(first) == {"type", "loc", "msg"}


def test_known_field_names_stay_readable_in_the_location(anon):
    response = anon.post("/api/editor/market/anonymous-passport", json={"player": "x", "theme": 7})
    locs = [error["loc"] for error in response.json()["detail"]]
    assert ["body", "player"] in locs or any(loc[:2] == ["body", "player"] for loc in locs)
    assert any(loc[:2] == ["body", "theme"] for loc in locs)
