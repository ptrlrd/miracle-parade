import logging
import re

import pytest
from pydantic import SecretStr
from sqlalchemy import func, select

from app.config import get_settings
from app.deps import write_limiter
from app.models import HoyolabJob, HoyolabLink, HoyolabUsage, User, UserSession
from app.services import auth as auth_service
from app.services import hoyolab_consent, hoyolab_discord, hoyolab_links, hoyolab_vault
from app.services.editing import (
    ALL_SCOPES,
    SCOPE_HOYOLAB,
    SCOPE_HOYOLAB_COOKIES,
    SCOPE_MARKET,
)

SENTINEL = "v2_sentinel-cookie-value"
CHECKIN = {"ltuid_v2": "4000001", "ltoken_v2": SENTINEL, "ltmid_v2": "sentinelmid_hy"}
REDEEM = {"account_id_v2": "4000001", "cookie_token_v2": SENTINEL, "account_mid_v2": "mid_hy"}
URL = "/api/editor/hoyolab"
LINK = f"{URL}/discord/id-newcomer/link"


def body(**changes):
    return {
        "cookies": CHECKIN,
        "understood": True,
        "ownAccount": True,
        "consentVersion": 1,
        "source": "discord",
        "username": "newcomer",
        **changes,
    }


@pytest.fixture(autouse=True)
def private_key(monkeypatch):
    public, private = hoyolab_vault.new_keys()
    settings = get_settings()
    monkeypatch.setattr(settings, "hoyolab_enabled", True)
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", "id-newcomer, id-member, id-other")
    monkeypatch.setattr(settings, "hoyolab_public_key", public)
    return private


@pytest.fixture()
def bot(make_bot):
    return make_bot(name="links", scopes=(SCOPE_HOYOLAB, SCOPE_HOYOLAB_COOKIES))


def on_site(client, **changes):
    cookies = "; ".join(f"{name}={value}" for name, value in {**CHECKIN, **REDEEM}.items())
    form = {"cookies": cookies, "understood": True, "ownAccount": True, "consentVersion": 1}
    return client.post(f"{URL}/link", json={**form, **changes})


def only_link(db):
    db.expire_all()
    return db.scalar(select(HoyolabLink))


def count(db, model):
    db.expire_all()
    return db.scalar(select(func.count()).select_from(model))


def reason(response):
    return response.status_code, response.json().get("reason")


def test_a_newcomer_gets_a_plain_member_account_and_a_checkin_only_link(
    bot, db, private_key, monkeypatch
):
    response = bot.post(LINK, json=body())
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    user = db.scalar(select(User).where(User.discord_id == "id-newcomer"))
    assert (user.username, user.role, user.is_bot) == ("newcomer", "member", False)
    assert (user.avatar, user.last_login_at, user.planet) == (None, None, {})
    assert count(db, UserSession) == 0
    link = only_link(db)
    assert (link.user_id, link.source, link.consent_version) == (user.id, "discord", 1)
    assert (link.auto_checkin, link.auto_redeem, link.has_redeem) == (True, False, False)
    monkeypatch.setattr(get_settings(), "hoyolab_private_keys", SecretStr(private_key))
    opened = hoyolab_vault.unseal(
        link.user_id, hoyolab_vault.SealedCookies(link.key_id, link.secret)
    )
    assert opened.as_dict() == CHECKIN
    (job,) = db.scalars(select(HoyolabJob))
    assert (job.kind, job.source, job.state) == ("verify", "discord", "queued")
    shown = response.json()["link"]
    assert (shown["source"], shown["redeem"]["hasCookies"]) == ("discord", False)


def test_signing_in_later_reaches_the_same_account_and_link(bot, login, db):
    assert bot.post(LINK, json=body(username="old name")).status_code == 200
    page = login("member", "newcomer").get(URL).json()
    assert page["link"]["source"] == "discord"
    (user,) = db.scalars(select(User).where(User.discord_id == "id-newcomer"))
    assert user.username == "newcomer" and user.last_login_at is not None


def test_an_existing_account_keeps_its_name_and_role(bot, login, db):
    login("editor", "member")
    url = f"{URL}/discord/id-member/link"
    assert bot.post(url, json=body(username="someone else")).status_code == 200
    (user,) = db.scalars(select(User).where(User.discord_id == "id-member"))
    assert (user.username, user.role) == ("member", "editor")


def test_the_older_names_work_too(bot, db):
    older = {"ltuid": "4000001", "ltoken": SENTINEL}
    assert bot.post(LINK, json=body(cookies=older)).status_code == 200
    assert only_link(db).has_redeem is False


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({"cookies": {"ltuid_v2": "1", "ltoken_v2": SENTINEL}}, (422, "missing_checkin_cookies")),
        ({"cookies": {}}, (422, "missing_checkin_cookies")),
        ({"cookies": {**CHECKIN, "stoken": SENTINEL}}, (422, None)),
        (
            {"cookies": {"ltuid": "1", "ltoken": SENTINEL, "stoken_v2": "x"}},
            (422, "stoken_refused"),
        ),
        ({"cookies": {"ltuid": "1", "ltoken": SENTINEL, "_ga": SENTINEL}}, (422, "extra_cookies")),
        ({"cookies": REDEEM}, (422, "extra_cookies")),
        ({"cookies": {**CHECKIN, "ltmid_v2": f"stoken={SENTINEL}"}}, (422, "invalid_value")),
        ({"cookies": {**CHECKIN, "ltuid_v2": SENTINEL}}, (422, "invalid_value")),
        ({"cookies": {**CHECKIN, "ltoken_v2": f"{SENTINEL} x"}}, (422, "invalid_value")),
        ({"cookies": "; ".join(f"{k}={v}" for k, v in CHECKIN.items())}, (422, None)),
        ({"cookies": {**CHECKIN, "ltoken_v2": [SENTINEL]}}, (422, None)),
        ({"stoken": SENTINEL}, (422, None)),
        ({"autoRedeem": True}, (422, None)),
        ({"source": "site"}, (422, None)),
        ({"understood": False}, (422, None)),
        ({"ownAccount": False}, (422, None)),
        ({"consentVersion": 0}, (409, "consent_changed")),
        ({"consentVersion": 2}, (409, "consent_changed")),
    ],
)
def test_a_bad_request_is_refused_not_repeated_and_leaves_nothing(
    bot, db, changes, expected, caplog
):
    caplog.set_level(logging.DEBUG)
    response = bot.post(LINK, json=body(**changes))
    assert reason(response) == expected
    assert SENTINEL not in response.text + caplog.text
    assert db.scalar(select(User).where(User.discord_id == "id-newcomer")) is None
    assert count(db, HoyolabLink) == 0


def test_cookies_are_in_no_answer_and_no_log(bot, login, db, caplog):
    caplog.set_level(logging.DEBUG)
    answers = [
        bot.post(LINK, json=body()),
        bot.post(LINK, json=body()),
        bot.get(f"{URL}/discord/id-newcomer"),
        login("member", "newcomer").get(URL),
        bot.post(f"{URL}/discord/id-newcomer/unlink"),
    ]
    assert [answer.status_code for answer in answers] == [200] * 5
    text = "".join(answer.text for answer in answers) + caplog.text
    for hidden in (SENTINEL, "4000001", "sentinelmid_hy"):
        assert hidden not in text


def test_an_unexpected_failure_shows_and_logs_no_cookie(bot, monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)

    def broken(*_args):
        raise RuntimeError("sealing broke")

    monkeypatch.setattr(hoyolab_vault, "seal", broken)
    with pytest.raises(RuntimeError) as failure:
        bot.post(LINK, json=body())
    assert SENTINEL not in caplog.text + str(failure.getrepr(style="short"))


def test_the_route_needs_both_scopes(make_bot, login, anon, db):
    for name, scopes in (
        ("status only", (SCOPE_HOYOLAB,)),
        ("cookies only", (SCOPE_HOYOLAB_COOKIES,)),
        ("others", (*ALL_SCOPES, SCOPE_MARKET)),
    ):
        key = make_bot(name=name, scopes=scopes)
        assert key.post(LINK, json=body()).status_code == 403
        assert key.post(LINK, json={}).status_code == 403
    assert login("admin").post(LINK, json=body()).status_code == 403
    assert anon.post(LINK, json=body()).status_code == 401
    assert count(db, HoyolabLink) == 0


def test_a_key_for_it_can_be_made(db):
    scopes = ("hoyolab:link", "hoyolab:link-cookies")
    _user, key = auth_service.create_bot(db, "links", "member", scopes)
    assert auth_service.api_key_for(db, key).scopes == list(scopes)
    assert SCOPE_HOYOLAB_COOKIES not in ALL_SCOPES


@pytest.mark.parametrize(
    ("setting", "value"),
    [
        ("hoyolab_enabled", False),
        ("hoyolab_allowed_discord_ids", ""),
        ("hoyolab_allowed_discord_ids", "id-other"),
        ("hoyolab_public_key", ""),
    ],
)
def test_nothing_is_made_or_offered_while_it_is_not_available(bot, db, monkeypatch, setting, value):
    monkeypatch.setattr(get_settings(), setting, value)
    assert reason(bot.post(LINK, json=body())) == (403, "not_available")
    assert bot.get(f"{URL}/discord/id-newcomer").json()["discordLink"] is None
    assert db.scalar(select(User).where(User.discord_id == "id-newcomer")) is None


def test_the_offer_carries_the_text_and_its_version_only_for_a_key_that_may_link(bot, make_bot):
    page = f"{URL}/discord/id-newcomer"
    assert bot.get(page).json()["discordLink"] == {
        "consentVersion": hoyolab_consent.DISCORD_CONSENT_VERSION,
        "consentText": hoyolab_consent.DISCORD_CONSENT_TEXT,
    }
    limited = make_bot(name="status only", scopes=(SCOPE_HOYOLAB,))
    assert limited.get(page).json()["discordLink"] is None


def test_the_consent_text_fits_one_discord_message_and_says_what_matters():
    text = hoyolab_consent.DISCORD_CONSENT_TEXT
    assert len(text) <= 2000
    for said in (
        "through Discord to Mobai",
        "Linking on the website avoids that",
        "at your own risk",
        "`/hoyolab unlink` deletes your cookies",
        "it is your own account",
        "daily check-in only",
    ):
        assert said in text


def test_a_link_made_on_the_site_is_never_replaced(bot, login, db):
    member = login("member")
    assert on_site(member, autoRedeem=True).status_code == 200
    before = only_link(db)
    kept = (before.secret, before.has_redeem, before.auto_redeem, before.source)
    url = f"{URL}/discord/id-member/link"
    refused = bot.post(url, json=body())
    assert reason(refused) == (409, "linked_on_site")
    assert "Unlink first, or link again there." in refused.json()["detail"]
    after = only_link(db)
    assert (after.secret, after.has_redeem, after.auto_redeem, after.source) == kept
    assert db.scalar(select(HoyolabUsage)).links_today == 1
    assert bot.post(f"{URL}/discord/id-member/unlink").json() == {"unlinked": True}
    assert bot.post(url, json=body()).status_code == 200


def test_linking_again_in_discord_keeps_the_message_choice(bot, db):
    bot.post(LINK, json=body())
    bot.post(f"{URL}/discord/id-newcomer/settings", json={"notify": "off", "autoCheckin": False})
    before = only_link(db).secret
    assert bot.post(LINK, json=body()).status_code == 200
    link = only_link(db)
    assert (link.notify, link.auto_checkin) == ("off", True)
    assert link.secret != before and count(db, HoyolabJob) == 1


def test_the_site_can_add_codes_to_a_link_made_in_discord(bot, login, db):
    bot.post(LINK, json=body())
    refused = bot.post(f"{URL}/discord/id-newcomer/settings", json={"autoRedeem": True})
    assert reason(refused) == (409, "missing_redeem_cookies")
    assert on_site(login("member", "newcomer"), autoRedeem=True).status_code == 200
    link = only_link(db)
    assert (link.source, link.has_redeem, link.auto_redeem) == ("site", True, True)


def test_each_consent_version_only_stops_the_links_made_with_it(bot, login, monkeypatch):
    bot.post(LINK, json=body())
    member = login("member")
    on_site(member)

    def outdated():
        shown = [bot.get(f"{URL}/discord/id-{name}").json() for name in ("newcomer", "member")]
        return [each["link"]["checkin"]["status"] == "consent_outdated" for each in shown]

    assert outdated() == [False, False]
    monkeypatch.setattr(hoyolab_links, "DISCORD_CONSENT_VERSION", 2)
    assert outdated() == [True, False]
    monkeypatch.setattr(hoyolab_links, "DISCORD_CONSENT_VERSION", 1)
    monkeypatch.setattr(hoyolab_links, "CONSENT_VERSION", 2)
    assert outdated() == [False, True]


def test_the_daily_quota_is_shared_with_the_site(bot, login):
    member = login("member")
    for _ in range(2):
        assert on_site(member).status_code == 200
        assert member.post(f"{URL}/unlink").status_code == 200
    url = f"{URL}/discord/id-member/link"
    assert [bot.post(url, json=body()).status_code for _ in range(3)] == [200] * 3
    assert reason(bot.post(url, json=body())) == (429, "daily_limit")


def test_attempts_are_limited_per_person(bot, monkeypatch):
    monkeypatch.setattr(hoyolab_links, "BOT_ACTIONS_PER_MINUTE", 2)
    answers = [bot.post(LINK, json=body(cookies={})).status_code for _ in range(3)]
    assert answers == [422, 422, 429]
    assert bot.post(f"{URL}/discord/id-other/link", json=body()).status_code == 200


def test_all_links_from_discord_share_a_low_ceiling(bot, make_bot, monkeypatch, db):
    assert hoyolab_discord.LINKS_PER_HOUR <= 30
    monkeypatch.setattr(hoyolab_discord, "LINKS_PER_HOUR", 2)
    assert bot.post(LINK, json=body(cookies={})).status_code == 422
    for name in ("newcomer", "member"):
        assert bot.post(f"{URL}/discord/id-{name}/link", json=body()).status_code == 200
    second_key = make_bot(name="second", scopes=(SCOPE_HOYOLAB, SCOPE_HOYOLAB_COOKIES))
    other = f"{URL}/discord/id-other/link"
    assert reason(second_key.post(other, json=body())) == (429, "link_limit")
    assert db.scalar(select(User).where(User.discord_id == "id-other")) is None
    write_limiter.reset()
    assert second_key.post(other, json=body()).status_code == 200


def test_the_consent_text_is_plain_discord_text():
    assert not re.search(r"</?\w+>|[‘’“”—]", hoyolab_consent.DISCORD_CONSENT_TEXT)
