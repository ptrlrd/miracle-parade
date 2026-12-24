# ruff: noqa: F811
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.models import (
    AnonymousPassport,
    AnonymousPassportReport,
    MarketListing,
    MarketReport,
    User,
)
from app.services import market
from tests.test_anonymous_passport import ANON, card, make, passport_card
from tests.test_market import BASE, TOKEN, open_market, post, stocked  # noqa: F401
from tests.test_market_passport import CROPS, neighbors, set_player  # noqa: F401
from tests.test_passport_photo import portrait, storage  # noqa: F401

PRICES = {"server": "asia", "crops": CROPS}


def stale(moment=None):
    return (moment or datetime.now(UTC) - timedelta(days=2)).isoformat()


def test_a_visitor_saves_prices_and_the_card_shows_them(anon, db, stocked, neighbors):
    made = make(anon, prices=PRICES)
    assert made.status_code == 200, made.text
    passport = made.json()["passport"]
    assert passport["prices"]["server"] == "asia"
    assert passport["prices"]["crops"] == CROPS
    shown = card(anon, passport["token"])
    assert [(crop["id"], crop["price"]) for crop in shown["crops"]] == [
        ("wheat", 17),
        ("tomato", 12),
    ]
    assert shown["shop"] == [] and shown["server"] == "asia"
    assert db.scalars(select(MarketListing)).all() == []


def test_saving_without_prices_keeps_them_and_an_empty_list_removes_them(
    anon, db, stocked, neighbors
):
    first = make(anon, prices=PRICES).json()
    kept = make(anon, first["token"], theme="night").json()["passport"]
    assert kept["prices"]["crops"] == CROPS
    cleared = make(anon, first["token"], prices={"server": "asia", "crops": []}).json()["passport"]
    assert cleared["prices"] == {"server": None, "crops": []}
    assert card(anon, cleared["token"])["crops"] == []


def test_prices_stop_showing_at_the_next_price_change(anon, db, stocked, neighbors):
    passport = make(anon, prices=PRICES).json()["passport"]
    row = db.scalars(select(AnonymousPassport)).one()
    row.prices = {**row.prices, "savedAt": stale()}
    db.commit()
    assert card(anon, passport["token"])["crops"] == []


def test_the_expiry_follows_the_servers_price_change(anon, db, stocked, neighbors):
    passport = make(anon, prices=PRICES).json()["passport"]
    row = db.scalars(select(AnonymousPassport)).one()
    now = datetime.now(UTC)
    just_before = market.last_price_change("asia", now) - timedelta(minutes=1)
    just_after = market.last_price_change("asia", now) + timedelta(seconds=1)
    row.prices = {**row.prices, "savedAt": stale(just_before)}
    db.commit()
    assert card(anon, passport["token"])["crops"] == []
    row.prices = {**row.prices, "savedAt": stale(just_after)}
    db.commit()
    assert len(card(anon, passport["token"])["crops"]) == 2


def test_prices_are_checked_like_a_listings(anon, db, stocked, neighbors):
    for bad in (
        {"server": "asia", "crops": [{"id": "wheat", "price": 9999}]},
        {"server": "asia", "crops": [{"id": "nope", "price": 10}]},
        {"server": "asia", "crops": [{"id": "wheat", "price": 17}, {"id": "wheat", "price": 18}]},
        {"server": "mars", "crops": CROPS},
    ):
        assert make(anon, prices=bad).status_code == 422, bad
    assert db.scalars(select(AnonymousPassport)).all() == []


def test_too_many_crops_are_refused(anon, db, stocked, neighbors, monkeypatch):
    monkeypatch.setattr(market, "MAX_CROPS", 1)
    assert make(anon, prices=PRICES).status_code == 422


def test_another_device_cannot_change_the_prices(anon, make_client, db, stocked, neighbors):
    mine = make(anon, prices=PRICES).json()
    other = make_client()
    stranger = make(other, prices={"server": "asia", "crops": [{"id": "wheat", "price": 7}]})
    assert stranger.json()["passport"]["token"] != mine["passport"]["token"]
    assert card(anon, mine["passport"]["token"])["crops"][0]["price"] == 17
    forged = other.post(
        ANON,
        json={
            "player": {"name": "Pip", "uid": "", "server": "asia", "starCode": "", "neighbor": ""}
        },
        headers={TOKEN: mine["passport"]["token"]},
    )
    assert forged.status_code == 200
    assert card(anon, mine["passport"]["token"])["crops"][0]["price"] == 17


def test_a_member_saves_prices_without_a_listing(login, anon, db, stocked, neighbors):
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    token = member.get(f"{BASE}/passport").json()["token"]
    saved = member.post(f"{BASE}/passport/prices", json=PRICES)
    assert saved.status_code == 200, saved.text
    assert saved.json()["prices"]["crops"] == CROPS
    assert member.get(f"{BASE}/passport").json()["prices"]["crops"] == CROPS
    shown = passport_card(anon, token).json()
    assert [crop["id"] for crop in shown["crops"]] == ["wheat", "tomato"]
    assert db.scalars(select(MarketListing)).all() == []
    assert member.get(f"{BASE}/mine").json() == {"listing": None}


def test_member_prices_need_a_member_and_valid_prices(login, anon, db, stocked, neighbors):
    assert anon.post(f"{BASE}/passport/prices", json=PRICES).status_code == 401
    member = login("member")
    bad = member.post(
        f"{BASE}/passport/prices", json={"server": "asia", "crops": [{"id": "x", "price": 1}]}
    )
    assert bad.status_code == 422
    assert (
        member.post(
            f"{BASE}/passport/prices", json={"server": "asia", "crops": [], "extra": 1}
        ).status_code
        == 422
    )
    assert member.get(f"{BASE}/passport").json()["prices"] == {"server": None, "crops": []}


def test_member_prices_expire_and_can_be_removed(login, anon, db, stocked, neighbors):
    member = login("member")
    token = member.get(f"{BASE}/passport").json()["token"]
    member.post(f"{BASE}/passport/prices", json=PRICES)
    user = db.scalars(select(User).where(User.username == "member")).one()
    user.passport_prices = {**user.passport_prices, "savedAt": stale()}
    db.commit()
    assert passport_card(anon, token).json()["crops"] == []
    assert member.get(f"{BASE}/passport").json()["prices"]["crops"] == []
    member.post(f"{BASE}/passport/prices", json=PRICES)
    removed = member.post(f"{BASE}/passport/prices", json={"server": "asia", "crops": []})
    assert removed.json()["prices"] == {"server": None, "crops": []}
    assert passport_card(anon, token).json()["crops"] == []


def test_newer_passport_prices_win_over_an_older_listing_of_the_same_server(
    login, anon, db, stocked, neighbors
):
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu", server="asia")
    token = member.get(f"{BASE}/passport").json()["token"]
    listed = post(member, server="asia", crops=CROPS, shop=[])
    assert listed.status_code == 200, listed.text
    member.post(
        f"{BASE}/passport/prices",
        json={
            "server": "asia",
            "crops": [{"id": "wheat", "price": 19}, {"id": "tomato", "price": 13}],
        },
    )
    shown = passport_card(anon, token).json()
    assert [crop["price"] for crop in shown["crops"]] == [19, 13]
    assert member.get(f"{BASE}/mine").json()["listing"]["crops"][0]["price"] == 17


def test_signing_in_carries_the_visitor_prices(anon, login, db, stocked, neighbors):
    token = make(anon, prices=PRICES).json()["token"]
    public = db.scalars(select(AnonymousPassport)).one().public_token
    member = login("member")
    claimed = member.post(f"{ANON}/claim", json={}, headers={TOKEN: token})
    assert claimed.status_code == 200, claimed.text
    assert claimed.json()["prices"]["crops"] == CROPS
    assert [crop["id"] for crop in card(anon, public)["crops"]] == ["wheat", "tomato"]


def test_a_changed_uid_drops_old_visitor_prices(anon, db, stocked, neighbors):
    first = make(anon, prices=PRICES).json()
    other = {"name": "Pip", "uid": "800712399", "server": "asia", "starCode": "", "neighbor": ""}
    again = anon.post(
        ANON,
        json={"player": other, "planetName": "Moonlit"},
        headers={TOKEN: first["token"]},
    )
    assert again.json()["passport"]["prices"]["crops"] == []


def test_a_visitor_picks_hobbies_in_order_and_the_card_shows_them(anon, db, stocked, neighbors):
    made = make(anon, activities=["fishing", "cooking", "decorating"])
    assert made.status_code == 200, made.text
    passport = made.json()["passport"]
    assert passport["activities"] == ["fishing", "cooking", "decorating"]
    assert card(anon, passport["token"])["activities"] == ["fishing", "cooking", "decorating"]
    kept = make(anon, made.json()["token"], theme="night").json()["passport"]
    assert kept["activities"] == ["fishing", "cooking", "decorating"]
    reordered = make(anon, made.json()["token"], activities=["cooking"]).json()["passport"]
    assert reordered["activities"] == ["cooking"]
    cleared = make(anon, made.json()["token"], activities=[]).json()["passport"]
    assert cleared["activities"] == []
    assert card(anon, cleared["token"])["activities"] == []


def test_hobbies_are_checked_on_the_server(anon, login, db, stocked, neighbors):
    for bad in (
        ["fishing", "fishing"],
        ["fishing", "cooking", "decorating", "farming"],
        ["flying"],
    ):
        assert make(anon, activities=bad).status_code == 422, bad
    assert db.scalars(select(AnonymousPassport)).all() == []
    member = login("member")
    for bad in (["fishing", "fishing"], ["nope"], ["a", "b", "c", "d"]):
        assert member.post(f"{BASE}/passport", json={"activities": bad}).status_code == 422, bad
    assert member.get(f"{BASE}/passport").json()["activities"] == []


def test_a_member_saves_hobbies_and_they_reach_the_card(login, anon, db, stocked, neighbors):
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu")
    token = member.get(f"{BASE}/passport").json()["token"]
    saved = member.post(f"{BASE}/passport", json={"activities": ["farming", "fishing"]})
    assert saved.status_code == 200, saved.text
    assert saved.json()["activities"] == ["farming", "fishing"]
    assert passport_card(anon, token).json()["activities"] == ["farming", "fishing"]
    assert member.post(f"{BASE}/passport", json={"theme": "night"}).json()["activities"] == [
        "farming",
        "fishing",
    ]
    assert anon.post(f"{BASE}/passport", json={"activities": ["fishing"]}).status_code == 401


def test_a_card_without_hobbies_has_an_empty_list(anon, db, stocked, neighbors):
    public = make(anon).json()["passport"]["token"]
    assert card(anon, public)["activities"] == []


def test_signing_in_carries_the_visitor_hobbies(anon, login, db, stocked, neighbors):
    token = make(anon, activities=["bugCatching", "outfits"]).json()["token"]
    member = login("member")
    claimed = member.post(f"{ANON}/claim", json={}, headers={TOKEN: token})
    assert claimed.status_code == 200, claimed.text
    assert claimed.json()["activities"] == ["bugCatching", "outfits"]
    user = db.scalars(select(User).where(User.username == "member")).one()
    db.refresh(user)
    assert user.passport_activities == ["bugCatching", "outfits"]


def test_a_claim_keeps_the_account_hobbies_unless_overwritten(anon, login, db, stocked, neighbors):
    token = make(anon, activities=["fishing"]).json()["token"]
    member = login("member")
    member.post(f"{BASE}/passport", json={"activities": ["cooking"]})
    set_player(member, name="Old Name")
    refused = member.post(f"{ANON}/claim", json={}, headers={TOKEN: token})
    assert refused.status_code == 409
    allowed = member.post(f"{ANON}/claim", json={"overwrite": True}, headers={TOKEN: token})
    assert allowed.json()["activities"] == ["fishing"]


def report_rows(db, model, **owner):
    for number in range(market.REPORTS_TO_HIDE):
        db.add(
            model(
                reason="other",
                reporter_hash=f"reporter-{number}",
                created_at=datetime.now(UTC),
                **owner,
            )
        )
    db.commit()


def test_a_long_hobby_id_is_refused_and_never_echoed(anon, login, db, stocked, neighbors):
    long_id = "x" * 5000
    refused = make(anon, activities=[long_id])
    assert refused.status_code == 422 and len(refused.text) < 300
    member = login("member")
    again = member.post(f"{BASE}/passport", json={"activities": [long_id]})
    assert again.status_code == 422 and len(again.text) < 300
    assert long_id not in refused.text and long_id not in again.text
    assert make(anon, activities=["fishing"]).status_code == 200


def test_a_visitor_passport_hidden_after_reports_cannot_be_claimed(
    anon, login, db, stocked, neighbors
):
    token = make(anon, prices=PRICES, activities=["fishing"]).json()["token"]
    row = db.scalars(select(AnonymousPassport)).one()
    report_rows(db, AnonymousPassportReport, passport_id=row.id)
    member = login("member")
    refused = member.post(f"{ANON}/claim", json={}, headers={TOKEN: token})
    assert refused.status_code == 403, refused.text
    user = db.scalars(select(User).where(User.username == "member")).one()
    assert not user.passport_prices and not user.passport_activities
    assert db.scalars(select(AnonymousPassport)).one().id == row.id


def test_a_hidden_listing_keeps_the_account_card_from_showing_prices_and_hobbies(
    login, anon, db, stocked, neighbors
):
    open_market(db)
    member = login("member")
    set_player(member, neighbor="neighbor.yuzu", server="asia")
    token = member.get(f"{BASE}/passport").json()["token"]
    member.post(f"{BASE}/passport", json={"activities": ["fishing", "cooking"]})
    member.post(f"{BASE}/passport/prices", json=PRICES)
    listed = post(member, server="asia", crops=CROPS, shop=[])
    assert listed.status_code == 200, listed.text
    shown = passport_card(anon, token).json()
    assert [crop["id"] for crop in shown["crops"]] == ["wheat", "tomato"]
    assert shown["activities"] == ["fishing", "cooking"]
    listing = db.scalars(select(MarketListing)).one()
    report_rows(db, MarketReport, listing_id=listing.id)
    hidden = passport_card(anon, token).json()
    assert hidden["crops"] == [] and hidden["activities"] == []
    assert member.get(f"{BASE}/passport").json()["prices"]["crops"] == CROPS
