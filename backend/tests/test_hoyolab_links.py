import json
import logging
import traceback
import uuid
from datetime import UTC, datetime, timedelta

import pytest
import sentry_sdk
from pydantic import SecretStr
from sentry_sdk.integrations._wsgi_common import request_body_within_bounds
from sentry_sdk.utils import event_from_exception
from sqlalchemy import func, select

from app import cli, main
from app.config import Settings, get_settings
from app.models import (
    HoyolabJob,
    HoyolabLink,
    HoyolabNotice,
    HoyolabRedemption,
    HoyolabUsage,
    User,
)
from app.services import hoyolab_links, hoyolab_vault, hoyolab_worker
from app.services.hoyolab_cookies import CookieError, parse_cookies
from app.services.hoyolab_vault import SealedCookies, VaultError

SENTINEL = "sentinel-cookie-value"
CHECKIN = {"ltuid_v2": "4000001", "ltoken_v2": SENTINEL, "ltmid_v2": "mid_hy"}
REDEEM = {"account_id_v2": "4000001", "cookie_token_v2": SENTINEL, "account_mid_v2": "mid_hy"}
OLD_CHECKIN = {"ltuid": "4000001", "ltoken": "old"}
OLD_REDEEM = {"account_id": "4000001", "cookie_token": "old-redeem"}
ONE, TWO = "1" * 18, "2" * 18
OWNED = (HoyolabLink, HoyolabRedemption, HoyolabJob, HoyolabNotice)


@pytest.fixture()
def use_keys(monkeypatch):
    def use(public, *private):
        monkeypatch.setattr(get_settings(), "hoyolab_public_key", public)
        monkeypatch.setattr(get_settings(), "hoyolab_private_keys", SecretStr(", ".join(private)))

    return use


@pytest.fixture()
def keys(use_keys):
    public, private = hoyolab_vault.new_keys()
    use_keys(public, private)
    return public, private


def add_link(db, name):
    user = User(username=name, discord_id=f"id-{name}")
    db.add(user)
    db.flush()
    sealed = hoyolab_vault.seal(user.id, parse_cookies(CHECKIN))
    now = datetime.now(UTC)
    db.add(
        HoyolabLink(
            user_id=user.id,
            key_id=sealed.key_id,
            secret=sealed.secret,
            consent_version=1,
            consented_at=now,
        )
    )
    db.flush()
    db.add(HoyolabRedemption(user_id=user.id, code="PLANET", outcome="ok"))
    db.add(HoyolabJob(user_id=user.id, kind="verify", source="site"))
    db.add(HoyolabNotice(user_id=user.id, kind="captcha"))
    db.commit()
    return user


def sealed_in(link):
    return SealedCookies(link.key_id, link.secret)


def count(db, model):
    return db.scalar(select(func.count()).select_from(model))


def test_a_pasted_header_keeps_only_the_named_cookies():
    pasted = {"_ga": "GA1.2", **CHECKIN, "login_ticket": "no", **REDEEM, "mi18nLang": "en-us"}
    header = "Cookie: " + "; ".join(f"{name}={value}" for name, value in pasted.items())
    cookies = parse_cookies(header)
    assert cookies.checkin == CHECKIN
    assert cookies.redeem == REDEEM
    assert cookies.as_dict() == {**CHECKIN, **REDEEM}


def test_older_names_are_accepted():
    cookies = parse_cookies({**OLD_CHECKIN, **OLD_REDEEM})
    assert (cookies.checkin, cookies.redeem) == (OLD_CHECKIN, OLD_REDEEM)


def test_newer_names_replace_older_ones():
    cookies = parse_cookies({**OLD_CHECKIN, **CHECKIN, **OLD_REDEEM})
    assert (cookies.checkin, cookies.redeem) == (CHECKIN, OLD_REDEEM)


def test_redeem_cookies_are_optional_and_never_half_kept():
    cookies = parse_cookies({**CHECKIN, "cookie_token_v2": "alone"})
    assert not cookies.has_redeem
    assert cookies.as_dict() == CHECKIN


def test_padding_and_quotes_survive_a_paste():
    cookies = parse_cookies('ltuid=4000001;\n ltoken="abc/+=="')
    assert cookies.checkin == {"ltuid": "4000001", "ltoken": "abc/+=="}


@pytest.mark.parametrize(
    ("pasted", "reason"),
    [
        ({**CHECKIN, "stoken": SENTINEL}, "stoken_refused"),
        ({**CHECKIN, "stoken_v2": SENTINEL}, "stoken_refused"),
        ({**CHECKIN, "SToken": SENTINEL}, "stoken_refused"),
        (f"ltuid=1; ltoken=a; stoken={SENTINEL}", "stoken_refused"),
        (REDEEM, "missing_checkin_cookies"),
        ({"ltuid_v2": "1", "ltoken_v2": SENTINEL}, "missing_checkin_cookies"),
        ("", "missing_checkin_cookies"),
        ({**CHECKIN, **REDEEM, "account_id_v2": "4000002"}, "different_accounts"),
        ({**CHECKIN, "ltuid_v2": SENTINEL}, "invalid_value"),
        ({**CHECKIN, "ltoken_v2": f"{SENTINEL}\r\nX: y"}, "invalid_value"),
        ({**CHECKIN, "ltoken_v2": f"{SENTINEL}; stoken=x"}, "invalid_value"),
        ({**CHECKIN, "ltoken_v2": "a" * 5000}, "invalid_value"),
    ],
)
def test_a_bad_paste_is_refused_without_repeating_it(pasted, reason):
    with pytest.raises(CookieError) as caught:
        parse_cookies(pasted)
    assert caught.value.reason == reason
    shown = "".join(traceback.format_exception(caught.value)) + repr(caught.value)
    assert SENTINEL not in shown


def test_seal_and_unseal_round_trip(keys):
    user_id = uuid.uuid4()
    cookies = parse_cookies({**CHECKIN, **REDEEM})
    sealed = hoyolab_vault.seal(user_id, cookies)
    assert hoyolab_vault.unseal(user_id, sealed) == cookies
    assert SENTINEL.encode() not in sealed.secret
    assert SENTINEL not in repr(sealed) + repr(cookies)
    assert hoyolab_vault.seal(user_id, cookies).secret != sealed.secret


def test_sealing_needs_only_the_public_key_and_opening_needs_the_private_one(keys, use_keys):
    use_keys(keys[0])
    user_id = uuid.uuid4()
    sealed = hoyolab_vault.seal(user_id, parse_cookies(CHECKIN))
    with pytest.raises(VaultError, match="unknown_key"):
        hoyolab_vault.unseal(user_id, sealed)


def test_a_row_moved_to_another_user_does_not_open(db, keys):
    first, second = add_link(db, "first"), add_link(db, "second")
    links = {link.user_id: link for link in db.scalars(select(HoyolabLink))}
    links[first.id].secret, links[second.id].secret = (
        links[second.id].secret,
        links[first.id].secret,
    )
    db.commit()
    for link in links.values():
        with pytest.raises(VaultError, match="wrong_user") as caught:
            hoyolab_vault.unseal(link.user_id, sealed_in(link))
        assert SENTINEL not in "".join(traceback.format_exception(caught.value))


def test_a_damaged_secret_does_not_open(keys):
    user_id = uuid.uuid4()
    sealed = hoyolab_vault.seal(user_id, parse_cookies(CHECKIN))
    for secret in (sealed.secret[:-1] + bytes([sealed.secret[-1] ^ 1]), b"", b"short"):
        with pytest.raises(VaultError, match="unreadable"):
            hoyolab_vault.unseal(user_id, SealedCookies(sealed.key_id, secret))


@pytest.mark.parametrize(
    ("public", "reason"), [("", "no_public_key"), (SENTINEL, "invalid_key"), ("é", "invalid_key")]
)
def test_sealing_with_a_bad_key_fails_quietly(use_keys, public, reason):
    use_keys(public)
    with pytest.raises(VaultError) as caught:
        hoyolab_vault.seal(uuid.uuid4(), parse_cookies(CHECKIN))
    assert caught.value.reason == reason
    assert SENTINEL not in "".join(traceback.format_exception(caught.value))


def test_rotation_rewraps_every_link_for_the_new_key(db, keys, use_keys, capsys):
    users = [add_link(db, "first"), add_link(db, "second")]
    new_public, new_private = hoyolab_vault.new_keys()
    use_keys(new_public, new_private, keys[1])
    assert cli.main(["hoyolab-rewrap"]) == 0
    assert json.loads(capsys.readouterr().out) == {"rewrapped": 2, "failed": 0}
    use_keys(new_public, new_private)
    db.expire_all()
    for user in users:
        link = db.get(HoyolabLink, user.id)
        assert link.key_id == hoyolab_vault.current_key_id()
        assert hoyolab_vault.unseal(user.id, sealed_in(link)).checkin == CHECKIN
    assert hoyolab_links.rewrap_all(db) == {"rewrapped": 0, "failed": 0}


def test_rotation_without_the_old_key_leaves_the_link_alone(db, keys, use_keys, capsys):
    user = add_link(db, "first")
    before = sealed_in(db.get(HoyolabLink, user.id))
    use_keys(*hoyolab_vault.new_keys())
    assert cli.main(["hoyolab-rewrap"]) == 1
    assert json.loads(capsys.readouterr().out) == {"rewrapped": 0, "failed": 1}
    db.expire_all()
    assert sealed_in(db.get(HoyolabLink, user.id)) == before


def test_printed_keys_work_together(use_keys, capsys):
    assert cli.main(["hoyolab-keys"]) == 0
    printed = dict(line.split("=", 1) for line in capsys.readouterr().out.splitlines())
    use_keys(printed["MP_HOYOLAB_PUBLIC_KEY"], printed["MP_HOYOLAB_PRIVATE_KEYS"])
    user_id = uuid.uuid4()
    sealed = hoyolab_vault.seal(user_id, parse_cookies(CHECKIN))
    assert hoyolab_vault.unseal(user_id, sealed).checkin == CHECKIN


def test_unlink_deletes_everything_of_that_user_only(db, keys):
    leaving, staying = add_link(db, "leaving"), add_link(db, "staying")
    assert hoyolab_links.unlink(db, leaving.id) is True
    db.commit()
    for model in OWNED:
        assert db.scalars(select(model.user_id)).all() == [staying.id]
    kept = {column.name for column in HoyolabUsage.__table__.columns}
    assert kept == {
        "user_id",
        "day",
        "calls_today",
        "manual_today",
        "codes_today",
        "links_today",
        "troubles_today",
        "pause_exempt_until",
    }
    assert db.get(User, leaving.id) is not None
    assert hoyolab_links.unlink(db, leaving.id) is False


def test_unlink_works_while_the_feature_is_off_and_without_keys(db, keys, use_keys):
    user = add_link(db, "leaving")
    use_keys("")
    assert get_settings().hoyolab_enabled is False
    assert hoyolab_links.unlink(db, user.id) is True


def test_the_cleanup_command_works_while_the_feature_is_off(db, keys, use_keys, capsys):
    watched, forgotten = add_link(db, "watched"), add_link(db, "forgotten")
    now = datetime.now(UTC)
    for user, days in ((watched, 6), (forgotten, 7)):
        link = db.get(HoyolabLink, user.id)
        link.notify = "off"
        link.excluded_since, link.excluded_seen_at = now - timedelta(days=days), now
    db.commit()
    use_keys("")
    assert cli.main(["hoyolab-cleanup"]) == 0
    assert json.loads(capsys.readouterr().out) == {"deleted": 1}
    assert db.scalars(select(HoyolabLink.user_id)).all() == [watched.id]


def test_deleting_the_account_deletes_the_link(db, keys):
    db.delete(add_link(db, "leaving"))
    db.commit()
    assert [count(db, model) for model in OWNED] == [0, 0, 0, 0]


def test_the_feature_is_off_until_it_is_switched_on_for_someone(monkeypatch):
    assert Settings.model_fields["hoyolab_enabled"].default is False
    settings = get_settings()
    monkeypatch.setattr(settings, "hoyolab_public_key", "key")
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", f"{ONE}, {TWO}")
    assert not hoyolab_links.available_to(ONE)
    monkeypatch.setattr(settings, "hoyolab_enabled", True)
    assert hoyolab_links.available_to(ONE) and hoyolab_links.available_to(TWO)
    assert not hoyolab_links.available_to("3" * 18) and not hoyolab_links.available_to(None)
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", "")
    assert not hoyolab_links.available_to(ONE)
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", "*")
    assert hoyolab_links.available_to("3" * 18)


@pytest.mark.parametrize(
    ("written", "enabled"),
    [
        ("true", True),
        ("True", True),
        ("TRUE", True),
        (" true ", True),
        ('"true"', True),
        ("1", True),
        ("on", True),
        ("false", False),
        ("False", False),
        ("0", False),
        ("", False),
    ],
)
def test_the_site_and_the_worker_read_the_switch_the_same_way(monkeypatch, written, enabled):
    monkeypatch.setenv("MP_HOYOLAB_ENABLED", written)
    settings = Settings()
    assert settings.hoyolab_enabled is enabled
    monkeypatch.setattr(cli, "get_settings", lambda: settings)
    assert cli.main(["hoyolab-enabled"]) == (0 if enabled else 3)


def test_a_switch_that_is_neither_on_nor_off_stops_the_start(monkeypatch):
    monkeypatch.setenv("MP_HOYOLAB_ENABLED", "maybe")
    with pytest.raises(ValueError):
        Settings()


@pytest.mark.parametrize(
    ("written", "everybody", "listed"),
    [
        ("", False, set()),
        ('""', False, set()),
        ("*", True, set()),
        ('"*"', True, set()),
        ("'*'", True, set()),
        ("all", True, set()),
        ("ALL", True, set()),
        (f"{ONE}, {TWO}", False, {ONE, TWO}),
        (f'"{ONE},{TWO},"', False, {ONE, TWO}),
        (f"{ONE},*", True, {ONE}),
    ],
)
def test_who_may_link_is_nobody_everybody_or_the_list(written, everybody, listed):
    settings = Settings(hoyolab_enabled=True, hoyolab_allowed_discord_ids=written)
    settings.check_hoyolab()
    access = settings.hoyolab_access
    assert (access.everybody, access.discord_ids) == (everybody, listed)
    assert access.includes(ONE) is (everybody or ONE in listed)
    assert access.includes("3" * 18) is everybody


@pytest.mark.parametrize("written", ["everyone", ",", "true", "1234", "@someone"])
def test_a_list_that_names_nobody_stops_both_programs(monkeypatch, written):
    settings = Settings(
        environment="development", hoyolab_enabled=True, hoyolab_allowed_discord_ids=written
    )
    with pytest.raises(RuntimeError, match="MP_HOYOLAB_ALLOWED_DISCORD_IDS"):
        settings.check_startup()
    monkeypatch.setattr(hoyolab_worker, "get_settings", lambda: settings)
    monkeypatch.setattr(hoyolab_worker, "_log_to_console", lambda: None)
    assert hoyolab_worker.serve(None) == 1
    Settings(environment="development", hoyolab_allowed_discord_ids=written).check_startup()


def test_shares_over_the_whole_stop_the_start():
    with pytest.raises(RuntimeError, match="MP_HOYOLAB_CHECKIN_SHARE"):
        Settings(
            hoyolab_enabled=True, hoyolab_checkin_share=0.9, hoyolab_verify_share=0.2
        ).check_hoyolab()


def test_the_gap_between_requests_is_a_setting(monkeypatch):
    assert Settings().hoyolab_request_gap == (4, 9)
    assert Settings().hoyolab_checkin_skip_status is False
    monkeypatch.setenv("MP_HOYOLAB_REQUEST_GAP_MIN_SECONDS", "2.5")
    monkeypatch.setenv("MP_HOYOLAB_REQUEST_GAP_MAX_SECONDS", "2.5")
    monkeypatch.setenv("MP_HOYOLAB_CHECKIN_SKIP_STATUS", "true")
    settings = Settings(hoyolab_enabled=True)
    settings.check_hoyolab()
    assert settings.hoyolab_request_gap == (2.5, 2.5)
    assert settings.hoyolab_checkin_skip_status is True


@pytest.mark.parametrize("end", ["MIN", "MAX"])
@pytest.mark.parametrize("written", ["0.9", "0", "-4", "nan", "inf", "soon", "3601", "1e20"])
def test_a_gap_that_makes_no_sense_stops_the_start(monkeypatch, end, written):
    monkeypatch.setenv(f"MP_HOYOLAB_REQUEST_GAP_{end}_SECONDS", written)
    with pytest.raises(ValueError):
        Settings()


def test_an_hour_is_the_longest_gap(monkeypatch):
    monkeypatch.setenv("MP_HOYOLAB_REQUEST_GAP_MIN_SECONDS", "3600")
    monkeypatch.setenv("MP_HOYOLAB_REQUEST_GAP_MAX_SECONDS", "3600")
    settings = Settings(hoyolab_enabled=True)
    settings.check_hoyolab()
    assert settings.hoyolab_request_gap == (3600, 3600)


def test_a_longest_gap_below_the_shortest_stops_both_programs(monkeypatch):
    settings = Settings(
        environment="development", hoyolab_enabled=True, hoyolab_request_gap_max_seconds=3
    )
    with pytest.raises(RuntimeError, match="MP_HOYOLAB_REQUEST_GAP_MAX_SECONDS"):
        settings.check_startup()
    monkeypatch.setattr(hoyolab_worker, "get_settings", lambda: settings)
    monkeypatch.setattr(hoyolab_worker, "_log_to_console", lambda: None)
    assert hoyolab_worker.serve(None) == 1


@pytest.mark.parametrize(
    ("enabled", "key", "allowed", "said"),
    [
        (False, "key", "*", "switched off"),
        (True, "", "*", "MP_HOYOLAB_PUBLIC_KEY is empty"),
        (True, "key", "", "nobody can link"),
        (True, "key", "all", "everybody can link"),
        (True, "key", f"{ONE},{TWO},oops", "can link (2) (1 unreadable entries ignored)"),
    ],
)
def test_the_start_says_who_can_link_without_the_ids(
    monkeypatch, caplog, enabled, key, allowed, said
):
    caplog.set_level(logging.INFO)
    settings = get_settings()
    monkeypatch.setattr(settings, "hoyolab_enabled", enabled)
    monkeypatch.setattr(settings, "hoyolab_public_key", key)
    monkeypatch.setattr(settings, "hoyolab_allowed_discord_ids", allowed)
    main.create_app()
    (line,) = [each.getMessage() for each in caplog.records if "HoYoLAB links" in each.getMessage()]
    assert said in line
    assert ONE not in line and "oops" not in line


@pytest.mark.parametrize("environment", ["production", "staging", "test", ""])
def test_the_site_refuses_to_start_with_the_private_key(environment):
    safe = {"environment": environment, "secret_key": "x" * 40, "cookie_secure": True}
    Settings(**safe).check_startup()
    settings = Settings(**safe, hoyolab_private_keys=SENTINEL)
    assert SENTINEL not in repr(settings)
    with pytest.raises(RuntimeError, match="MP_HOYOLAB_PRIVATE_KEYS") as caught:
        settings.check_startup()
    assert SENTINEL not in str(caught.value)


def test_a_development_site_may_hold_the_private_key():
    Settings(environment="development", hoyolab_private_keys=SENTINEL).check_startup()


def test_a_key_that_is_not_a_key_is_skipped_and_logged_without_showing_it(keys, use_keys, caplog):
    caplog.set_level(logging.DEBUG)
    use_keys(keys[0], SENTINEL, keys[1])
    user_id = uuid.uuid4()
    sealed = hoyolab_vault.seal(user_id, parse_cookies(CHECKIN))
    assert hoyolab_vault.holds_current_key()
    assert hoyolab_vault.unseal(user_id, sealed).checkin == CHECKIN
    records = [record for record in caplog.records if record.levelno == logging.ERROR]
    assert records and all("entry 1 of" in record.getMessage() for record in records)
    assert SENTINEL not in caplog.text and keys[1] not in caplog.text
    use_keys(keys[0], SENTINEL)
    assert not hoyolab_vault.holds_current_key()
    with pytest.raises(VaultError, match="unknown_key"):
        hoyolab_vault.unseal(user_id, sealed)


def test_error_reports_leave_out_variables_and_request_bodies(monkeypatch):
    options = {}
    monkeypatch.setattr(sentry_sdk, "init", lambda **kwargs: options.update(kwargs))
    main._start_error_reporting("https://key@sentry.invalid/1", "test")
    client = sentry_sdk.Client(**options, default_integrations=False, transport=lambda _event: None)

    def fail(pasted):
        raise ValueError("failed")

    with pytest.raises(ValueError) as caught:
        fail(SENTINEL)
    event, _hint = event_from_exception(caught.value, client_options=client.options)
    assert "failed" in json.dumps(event, default=repr)
    assert SENTINEL not in json.dumps(event, default=repr)
    assert not request_body_within_bounds(client, 10)
