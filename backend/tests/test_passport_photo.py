# ruff: noqa: F811
import base64
import io

import httpx
import pytest
from PIL import Image
from sqlalchemy import select

from app.config import get_settings
from app.models import MarketListing, User
from app.services import market, uploads
from app.services.editing import SCOPE_MARKET
from tests.test_market import BASE, LISTING, open_market, post, stocked  # noqa: F401
from tests.test_market_passport import CROPS, card, neighbors, set_player, share  # noqa: F401


def portrait(width=360, height=504, kind="PNG") -> str:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (120, 200, 160)).save(out, kind)
    return base64.b64encode(out.getvalue()).decode()


@pytest.fixture
def storage(monkeypatch):
    settings = get_settings()
    for name, value in {
        "uploads_account_id": "acct",
        "uploads_key_id": "key",
        "uploads_secret": "secret",
        "uploads_bucket": "bucket",
        "uploads_public_url": "https://uploads.test/",
    }.items():
        monkeypatch.setattr(settings, name, value)
    sent: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        sent.append(request)
        return httpx.Response(200)

    real = httpx.Client
    monkeypatch.setattr(
        uploads.httpx, "Client", lambda **kw: real(transport=httpx.MockTransport(answer))
    )
    return sent


def upload(who, data=None):
    return who.post(f"{BASE}/passport/photo", json={"data": data or portrait()})


def test_a_photo_needs_uploads_and_an_account(login, anon):
    member = login("member")
    assert upload(member).status_code == 503
    assert anon.get(f"{BASE}/passport").status_code == 401
    assert anon.post(f"{BASE}/passport/photo", json={"data": portrait()}).status_code == 401


def test_a_photo_is_re_encoded_and_a_new_one_replaces_the_old(login, anon, storage, db):
    member = login("member")
    first = upload(member, portrait(1080, 1512))
    assert first.status_code == 200, first.text
    url = first.json()["photo"]
    assert url.startswith("https://uploads.test/passport/") and url.endswith(".jpg")
    assert [request.method for request in storage] == ["PUT"]
    stored = Image.open(io.BytesIO(storage[0].content))
    assert (stored.format, stored.size) == ("JPEG", (720, 1008))
    assert storage[0].headers["content-type"] == "image/jpeg"
    assert "exif" not in stored.info
    assert storage[0].url.host == "acct.r2.cloudflarestorage.com"
    assert member.get(f"{BASE}/passport").json()["photo"] == url

    second = upload(member, portrait(400, 560, "JPEG")).json()["photo"]
    assert second != url
    assert [request.method for request in storage] == ["PUT", "PUT", "DELETE"]
    assert storage[2].url.path.endswith(url.removeprefix("https://uploads.test"))
    assert db.scalars(select(User).where(User.username == "member")).one().passport_photo

    removed = member.post(f"{BASE}/passport/photo/remove")
    assert removed.json()["photo"] == ""
    assert storage[-1].method == "DELETE"
    assert member.get(f"{BASE}/passport").json()["photo"] == ""


def test_photo_limits(login, storage, monkeypatch):
    monkeypatch.setattr(market, "SAVES_PER_MINUTE", 100)
    monkeypatch.setattr(market, "PHOTOS_PER_HOUR", 100)
    member = login("member")
    assert upload(member, "not base64!").status_code == 422
    assert upload(member, base64.b64encode(b"just text").decode()).status_code == 422
    assert upload(member, portrait(504, 360)).status_code == 422
    assert upload(member, portrait(100, 140)).status_code == 422
    assert upload(member, portrait(2000, 2800)).status_code == 422
    assert upload(member, portrait(360, 504, "GIF")).status_code == 422
    big = base64.b64encode(b"\x89PNG" + b"0" * 1_600_000).decode()
    assert upload(member, big).status_code == 422
    assert storage == []
    assert upload(member).status_code == 200


def test_uploads_are_rate_limited_per_member(login, storage, monkeypatch):
    monkeypatch.setattr(market, "PHOTOS_PER_HOUR", 2)
    member = login("member")
    assert upload(member).status_code == 200
    assert upload(member).status_code == 200
    assert upload(member).status_code == 429


def test_bots_cannot_set_a_photo(make_bot, storage):
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    assert bot.post(f"{BASE}/passport/photo", json={"data": portrait()}).status_code == 403


def test_the_passport_kind_follows_photo_then_neighbor_then_nothing(
    login,
    anon,
    db,
    stocked,
    neighbors,
    storage,
):
    open_market(db)
    member = login("member")
    listing = share(member)
    body = card(anon, listing)
    assert body["kind"] == "minimal" and body["photo"] == "" and body["favorite"] is None
    assert body["friends"] == []

    set_player(member, neighbor="neighbor.yuzu")
    body = card(anon, listing)
    assert body["kind"] == "passport" and body["photo"] == ""
    assert body["favorite"]["id"] == "neighbor.yuzu"

    url = upload(member).json()["photo"]
    body = card(anon, listing)
    assert body["kind"] == "passport" and body["photo"] == url
    assert body["favorite"]["id"] == "neighbor.yuzu"

    set_player(member, neighbor="")
    assert card(anon, listing)["kind"] == "passport"
    member.post(f"{BASE}/passport/photo/remove")
    body = card(anon, listing)
    assert body["kind"] == "minimal" and body["photo"] == ""
    assert mine_kind(member) == "minimal"


def mine_kind(member):
    return member.get(f"{BASE}/mine").json()["listing"]["kind"]


def test_the_first_close_neighbor_stands_in_for_a_missing_favorite(
    login,
    anon,
    db,
    stocked,
    neighbors,
):
    from tests.test_blueprint_social import profile

    open_market(db)
    member = login("member")
    listing = share(member)
    profile(member, "mochi_fan")
    saved = member.post(
        "/api/editor/blueprints/me",
        json={"handle": "mochi_fan", "name": "Mochi Fan", "neighbors": ["neighbor.heyu"]},
    )
    assert saved.status_code == 200, saved.text
    body = card(anon, listing)
    assert body["kind"] == "passport" and body["favorite"]["id"] == "neighbor.heyu"


def test_listings_without_an_account_are_minimal(anon, make_bot, db, stocked, neighbors, storage):
    open_market(db)
    saved = post(anon, crops=CROPS).json()["listing"]
    body = card(anon, saved)
    assert body["kind"] == "minimal" and body["photo"] == "" and body["uid"] is None
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    posted = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "unlinked-1", "crops": CROPS})
    assert posted.status_code == 200, posted.text
    assert card(anon, posted.json()["listing"])["kind"] == "minimal"


def test_a_bot_listing_of_a_linked_discord_user_gets_the_account_passport(
    login,
    anon,
    make_bot,
    db,
    stocked,
    neighbors,
    storage,
):
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.mochi")
    url = upload(member).json()["photo"]
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    posted = bot.post(f"{BASE}/mine", json={**LISTING, "ownerRef": "id-member", "crops": CROPS})
    assert posted.status_code == 200, posted.text
    body = card(anon, posted.json()["listing"])
    assert body["kind"] == "passport" and body["photo"] == url
    assert body["uid"] is None
    row = db.scalars(select(MarketListing)).one()
    assert row.user_id is None and row.linked_user_id is not None


def test_a_bot_reads_the_passport_token_of_a_linked_person(login, anon, db, make_bot):
    member = login("member")
    token = member.get(f"{BASE}/passport").json()["token"]
    bot = make_bot(name="mobai", scopes=(SCOPE_MARKET,))
    found = bot.get(f"{BASE}/passport/linked", params={"ownerRef": "id-member"})
    assert found.status_code == 200, found.text
    assert found.json() == {
        "token": token,
        "shape": "wide",
        "theme": "classic",
    }
    assert bot.get(f"{BASE}/passport/linked", params={"ownerRef": "nobody-1"}).json() == {
        "token": None,
        "shape": "wide",
        "theme": "classic",
    }
    assert anon.get(f"{BASE}/passport/linked", params={"ownerRef": "id-member"}).status_code == 401
    assert (
        member.get(f"{BASE}/passport/linked", params={"ownerRef": "id-member"}).status_code == 403
    )
    plain = make_bot(name="other", scopes=())
    assert plain.get(f"{BASE}/passport/linked", params={"ownerRef": "id-member"}).status_code == 403


def test_a_hidden_listing_has_no_card_and_an_admin_can_drop_the_photo(
    login,
    anon,
    db,
    stocked,
    storage,
):
    open_market(db)
    member = login("member")
    listing = share(member)
    upload(member)
    for index in range(market.REPORTS_TO_HIDE):
        reporter = login("editor", name=f"reporter{index}")
        reply = reporter.post(
            f"{BASE}/listings/{listing['id']}/report", json={"reason": "bad_photo"}
        )
        assert reply.status_code == 200, reply.text
    assert anon.get(f"{BASE}/listings/{listing['id']}/card").status_code == 404
    assert login("editor").post(f"{BASE}/listings/{listing['id']}/photo/remove").status_code == 403
    admin = login("admin")
    removed = admin.post(f"{BASE}/listings/{listing['id']}/photo/remove")
    assert removed.status_code == 200, removed.text
    assert member.get(f"{BASE}/passport").json()["photo"] == ""
    assert admin.post(f"{BASE}/listings/{listing['id']}/photo/remove").status_code == 404


RECIPE = {
    "v": 1,
    "bg": "meadow",
    "pose": "wave",
    "at": 1.25,
    "view": {"turn": 0.4, "tilt": 1.5, "zoom": 0.8, "x": 0.01, "y": -0.02, "z": 0},
}


def with_recipe(who, recipe):
    return who.post(f"{BASE}/passport/photo", json={"data": portrait(), "recipe": recipe})


def test_a_recipe_is_stored_with_the_photo_and_read_back(login, storage, db):
    member = login("member")
    assert member.get(f"{BASE}/passport").json()["recipe"] is None
    saved = with_recipe(member, RECIPE)
    assert saved.status_code == 200, saved.text
    assert saved.json()["recipe"] == RECIPE
    assert member.get(f"{BASE}/passport").json()["recipe"] == RECIPE
    stored = db.scalars(select(User).where(User.username == "member")).one()
    assert stored.passport_recipe == RECIPE


def test_a_recipe_without_a_pose_is_kept(login, storage):
    member = login("member")
    idle = {**RECIPE, "pose": None}
    assert with_recipe(member, idle).json()["recipe"] == idle


def test_a_plain_upload_or_removal_drops_the_recipe(login, storage):
    member = login("member")
    with_recipe(member, RECIPE)
    assert upload(member).json()["recipe"] is None
    with_recipe(member, RECIPE)
    removed = member.post(f"{BASE}/passport/photo/remove").json()
    assert removed["recipe"] is None and removed["photo"] == ""
    assert member.get(f"{BASE}/passport").json()["recipe"] is None


def test_a_new_recipe_replaces_the_old_one(login, storage):
    member = login("member")
    with_recipe(member, RECIPE)
    newer = {**RECIPE, "bg": "sky", "at": 0}
    assert with_recipe(member, newer).json()["recipe"] == newer


@pytest.mark.parametrize(
    "broken",
    [
        {**RECIPE, "v": 2},
        {**RECIPE, "bg": "Not A Background!"},
        {**RECIPE, "pose": "x" * 81},
        {**RECIPE, "pose": "wave; drop"},
        {**RECIPE, "at": -1},
        {**RECIPE, "at": 601},
        {**RECIPE, "extra": 1},
        {**RECIPE, "view": {**RECIPE["view"], "zoom": 0}},
        {**RECIPE, "view": {**RECIPE["view"], "x": 11}},
        {**RECIPE, "view": {**RECIPE["view"], "tilt": 4}},
        {**RECIPE, "view": {"turn": 0, "tilt": 1}},
        {k: v for k, v in RECIPE.items() if k != "view"},
    ],
)
def test_a_malformed_recipe_is_refused_and_nothing_is_stored(login, storage, broken):
    member = login("member")
    assert with_recipe(member, broken).status_code == 422
    assert storage == []
    assert member.get(f"{BASE}/passport").json()["recipe"] is None


NEIGHBOR_LOOK = {"pieces": {"top": 60372, "hair": 60386}, "skin": "1", "hair_color": "4"}
NEIGHBOR_RECIPE = {**RECIPE, "who": "yunguo", "look": NEIGHBOR_LOOK}


def test_a_neighbor_recipe_remembers_who_and_what_they_wear(login, storage, db):
    member = login("member")
    saved = with_recipe(member, NEIGHBOR_RECIPE)
    assert saved.status_code == 200, saved.text
    assert saved.json()["recipe"] == NEIGHBOR_RECIPE
    assert member.get(f"{BASE}/passport").json()["recipe"] == NEIGHBOR_RECIPE
    stored = db.scalars(select(User).where(User.username == "member")).one()
    assert stored.passport_recipe["who"] == "yunguo"
    assert stored.passport_recipe["look"]["pieces"] == NEIGHBOR_LOOK["pieces"]


def test_a_character_recipe_has_no_neighbor_keys(login, storage):
    member = login("member")
    recipe = with_recipe(member, RECIPE).json()["recipe"]
    assert "who" not in recipe and "look" not in recipe


def test_a_new_character_photo_replaces_a_neighbor_one(login, storage):
    member = login("member")
    with_recipe(member, NEIGHBOR_RECIPE)
    assert with_recipe(member, RECIPE).json()["recipe"] == RECIPE


@pytest.mark.parametrize(
    "broken",
    [
        {**RECIPE, "who": "yunguo"},
        {**RECIPE, "look": NEIGHBOR_LOOK},
        {**NEIGHBOR_RECIPE, "who": "Yun Guo"},
        {**NEIGHBOR_RECIPE, "who": "x"},
        {**NEIGHBOR_RECIPE, "look": {"pieces": {"top": 0}}},
        {**NEIGHBOR_RECIPE, "look": {"pieces": {"top; drop": 5}}},
        {**NEIGHBOR_RECIPE, "look": {"pieces": {f"s{n}": 5 for n in range(200)}}},
    ],
)
def test_a_malformed_neighbor_recipe_is_refused(login, storage, broken):
    member = login("member")
    assert with_recipe(member, broken).status_code == 422
    assert storage == []


def test_saving_details_or_a_character_keeps_the_neighbor_photo(login, storage, db, neighbors):
    member = login("member")
    with_recipe(member, NEIGHBOR_RECIPE)
    before = member.get(f"{BASE}/passport").json()
    set_player(member, name="Changed Name", server="asia")
    saved = member.post("/api/auth/planet", json={"character": {"pieces": {"top": 60372}}})
    assert saved.status_code == 200, saved.text
    after = member.get(f"{BASE}/passport").json()
    assert after["photo"] == before["photo"] != ""
    assert after["recipe"] == NEIGHBOR_RECIPE
    stored = db.scalars(select(User).where(User.username == "member")).one()
    assert stored.planet["character"]["pieces"] == {"top": 60372}
    assert stored.passport_recipe["who"] == "yunguo"
