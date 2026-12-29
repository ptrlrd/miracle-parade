import contextlib
import threading
import time

import httpx
import pytest

from app.config import get_settings
from app.services import studio_look, uid_import
from app.services.editing import SCOPE_PROFILE
from app.services.importer import import_data
from tests.test_market import PUMPKIN_ICON, grown, row, section, sold, species

BASE = "/api/editor/uid-import"
UID = "700123456"


def player(**info):
    base = {
        "nickname": "Pip Tester",
        "main_land_name": "Test Planet",
        "social_most_favor_npc_list": [{"npc_id": 501}, 777, "odd"],
        "social_limbs_data": [
            {"slot_id": 1, "config_id": 0, "color_id": 0},
            {"slot_id": 2, "config_id": 90001, "color_id": 0},
            {"slot_id": 3, "config_id": 90002, "color_id": 0},
            {"slot_id": 4, "config_id": 99999, "color_id": 0},
        ],
        "appearance_attrib_data": {
            "equiped_attrib_list": [
                {"attrib_type": 4, "style_info": {"style_id": 90003}},
                {"attrib_type": 1, "color_info": {"source_style_id": 90003}},
            ]
        },
        "is_crop_market_open": True,
        "crop_market_info": {
            "crop_on_shelf_list": [
                {"crop_tag": "Tomato-chs", "price_multiplier": 130},
                {"crop_tag": "Wheat-chs", "price_multiplier": 1},
                {"crop_tag": "Mystery-chs", "price_multiplier": 80},
                {"crop_tag": "Secret Berry-chs", "price_multiplier": 80},
            ]
        },
        "stall_info": {
            "slot_info_list": [
                {"item_config_id": 30219, "item_count": 1, "unit_price": 6},
                {"item_config_id": 30220, "item_count": 1, "unit_price": 99999},
                {"item_config_id": 11111, "item_count": 1, "unit_price": 5},
            ]
        },
    }
    return {"uid": UID, "region": "ASIA", "ttl": 10, "player_info": {**base, **info}}


@pytest.fixture()
def market(db):
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                grown("crop.tomato", "Tomato"),
                grown("crop.secret-berry", "Secret Berry", visibility="held"),
                grown("clothing.90001", "Hat"),
                grown("clothing.90002", "Shirt", visibility="held"),
                grown("clothing.90003", "Bangs"),
                grown("neighbor.501", "Mochi"),
                sold("furniture.30219", "Lamp"),
                sold("furniture.30220", "Sofa"),
            ],
            "datasets": {
                "greenmarket-crops": {
                    "title": {"eng": "Crops"},
                    "sections": [
                        section(
                            "crops",
                            [
                                species("tomato", "Tomato", 12, 48, "crop.tomato"),
                                species("wheat", "Wheat", 6, 24, icon=PUMPKIN_ICON),
                                species("berry", "Secret Berry", 10, 40, "crop.secret-berry"),
                            ],
                        )
                    ],
                },
                "shops": {
                    "title": {"eng": "Shops"},
                    "sections": [
                        section(
                            "glenn-things",
                            [row("furniture.30219", 100), row("furniture.30220", 100)],
                        )
                    ],
                },
            },
        },
    )
    db.commit()


@pytest.fixture(autouse=True)
def switched_on(monkeypatch):
    monkeypatch.setattr(get_settings(), "uid_import_enabled", True)
    uid_import.reset_cache()
    yield
    uid_import.reset_cache()


class Upstream:
    def __init__(self, monkeypatch, payload=None, status=200, fail=None):
        self.calls = []
        self.payload, self.status, self.fail = payload, status, fail
        self.hold = None
        monkeypatch.setattr(uid_import.httpx, "stream", self)

    @contextlib.contextmanager
    def __call__(self, method, url, headers=None, timeout=None, follow_redirects=None):
        self.calls.append(
            {"url": url, "headers": headers, "timeout": timeout, "follow": follow_redirects}
        )
        if self.hold:
            self.hold.wait(5)
        if self.fail:
            raise self.fail
        request = httpx.Request("GET", url)
        if self.status != 200:
            yield httpx.Response(self.status, request=request)
        elif self.payload == "junk":
            yield httpx.Response(200, content=b"<html>", request=request)
        elif isinstance(self.payload, bytes):
            yield httpx.Response(200, content=self.payload, request=request)
        else:
            yield httpx.Response(200, json=self.payload, request=request)


def ask(who, uid=UID):
    return who.post(f"{BASE}/preview", json={"uid": uid})


def test_a_player_is_mapped_to_site_shapes(login, market, monkeypatch):
    upstream = Upstream(monkeypatch, player())
    response = ask(login("member"))
    assert response.status_code == 200, response.text
    assert response.json() == {
        "uid": UID,
        "server": "asia",
        "name": "Pip Tester",
        "planet": "Test Planet",
        "neighbors": ["neighbor.501"],
        "look": {"pieces": [90001, 90003]},
        "market": {
            "open": True,
            "crops": [{"id": "tomato", "price": 32}, {"id": "wheat", "price": 6}],
            "shop": [
                {"id": "furniture.30219", "price": 6},
                {"id": "furniture.30220", "price": None},
            ],
        },
        "dropped": {"pieces": 2, "neighbors": 1, "crops": 2, "shop": 1},
    }
    sent = upstream.calls[0]
    assert sent["url"] == f"{get_settings().uid_import_url}{UID}"
    assert sent["headers"]["user-agent"] == get_settings().uid_import_user_agent
    assert sent["timeout"] == get_settings().uid_import_timeout
    assert sent["follow"] is False


def test_a_style_the_wiki_does_not_know_is_not_counted_as_left_out(login, market, monkeypatch):
    Upstream(
        monkeypatch,
        player(
            social_limbs_data=[{"config_id": 90001}, {"config_id": 99999}],
            appearance_attrib_data={
                "equiped_attrib_list": [
                    {"style_info": {"style_id": 90003}},
                    {"style_info": {"style_id": 60651}},
                ]
            },
        ),
    )
    body = ask(login("member")).json()
    assert body["look"] == {"pieces": [90001, 90003]}
    assert body["dropped"]["pieces"] == 1


def test_a_body_look_in_both_lists_is_taken_from_the_attributes():
    reduced = uid_import.reduce(
        {
            "player_info": {
                "social_limbs_data": [{"config_id": 60535}, {"config_id": 90001}],
                "appearance_attrib_data": {
                    "equiped_attrib_list": [{"style_info": {"style_id": 60535}}]
                },
            }
        }
    )
    assert reduced["pieces"] == [90001, 60535]


def test_unreadable_shapes_do_not_break_the_preview(login, market, monkeypatch):
    Upstream(
        monkeypatch,
        player(
            social_most_favor_npc_list="none",
            social_limbs_data=None,
            appearance_attrib_data=[],
            crop_market_info={"crop_on_shelf_list": [None, {"crop_tag": 3}]},
            stall_info=7,
        ),
    )
    body = ask(login("member")).json()
    assert body["look"] == {"pieces": []}
    assert body["market"] == {"open": True, "crops": [], "shop": []}
    assert body["neighbors"] == []


def test_a_second_request_is_served_from_memory(login, market, monkeypatch):
    upstream = Upstream(monkeypatch, player())
    who = login("member")
    assert ask(who).status_code == 200
    assert ask(who).status_code == 200
    assert len(upstream.calls) == 1
    expires = uid_import._cache[UID][0]
    assert expires - uid_import.time.monotonic() > uid_import.CACHE_MIN_SECONDS - 5


def test_a_long_ttl_is_honored_up_to_the_ceiling():
    assert uid_import._cache_for(500) == 500
    assert uid_import._cache_for(5) == uid_import.CACHE_MIN_SECONDS
    assert uid_import._cache_for("soon") == uid_import.CACHE_MIN_SECONDS
    assert uid_import._cache_for(10**7) == uid_import.CACHE_MAX_SECONDS


def test_an_expired_entry_is_fetched_again(login, market, monkeypatch):
    upstream = Upstream(monkeypatch, player())
    who = login("member")
    ask(who)
    uid_import._cache[UID] = (0.0, uid_import._cache[UID][1])
    ask(who)
    assert len(upstream.calls) == 2


def test_an_unknown_uid_is_not_found_and_remembered(login, market, monkeypatch):
    upstream = Upstream(monkeypatch, status=400)
    who = login("member")
    assert ask(who).status_code == 404
    assert ask(who).status_code == 404
    assert len(upstream.calls) == 1


def test_a_slow_lookup_is_a_gateway_timeout(login, market, monkeypatch):
    Upstream(monkeypatch, fail=httpx.ReadTimeout("slow"))
    assert ask(login("member")).status_code == 504


@pytest.mark.parametrize("status", [429, 500, 503])
def test_an_unhappy_upstream_is_unavailable(login, market, monkeypatch, status):
    Upstream(monkeypatch, status=status)
    assert ask(login("member")).status_code == 502


def test_a_network_error_is_unavailable(login, market, monkeypatch):
    Upstream(monkeypatch, fail=httpx.ConnectError("down"))
    assert ask(login("member")).status_code == 502


@pytest.mark.parametrize("payload", ["junk", [], {"uid": UID}])
def test_garbage_is_unavailable(login, market, monkeypatch, payload):
    Upstream(monkeypatch, payload)
    assert ask(login("member")).status_code == 502


def test_switched_off_answers_unavailable_without_calling_out(login, monkeypatch):
    monkeypatch.setattr(get_settings(), "uid_import_enabled", False)
    upstream = Upstream(monkeypatch, player())
    who = login("member")
    assert who.get(f"{BASE}/status").json() == {"available": False}
    assert ask(who).status_code == 503
    assert upstream.calls == []


def test_status_says_available_when_on(login):
    assert login("member").get(f"{BASE}/status").json() == {"available": True}


def test_signed_out_visitors_are_refused(anon, monkeypatch):
    upstream = Upstream(monkeypatch, player())
    assert anon.post(f"{BASE}/preview", json={"uid": UID}).status_code == 401
    assert anon.get(f"{BASE}/status").status_code == 401
    assert upstream.calls == []


def test_the_csrf_token_is_required(login, monkeypatch):
    who = login("member")
    Upstream(monkeypatch, player())
    assert who.client.post(f"{BASE}/preview", json={"uid": UID}).status_code == 403


@pytest.mark.parametrize("uid", ["", "12345", "1234567890123", "12ab5678", "../etc", " 700123456"])
def test_only_digits_are_accepted(login, monkeypatch, uid):
    upstream = Upstream(monkeypatch, player())
    assert ask(login("member"), uid).status_code == 422
    assert upstream.calls == []


def test_each_player_is_limited(login, market, monkeypatch):
    Upstream(monkeypatch, player())
    who = login("member")
    codes = [ask(who).status_code for _ in range(8)]
    assert codes[:6] == [200] * 6
    assert codes[6:] == [429, 429]
    assert ask(login("editor")).status_code == 200


def test_regions_map_to_servers():
    assert uid_import.region_server("ASIA") == "asia"
    assert uid_import.region_server("eu") == "europe"
    assert uid_import.region_server("NA") == "america"
    assert uid_import.region_server("THM") == "tw"
    assert uid_import.region_server("MARS") is None
    assert uid_import.region_server(None) is None


def test_a_redirect_is_not_followed(login, market, monkeypatch):
    upstream = Upstream(monkeypatch, status=302)
    assert ask(login("member")).status_code == 502
    assert upstream.calls[0]["follow"] is False


def test_an_oversized_body_is_refused(login, market, monkeypatch):
    big = b'{"player_info": {}, "pad": "' + b"x" * (uid_import.BODY_MAX_BYTES + 10) + b'"}'
    Upstream(monkeypatch, big)
    assert ask(login("member")).status_code == 502
    assert UID not in uid_import._cache


def test_long_lists_and_strings_are_cut_before_mapping():
    reduced = uid_import.reduce(
        {
            "region": "NA",
            "player_info": {
                "nickname": "n" * 100_000,
                "social_most_favor_npc_list": list(range(1, 500)),
                "social_limbs_data": [{"config_id": number} for number in range(1, 500)],
                "crop_market_info": {
                    "crop_on_shelf_list": [
                        {"crop_tag": "t" * 10_000, "price_multiplier": 100},
                        *[{"crop_tag": f"c{n}", "price_multiplier": 100} for n in range(500)],
                    ],
                    "extra": {"anything": 1},
                },
                "stall_info": {"slot_info_list": []},
            },
        }
    )
    assert len(reduced["name"]) == uid_import.NAME_MAX
    assert len(reduced["neighbors"]) == uid_import.LIST_MAX
    assert len(reduced["pieces"]) == uid_import.LIST_MAX
    assert len(reduced["crops"]) == uid_import.LIST_MAX - 1
    assert reduced["stall"] == []


def test_the_real_shapes_are_read(login, market, monkeypatch):
    Upstream(
        monkeypatch,
        {
            **player(
                social_most_favor_npc_list=[1010, 501, 1017],
                stall_info={"slot_info_list": []},
            ),
            "region": "NA",
        },
    )
    body = ask(login("member")).json()
    assert body["server"] == "america"
    assert body["neighbors"] == ["neighbor.501"]
    assert body["dropped"]["neighbors"] == 2
    assert body["market"]["shop"] == []


def test_a_negative_or_boolean_ttl_is_clamped():
    assert uid_import._cache_for(-5) == uid_import.CACHE_MIN_SECONDS
    assert uid_import._cache_for(True) == uid_import.CACHE_MIN_SECONDS
    assert uid_import._cache_for(None) == uid_import.CACHE_MIN_SECONDS


def test_concurrent_lookups_for_one_uid_share_one_request(market, monkeypatch, db):
    upstream = Upstream(monkeypatch, player())
    upstream.hold = threading.Event()
    results = []

    def look():
        results.append(uid_import.fetch(UID)["name"])

    threads = [threading.Thread(target=look) for _ in range(5)]
    for thread in threads:
        thread.start()
    while not upstream.calls:
        threading.Event().wait(0.01)
    threading.Event().wait(0.1)
    upstream.hold.set()
    for thread in threads:
        thread.join(5)
    assert results == ["Pip Tester"] * 5
    assert len(upstream.calls) == 1


def test_a_failure_is_shared_by_waiting_lookups(market, monkeypatch):
    upstream = Upstream(monkeypatch, status=500)
    upstream.hold = threading.Event()
    errors = []

    def look():
        try:
            uid_import.fetch(UID)
        except uid_import.UidImportUnavailable as failure:
            errors.append(failure)

    threads = [threading.Thread(target=look) for _ in range(3)]
    for thread in threads:
        thread.start()
    while not upstream.calls:
        threading.Event().wait(0.01)
    threading.Event().wait(0.1)
    upstream.hold.set()
    for thread in threads:
        thread.join(5)
    assert len(errors) == 3
    assert len(upstream.calls) == 1


def test_upstream_requests_are_bounded(monkeypatch):
    slots = threading.BoundedSemaphore(1)
    slots.acquire()
    monkeypatch.setattr(uid_import, "_upstream_slots", slots)
    monkeypatch.setattr(get_settings(), "uid_import_timeout", 0.05)
    with pytest.raises(uid_import.UidImportSlow):
        uid_import.fetch(UID)


LOOK_URL = "/api/editor/players/discord/{id}/look"


def studio_piece(slot):
    return {"file": f"p/{slot}.glb", "name": {"eng": slot}, "slot": slot}


STUDIO = {
    "body": {"file": "body.glb"},
    "slots": [{"id": "hat"}, {"id": "hair", "body": True}, {"id": "top"}],
    "skins": [{"id": "1", "color": "#ffccaa"}],
    "pieces": {
        "90001": studio_piece("hat"),
        "90003": studio_piece("hair"),
        "60372": studio_piece("top"),
    },
}


@pytest.fixture()
def studio(monkeypatch):
    monkeypatch.setattr(studio_look, "manifest", lambda: studio_look.read_manifest(STUDIO))


@pytest.fixture()
def bot(make_bot):
    return make_bot(name="mobai", scopes=(SCOPE_PROFILE,))


def saved_character(db, name="id-member"):
    from sqlalchemy import select

    from app.models import User

    db.expire_all()
    user = db.scalar(select(User).where(User.discord_id == name))
    return (user.planet or {}).get("character")


def test_a_bot_saves_the_look_of_a_uid_for_a_linked_account(
    login, bot, market, studio, monkeypatch, db
):
    login("member")
    Upstream(monkeypatch, player())
    response = bot.post(LOOK_URL.format(id="id-member"), {"uid": UID})
    assert response.status_code == 200, response.text
    assert response.json() == {
        "uid": UID,
        "saved": True,
        "pieces": {"hat": 90001, "hair": 90003, "top": 60372},
        "colors": {},
        "worn": 2,
        "left": 2,
        "overlap": 0,
        "replaced": False,
    }
    assert saved_character(db) == {"pieces": {"hat": 90001, "hair": 90003, "top": 60372}}


def test_a_saved_look_is_replaced_and_its_colors_are_kept(
    login, bot, market, studio, monkeypatch, db
):
    who = login("member")
    saved = who.post(
        "/api/auth/planet",
        json={"character": {"pieces": {"top": 60372}, "skin": "2", "hair_color": "4"}},
    )
    assert saved.status_code == 200, saved.text
    Upstream(monkeypatch, player())
    body = bot.post(LOOK_URL.format(id="id-member"), {"uid": UID}).json()
    assert body["replaced"] is True
    assert body["colors"] == {"skin": "2", "hair_color": "4"}
    assert saved_character(db)["skin"] == "2"
    assert who.get("/api/auth/planet").json()["character"]["pieces"]["hat"] == 90001


def test_the_rest_of_the_planet_is_untouched_by_a_saved_look(
    login, bot, market, studio, monkeypatch, db
):
    who = login("member")
    who.post("/api/auth/planet", json={"name": "Home", "galaxy": "g1"})
    Upstream(monkeypatch, player())
    bot.post(LOOK_URL.format(id="id-member"), {"uid": UID})
    planet = who.get("/api/auth/planet").json()
    assert (planet["name"], planet["galaxy"]) == ("Home", "g1")


def test_a_look_with_nothing_the_studio_knows_saves_nothing(
    login, bot, market, studio, monkeypatch, db
):
    login("member")
    Upstream(monkeypatch, player(social_limbs_data=[], appearance_attrib_data={}))
    body = bot.post(LOOK_URL.format(id="id-member"), {"uid": UID}).json()
    assert body["saved"] is False
    assert (body["pieces"], body["colors"], body["worn"]) == ({}, {}, 0)
    assert saved_character(db) is None


def test_an_account_that_does_not_exist_is_refused_before_any_lookup(
    bot, market, studio, monkeypatch
):
    upstream = Upstream(monkeypatch, player())
    assert bot.post(LOOK_URL.format(id="id-nobody"), {"uid": UID}).status_code == 404
    assert upstream.calls == []


def test_only_keys_with_the_profile_scope_may_save_a_look(login, make_bot, anon, market, studio):
    login("member")
    url = LOOK_URL.format(id="id-member")
    assert anon.post(url, json={"uid": UID}).status_code in (401, 403)
    assert login("admin").post(url, json={"uid": UID}).status_code == 403
    other = make_bot(name="other", role="admin", scopes=("market:write",))
    assert other.post(url, json={"uid": UID}).status_code == 403


def test_a_bad_uid_or_extra_field_is_refused(login, bot, market, studio, monkeypatch):
    login("member")
    upstream = Upstream(monkeypatch, player())
    url = LOOK_URL.format(id="id-member")
    assert bot.post(url, json={"uid": "12"}).status_code == 422
    assert bot.post(url, json={"uid": UID, "extra": 1}).status_code == 422
    assert upstream.calls == []


def test_a_look_follows_the_same_switch_and_upstream_errors(
    login, bot, market, studio, monkeypatch
):
    login("member")
    url = LOOK_URL.format(id="id-member")
    Upstream(monkeypatch, status=400)
    assert bot.post(url, json={"uid": UID}).status_code == 404
    Upstream(monkeypatch, fail=httpx.ReadTimeout("slow"))
    assert bot.post(url, {"uid": "700123457"}).status_code == 504
    monkeypatch.setattr(get_settings(), "uid_import_enabled", False)
    upstream = Upstream(monkeypatch, player())
    assert bot.post(url, json={"uid": UID}).status_code == 503
    assert upstream.calls == []


def test_a_look_is_rate_limited_per_discord_user(login, bot, market, studio, monkeypatch):
    login("member")
    login("admin")
    Upstream(monkeypatch, player())
    codes = [bot.post(LOOK_URL.format(id="id-member"), {"uid": UID}).status_code for _ in range(8)]
    assert codes[: uid_import.LOOKUPS_PER_MINUTE] == [200] * uid_import.LOOKUPS_PER_MINUTE
    assert codes[uid_import.LOOKUPS_PER_MINUTE :] == [429, 429]
    assert bot.post(LOOK_URL.format(id="id-admin"), {"uid": UID}).status_code == 200


def test_an_unreachable_studio_manifest_is_unavailable(login, bot, market, monkeypatch):
    login("member")
    Upstream(monkeypatch, player())
    monkeypatch.setattr(get_settings(), "studio_manifest_url", "")
    assert bot.post(LOOK_URL.format(id="id-member"), {"uid": UID}).status_code == 503


def test_a_long_region_is_dropped_before_it_is_remembered():
    reduced = uid_import.reduce({"region": "A" * 900_000, "player_info": {}})
    assert reduced["region"] is None
    assert uid_import.reduce({"region": "ASIA", "player_info": {}})["region"] == "ASIA"
    assert uid_import.reduce({"region": ["ASIA"], "player_info": {}})["region"] is None


def test_a_huge_number_from_upstream_is_ignored_not_a_crash(login, market, monkeypatch):
    huge = 10**400
    Upstream(
        monkeypatch,
        player(
            crop_market_info={
                "crop_on_shelf_list": [
                    {"crop_tag": "Tomato-chs", "price_multiplier": huge},
                    {"crop_tag": "Wheat-chs", "price_multiplier": 1},
                ]
            }
        ),
    )
    response = ask(login("member"))
    assert response.status_code == 200, response.text
    assert [crop["id"] for crop in response.json()["market"]["crops"]] == ["wheat"]
    assert uid_import._whole(2**53) is None
    assert uid_import._whole(2**53 - 1) == 2**53 - 1


def test_deeply_nested_json_is_unreadable_not_a_crash(login, market, monkeypatch):
    Upstream(monkeypatch, b"[" * 200_000)
    assert ask(login("member")).status_code == 502


@pytest.mark.parametrize("status", [429, 500, 503])
def test_a_throttled_upstream_is_not_asked_again_at_once(login, market, monkeypatch, status):
    upstream = Upstream(monkeypatch, status=status)
    who = login("member")
    assert ask(who).status_code == 502
    assert ask(who).status_code == 502
    assert len(upstream.calls) == 1


def test_a_throttled_upstream_is_asked_again_after_a_few_seconds(login, market, monkeypatch):
    upstream = Upstream(monkeypatch, status=429)
    who = login("member")
    ask(who)
    uid_import._cache[UID] = (0.0, uid_import._cache[UID][1])
    ask(who)
    assert len(upstream.calls) == 2


class Dripping:
    def __init__(self, monkeypatch, pause):
        self.pause, self.calls = pause, 0
        monkeypatch.setattr(uid_import.httpx, "stream", self)

    status_code = 200

    @contextlib.contextmanager
    def __call__(self, method, url, **kwargs):
        self.calls += 1
        yield self

    def iter_bytes(self):
        for _ in range(500):
            time.sleep(self.pause)
            yield b" "


def test_a_slow_drip_is_cut_off_by_a_total_deadline(login, market, monkeypatch):
    monkeypatch.setattr(uid_import, "DEADLINE_SECONDS", 0.2)
    Dripping(monkeypatch, 0.05)
    started = time.monotonic()
    assert ask(login("member")).status_code == 504
    assert time.monotonic() - started < 2


@pytest.mark.parametrize("uid", ["７００１２３４５６", "۷۰۰۱۲۳۴۵۶"])
def test_non_ascii_digits_are_refused_by_both_routes(login, bot, monkeypatch, uid):
    upstream = Upstream(monkeypatch, player())
    login("member")
    assert ask(login("member"), uid).status_code == 422
    assert bot.post(LOOK_URL.format(id="id-member"), {"uid": uid}).status_code == 422
    assert upstream.calls == []


def test_a_look_is_limited_per_api_key_across_discord_users(
    login, bot, market, studio, monkeypatch
):
    monkeypatch.setattr(uid_import, "KEY_LOOKUPS_PER_MINUTE", 3)
    for name in ("member", "admin", "editor"):
        login(name)
    Upstream(monkeypatch, player())
    codes = [
        bot.post(LOOK_URL.format(id=f"id-{name}"), {"uid": UID}).status_code
        for name in ("member", "admin", "editor", "member")
    ]
    assert codes == [200, 200, 200, 429]


def test_unknown_accounts_do_not_spend_limits_or_create_limiter_keys(
    bot, market, studio, monkeypatch
):
    from app.deps import write_limiter

    Upstream(monkeypatch, player())
    before = set(write_limiter._hits)
    for number in range(10):
        assert bot.post(LOOK_URL.format(id=f"id-nobody{number}"), {"uid": UID}).status_code == 404
    assert set(write_limiter._hits) == before


@pytest.mark.parametrize(
    ("base", "multiplier", "low", "high", "shown"),
    [
        (12, 142, 6, 24, 18),
        (24, 45, 12, 48, 12),
        (24, 108, 12, 48, 26),
        (12, 146, 6, 24, 18),
        (24, 57, 12, 48, 14),
        (24, 69, 12, 48, 17),
        (24, 1000, 12, 48, 48),
        (6, 1, 6, 24, 6),
    ],
)
def test_a_crop_price_rounds_up_and_stays_in_range(base, multiplier, low, high, shown):
    assert uid_import.crop_price(base, multiplier, low, high) == shown


def test_a_neighbor_without_a_picture_is_left_out_and_counted(market, db, monkeypatch, login):
    import_data(
        db,
        {
            "format": 1,
            "entities": [
                {**grown("neighbor.502", "Kookoo"), "icon": "/art/kookoo.svg"},
                {
                    key: value
                    for key, value in grown("neighbor.503", "Pictureless").items()
                    if key != "icon"
                },
            ],
            "datasets": {},
        },
    )
    db.commit()
    Upstream(monkeypatch, {**player(social_most_favor_npc_list=[502, 501, 503]), "region": "NA"})
    body = ask(login("member")).json()
    assert body["neighbors"] == ["neighbor.501"]
    assert body["dropped"]["neighbors"] == 2
