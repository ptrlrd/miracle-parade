from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.config import get_settings
from app.db import get_session
from app.models import MarketListing, MarketObservation, PlanetLookup, PlanetLookupPause
from app.services import planet_lookup
from app.services.importer import import_data
from app.worker_app import app as worker_app

KEY = "worker-key-for-tests-only-0123456789"
JOB = "/api/market/planets/job"
NEXT = "/api/market/worker/next"
CODE = "EUR-AB23CD34"
TOKEN = "X-Market-Token"


def entity(key, name, visibility="public"):
    kind, _number = key.split(".")
    return {
        "key": key,
        "kind": kind,
        "visibility": visibility,
        "slug": f"{name.lower().replace(' ', '-')}",
        "name": {"eng": name},
        "description": {"eng": f"{name}."},
        "icon": f"https://cdn.example.com/icons/{key}.webp",
        "game": {"category": "functional"} if kind == "furniture" else {},
    }


def crop(key, name, ref, base, low, high):
    return {
        "key": key,
        "crop": [{"ref": ref, "name": {"eng": name}}],
        "base": base,
        "min": low,
        "max": high,
    }


def shop_row(key, price, restocks="Daily rotation, 1 a day"):
    return {
        "item": [{"ref": key, "name": {"eng": key}}],
        "price": price,
        "restocks": {"eng": restocks},
    }


def section(section_id, rows):
    return {"id": section_id, "title": {"eng": section_id}, "columns": [], "rows": rows}


LOOKUP_DATA = {
    "format": 1,
    "entities": [
        entity("forage.30215", "Wheat"),
        entity("crop.30220", "Tomato"),
        entity("crop.120138", "Carrot"),
        entity("furniture.1132", "Retro Sideboard"),
        entity("furniture.1333", "Classic Wooden Wall"),
        entity("forage.2000050", "Meat"),
        entity("item.555", "Seed Pouch"),
        entity("neighbor.777", "Someone"),
    ],
    "datasets": {
        "greenmarket-crops": {
            "title": {"eng": "Greenmarket crops"},
            "sections": [
                section(
                    "crops",
                    [
                        crop("wheat", "Wheat", "forage.30215", 12, 6, 24),
                        crop("tomato", "Tomato", "crop.30220", 20, 10, 40),
                        crop("carrot", "Carrot", "crop.120138", 24, 12, 48),
                    ],
                )
            ],
        },
        "shops": {
            "title": {"eng": "Shops"},
            "sections": [
                section(
                    "glenn-furniture",
                    [shop_row("furniture.1132", 380), shop_row("furniture.1333", 70)],
                ),
                section("glenn-supplies", [shop_row("forage.2000050", 10, "Always in stock")]),
            ],
        },
    },
}


OWNER_UID = 912345678012
FETCHED_AT = 1797300000


def answer_ok(code=CODE, crops=None, items=None, server="eu", **planet_extra):
    return {
        "status": "ok",
        "fetched_at": FETCHED_AT,
        "server": server,
        "owner_uid": OWNER_UID,
        "planet": {
            "code": code,
            "greenmarket": {
                "open": True,
                "crops": crops
                if crops is not None
                else [
                    {"item_id": 30215, "multiplier": 203},
                    {"item_id": 30220, "multiplier": None},
                    {"item_id": 120138, "multiplier": 229},
                ],
            },
            "glenn": {
                "items": items
                if items is not None
                else [
                    {"item_id": 1132, "price": 380},
                    {"item_id": 1333, "price": 0},
                    {"item_id": 2000050, "price": 10},
                ]
            },
            **planet_extra,
        },
    }


def without(body, *path):
    trimmed = {**body, "planet": {**body["planet"]}}
    *parents, last = path
    target = trimmed
    for key in parents:
        target = target[key]
    del target[last]
    return trimmed


@pytest.fixture()
def stocked(db):
    import_data(db, LOOKUP_DATA)
    db.commit()


@pytest.fixture()
def worker(session_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "worker_key", KEY)

    def override_session():
        session = session_factory()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()

    worker_app.dependency_overrides[get_session] = override_session
    client = TestClient(worker_app)
    client.headers.update({"Authorization": f"Bearer {KEY}", "User-Agent": "ppclient"})
    yield client
    client.close()
    worker_app.dependency_overrides.clear()


def submit(client, code=CODE, **headers):
    response = client.post(JOB, json={"code": code}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def follow(client, job_id):
    response = client.get(f"{JOB}/{job_id}")
    assert response.status_code == 200, response.text
    return response.json()


def take(worker):
    response = worker.get(NEXT)
    assert response.status_code == 200, response.text
    return response.json()["job"]


def reply(worker, job_id, body):
    return worker.post(f"/api/market/worker/jobs/{job_id}", json=body)


def shift(db, job_id, **values):
    db.execute(update(PlanetLookup).where(PlanetLookup.id == job_id).values(**values))
    db.commit()


def ago(seconds):
    return datetime.now(UTC) - timedelta(seconds=seconds)


@pytest.mark.parametrize(
    "typed, code, server",
    [
        ("EUR-AB23CD34", "EUR-AB23CD34", "eu"),
        ("asia ab23cd34", "ASIA-AB23CD34", "asia"),
        (" usa-ab23cd34 ", "USA-AB23CD34", "us"),
        ("thm AB23CD34XY", "THM-AB23CD34XY", "cht"),
        ("EURAB23CD34", "EUR-AB23CD34", "eu"),
    ],
)
def test_star_codes_are_read_in_any_case_and_spacing(typed, code, server):
    star = planet_lookup.read_star_code(typed)
    assert star is not None
    assert (star.code, star.server) == (code, server)


@pytest.mark.parametrize(
    "typed", ["AB23CD34", "EUR-AB12CD34", "EUR-AB23C", "EUR-AB23CD34XYZ", "XYZ-AB23CD34", ""]
)
def test_other_text_is_not_a_star_code(typed):
    assert planet_lookup.read_star_code(typed) is None


def test_crop_prices_follow_the_base_price_rounding_halves_up():
    assert planet_lookup.crop_price(12, 203) == 24
    assert planet_lookup.crop_price(24, 229) == 55
    assert planet_lookup.crop_price(10, 105) == 11


def test_the_public_app_has_no_worker_routes(anon):
    for path in (NEXT, "/v1/market/worker/next", "/api/market/worker/jobs/1"):
        assert anon.get(path).status_code in (404, 405)
        assert anon.post(path, json={}).status_code in (404, 405)
    paths = {route.path for route in anon.app.routes}
    assert not any("worker" in path for path in paths)


def test_the_worker_needs_the_key(worker, stocked):
    assert worker.get(NEXT, headers={"Authorization": "Bearer nope"}).status_code == 401
    assert worker.get(NEXT, headers={"Authorization": ""}).status_code == 401
    assert reply(worker, 1, {"status": "retry"}).status_code != 401
    bad = worker.post(
        "/api/market/worker/jobs/1",
        json={"status": "retry"},
        headers={"Authorization": f"Basic {KEY}"},
    )
    assert bad.status_code == 401


def test_without_a_key_set_the_worker_is_refused(worker, monkeypatch):
    monkeypatch.setattr(get_settings(), "worker_key", "")
    assert worker.get(NEXT).status_code == 401
    assert worker.get(NEXT, headers={"Authorization": "Bearer "}).status_code == 401


def test_no_job_is_204_with_an_empty_body(worker, stocked):
    response = worker.get(NEXT)
    assert response.status_code == 204
    assert response.content == b""


def test_a_lookup_lists_the_planet_for_whoever_asked(anon, worker, db, stocked):
    queued = submit(anon, "eur ab23cd34")
    assert queued["status"] == "queued"
    assert (queued["code"], queued["server"], queued["position"]) == (CODE, "eu", 0)
    assert queued["planet"] is None
    token = queued["token"]
    assert token

    job = take(worker)
    assert job == {"id": queued["id"], "server": "eu", "code": CODE}
    assert isinstance(job["id"], int)
    assert follow(anon, job["id"])["status"] == "running"

    response = reply(worker, job["id"], answer_ok())
    assert response.status_code == 200, response.text

    done = follow(anon, job["id"])
    assert done["status"] == "ok" and done["why"] is None
    planet = done["planet"]
    assert planet["code"] == CODE and planet["server"] == "eu" and planet["current"]
    crops = planet["greenmarket"]["crops"]
    assert [(each["item_id"], each["coin"], each["pct"]) for each in crops] == [
        (30215, 24, 100),
        (120138, 55, 129),
    ]
    assert planet["glenn"]["count"] == 2
    assert {item["key"]: item["price"] for item in planet["glenn"]["items"]} == {
        "furniture.1132": 380,
        "furniture.1333": None,
    }

    mine = anon.get("/api/editor/market/mine", headers={TOKEN: token}).json()["listing"]
    assert mine["starCode"] == CODE and mine["server"] == "europe"
    assert mine["crops"] == [{"id": "wheat", "price": 24}, {"id": "carrot", "price": 55}]
    assert mine["shop"] == ["furniture.1132", "furniture.1333"]
    sightings = db.scalars(select(MarketObservation.item)).all()
    assert sorted(sightings) == ["carrot", "furniture.1132", "furniture.1333", "wheat"]

    assert reply(worker, job["id"], answer_ok()).status_code == 404
    listing = db.scalar(select(MarketListing).where(MarketListing.star_code == CODE))
    assert listing.owner_uid == OWNER_UID
    assert listing.fetched_at == datetime.fromtimestamp(FETCHED_AT, UTC)
    stored = db.get(PlanetLookup, job["id"])
    assert stored.owner_uid == OWNER_UID
    assert stored.fetched_at == datetime.fromtimestamp(FETCHED_AT, UTC)


def test_a_signed_in_member_owns_the_looked_up_listing(login, worker, stocked):
    member = login("member")
    queued = submit(member)
    assert "token" not in queued
    reply(worker, take(worker)["id"], answer_ok())
    mine = member.get("/api/editor/market/mine").json()["listing"]
    assert mine["starCode"] == CODE


def test_sending_the_code_again_follows_the_same_job(anon, stocked):
    first = submit(anon)
    again = submit(anon, "EUR AB23CD34")
    assert again["id"] == first["id"]
    other = submit(anon, "EUR-AB23CD99")
    assert other["position"] == 1


def test_a_planet_listed_with_current_prices_is_ok_at_once(anon, worker, db, stocked):
    posted = anon.post(
        "/api/editor/market/mine",
        json={"starCode": CODE, "server": "europe", "crops": [{"id": "wheat", "price": 20}]},
    )
    assert posted.status_code == 200, posted.text
    found = submit(anon)
    assert found["status"] == "ok"
    assert found["planet"]["greenmarket"]["crops"][0]["coin"] == 20
    assert "token" not in found
    assert worker.get(NEXT).status_code == 204


def test_an_old_listing_does_not_count_as_current(anon, db, stocked):
    posted = anon.post(
        "/api/editor/market/mine",
        json={"starCode": CODE, "server": "europe", "crops": [{"id": "wheat", "price": 20}]},
    )
    listing_id = posted.json()["listing"]["id"]
    db.execute(
        update(MarketListing)
        .where(MarketListing.id == listing_id)
        .values(saved_at=datetime.now(UTC) - timedelta(hours=17))
    )
    db.commit()
    assert submit(anon)["status"] == "queued"


def test_a_job_with_no_answer_goes_back_and_fails_down_after_three(anon, worker, db, stocked):
    first = submit(anon)["id"]
    second = submit(anon, "EUR-AB23CD99")["id"]
    assert take(worker)["id"] == first
    assert worker.get(NEXT).status_code == 204

    shift(db, first, handed_out_at=ago(121))
    assert take(worker)["id"] == second
    assert follow(anon, first)["status"] == "queued"
    assert follow(anon, first)["position"] == 0
    reply(worker, second, {"status": "failed", "why": "not_found"})

    assert take(worker)["id"] == first
    shift(db, first, handed_out_at=ago(121))
    assert take(worker)["id"] == first
    shift(db, first, handed_out_at=ago(121))
    assert worker.get(NEXT).status_code == 204
    failed = follow(anon, first)
    assert (failed["status"], failed["why"]) == ("failed", "down")
    assert reply(worker, first, answer_ok()).status_code == 404


def test_a_late_answer_is_404(anon, worker, db, stocked):
    job = submit(anon)["id"]
    take(worker)
    shift(db, job, handed_out_at=ago(121))
    assert reply(worker, job, answer_ok()).status_code == 404
    assert follow(anon, job)["status"] == "queued"


@pytest.mark.parametrize("why", planet_lookup.WORKER_WHYS)
def test_failed_answers_end_the_job_with_their_why(anon, worker, why, stocked):
    job = submit(anon)["id"]
    take(worker)
    assert reply(worker, job, {"status": "failed", "why": why}).status_code == 200
    assert follow(anon, job)["why"] == why
    assert reply(worker, job, {"status": "failed", "why": why}).status_code == 404


def test_a_failure_is_remembered_for_ten_minutes(anon, worker, db, stocked):
    job = submit(anon)["id"]
    take(worker)
    reply(worker, job, {"status": "failed", "why": "door"})
    again = submit(anon)
    assert (again["id"], again["status"], again["why"]) == (job, "failed", "door")
    assert worker.get(NEXT).status_code == 204

    shift(db, job, finished_at=ago(601))
    fresh = submit(anon)
    assert fresh["id"] != job and fresh["status"] == "queued"


def test_finished_jobs_are_dropped_after_a_day(anon, worker, db, stocked):
    job = submit(anon)["id"]
    take(worker)
    reply(worker, job, {"status": "failed", "why": "revoked"})
    shift(db, job, finished_at=ago(86401))
    response = anon.get(f"{JOB}/{job}")
    assert response.status_code == 404
    assert response.json() == {"detail": {"status": "failed", "why": "not_found"}}


def test_a_retry_requeues_and_pauses_the_queue(anon, worker, db, stocked):
    first = submit(anon)["id"]
    second = submit(anon, "EUR-AB23CD99")["id"]
    take(worker)
    note = {"status": "retry", "why": "OSError: could not be reached", "pause_s": 60}
    assert reply(worker, first, note).status_code == 200
    assert follow(anon, first)["status"] == "queued"
    assert follow(anon, first)["position"] == 1
    assert worker.get(NEXT).status_code == 204

    db.execute(update(PlanetLookupPause).values(until=ago(1)))
    db.commit()
    assert take(worker)["id"] == second


def test_a_retry_without_a_pause_hands_out_at_once(anon, worker, stocked):
    job = submit(anon)["id"]
    take(worker)
    assert reply(worker, job, {"status": "retry", "why": "x" * 500}).status_code == 200
    assert take(worker)["id"] == job


@pytest.mark.parametrize(
    "body",
    [
        {**answer_ok(), "visit": {"visit_code": "AB23CD34"}},
        answer_ok(visit={"visit_code": "AB23CD34"}),
        {**answer_ok(), "messages": [{"id": 1}]},
        answer_ok(raw=[{"field": 1}]),
        {"status": "failed", "why": "down"},
        {"status": "failed", "why": "something"},
        {"status": "maybe"},
        {"status": "retry", "pause_s": 4000},
        {"status": "retry", "why": 5},
        [],
    ],
)
def test_invalid_answers_are_422_and_end_the_job(anon, worker, body, stocked):
    job = submit(anon)["id"]
    take(worker)
    assert reply(worker, job, body).status_code == 422
    assert follow(anon, job)["status"] == "failed"
    assert reply(worker, job, answer_ok()).status_code == 404


@pytest.mark.parametrize(
    "body",
    [
        answer_ok(code="EUR-AB23CD99"),
        answer_ok(code="USA-AB23CD34"),
        answer_ok(server="us"),
        answer_ok(crops=[{"item_id": 30215, "multiplier": 1001}]),
        answer_ok(crops=[{"item_id": "30215", "multiplier": 100}]),
        answer_ok(items=[{"item_id": 1132, "price": -1}]),
        answer_ok(items=[{"item_id": 1132, "price": 1}] * 401),
        answer_ok(resets={"prices": 1000, "glenn": 2000}),
        answer_ok(resets={"prices": "soon"}),
        {key: value for key, value in answer_ok().items() if key != "fetched_at"},
        {key: value for key, value in answer_ok().items() if key != "owner_uid"},
        {**answer_ok(), "owner_uid": "912345678012"},
        {**answer_ok(), "fetched_at": 4102444800},
        {key: value for key, value in answer_ok().items() if key != "planet"},
        without(answer_ok(), "planet", "glenn"),
    ],
)
def test_an_ok_answer_whose_row_fails_a_check_ends_as_shape(anon, worker, db, body, stocked):
    job = submit(anon)["id"]
    take(worker)
    response = reply(worker, job, body)
    assert response.status_code == 200, response.text
    assert (follow(anon, job)["status"], follow(anon, job)["why"]) == ("failed", "shape")
    assert db.scalar(select(MarketListing.id)) is None
    assert reply(worker, job, answer_ok()).status_code == 404


@pytest.mark.parametrize(
    "crops, items",
    [
        ([{"item_id": 99999, "multiplier": 120}], []),
        ([], [{"item_id": 777, "price": 10}]),
        ([], [{"item_id": 424242, "price": 10}]),
        ([], [{"item_id": 1132, "price": 5000}]),
        ([], [{"item_id": 2000050, "price": 10}]),
    ],
)
def test_an_answer_the_site_cannot_use_fails_with_shape(anon, worker, db, crops, items, stocked):
    job = submit(anon)["id"]
    take(worker)
    response = reply(worker, job, answer_ok(crops=crops, items=items))
    assert response.status_code == 200, response.text
    assert (follow(anon, job)["status"], follow(anon, job)["why"]) == ("failed", "shape")
    assert db.scalar(select(MarketListing.id)) is None


def test_items_and_crops_the_site_does_not_know_are_left_out(anon, worker, stocked):
    queued = submit(anon)
    take(worker)
    crops = [{"item_id": 99999, "multiplier": 150}, {"item_id": 30215, "multiplier": 100}]
    items = [{"item_id": 424242, "price": 10}, {"item_id": 1132, "price": 380}]
    reply(worker, queued["id"], answer_ok(crops=crops, items=items))
    done = follow(anon, queued["id"])
    assert done["status"] == "ok"
    assert [crop["item_id"] for crop in done["planet"]["greenmarket"]["crops"]] == [30215]
    assert [item["key"] for item in done["planet"]["glenn"]["items"]] == ["furniture.1132"]


def test_an_answer_with_future_resets_is_listed(anon, worker, stocked):
    queued = submit(anon)
    take(worker)
    later = int(datetime.now(UTC).timestamp()) + 3600
    body = answer_ok(resets={"glenn": later + 3600, "prices": later})
    assert reply(worker, queued["id"], body).status_code == 200
    assert follow(anon, queued["id"])["status"] == "ok"


def _mentions(value, needle):
    if isinstance(value, dict):
        return any(needle in str(key) or _mentions(each, needle) for key, each in value.items())
    if isinstance(value, list):
        return any(_mentions(each, needle) for each in value)
    return needle in str(value)


def test_the_owner_uid_is_never_served(anon, worker, stocked):
    queued = submit(anon)
    token = queued["token"]
    take(worker)
    reply(worker, queued["id"], answer_ok())
    answers = [
        anon.get(f"{JOB}/{queued['id']}"),
        anon.post(JOB, json={"code": CODE}),
        anon.get(f"/v1/market/planets/job/{queued['id']}"),
        anon.get("/api/editor/market/mine", headers={TOKEN: token}),
        anon.get("/api/editor/market/listings", params={"server": "europe"}),
        anon.get("/api/editor/market/board", params={"server": "europe"}),
    ]
    assert [response.status_code for response in answers] == [200] * len(answers)
    served = [response.json() for response in answers]
    assert served[3]["listing"]["starCode"] == CODE
    assert served[4]["listings"]
    assert anon.get(f"{JOB}/{queued['id']}").json()["planet"]["code"] == CODE
    for body in served:
        assert not _mentions(body, "owner_uid")
        assert not _mentions(body, "ownerUid")
        assert not _mentions(body, str(OWNER_UID))
        assert not _mentions(body, "fetched_at")
        assert not _mentions(body, str(FETCHED_AT))


def test_a_queued_job_tells_the_wait_and_whether_the_queue_is_paused(anon, worker, db, stocked):
    first = submit(anon)
    second = submit(anon, "EUR-AB23CD99")
    assert (first["wait_s"], first["paused"]) == (0, False)
    assert (second["position"], second["wait_s"]) == (1, planet_lookup.WAIT_SECONDS_EACH)
    take(worker)
    note = {"status": "retry", "why": "OSError", "pause_s": 600}
    reply(worker, first["id"], note)
    held = follow(anon, second["id"])
    assert held["paused"] is True and held["wait_s"] == 0
    assert follow(anon, first["id"])["wait_s"] == planet_lookup.WAIT_SECONDS_EACH


def test_items_known_but_not_in_the_daily_pool_are_left_out(anon, worker, stocked):
    queued = submit(anon)
    take(worker)
    items = [{"item_id": 555, "price": 30}, {"item_id": 1132, "price": 300}]
    reply(worker, queued["id"], answer_ok(items=items))
    planet = follow(anon, queued["id"])["planet"]
    assert [item["key"] for item in planet["glenn"]["items"]] == ["furniture.1132"]


def test_text_that_is_not_a_star_code_is_not_queued(anon, worker, stocked):
    found = submit(anon, "EUR-AB12CD34")
    assert found == {
        "id": 0,
        "code": None,
        "server": None,
        "status": "failed",
        "why": "shape",
        "position": 0,
        "wait_s": None,
        "paused": False,
        "planet": None,
    }
    assert worker.get(NEXT).status_code == 204


def test_new_lookups_cool_down_per_address(anon, stocked):
    letters = planet_lookup.STAR_CODE_LETTERS
    codes = [f"EUR-AB23CD{letters[number] * 2}" for number in range(planet_lookup.SUBMISSIONS)]
    token = submit(anon, codes[0])["token"]
    for code in codes[1:]:
        found = submit(anon, code, **{TOKEN: token})
        assert found["status"] == "queued" and "token" not in found
    assert submit(anon, codes[0])["status"] == "queued"
    response = anon.post(JOB, json={"code": "USA-ZZZZZZ"})
    assert response.status_code == 429
    assert response.json() == {"detail": {"status": "failed", "why": "cooldown"}}
    assert response.headers["Retry-After"]
    other = anon.post(JOB, json={"code": "USA-ZZZZZZ"}, headers={"X-Real-IP": "10.9.9.9"})
    assert other.status_code == 200


def test_a_full_queue_is_409(anon, stocked, monkeypatch):
    monkeypatch.setattr(planet_lookup, "QUEUE_MOST", 1)
    submit(anon)
    response = anon.post(JOB, json={"code": "USA-ZZZZZZ"})
    assert response.status_code == 409
    assert response.json() == {"detail": {"status": "failed", "why": "many"}}


def test_the_public_api_serves_the_job_calls_uncached(anon, stocked):
    response = anon.post("/v1/market/planets/job", json={"code": "asia ab23cd34"})
    assert response.status_code == 200, response.text
    assert response.headers["Cache-Control"] == "no-store"
    job = response.json()
    assert (job["code"], job["server"]) == ("ASIA-AB23CD34", "asia")
    followed = anon.get(f"/v1/market/planets/job/{job['id']}")
    assert followed.status_code == 200
    assert followed.headers["Cache-Control"] == "no-store"
    assert followed.headers["Access-Control-Allow-Origin"] == "*"
    assert anon.get("/v1/market/planets/job/999").status_code == 404
    assert anon.get("/v1/market/planets/job/99999999999").status_code == 404


def test_only_api_keys_send_an_owner_ref(anon, stocked):
    response = anon.post(JOB, json={"code": CODE, "ownerRef": "someone"})
    assert response.status_code == 403
