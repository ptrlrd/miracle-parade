import argparse
import json
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

import httpx

from app import db as database
from app.config import get_settings
from app.security import sign_session
from app.services import (
    anonymous_passport,
    hoyolab_cleanup,
    hoyolab_links,
    hoyolab_vault,
    indexnow,
    notify,
    planet_scan,
    push,
)
from app.services import auth as auth_service
from app.services.code_feed import CodesSyncError, sync_codes
from app.services.editing import ALL_SCOPES
from app.services.hoyolab_cookies import CookieError
from app.services.importer import ImportError_, import_data
from app.services.news import NewsSyncError, NewsTakesError, import_takes, sync_news
from app.services.pool_dates import PoolDatesError, sync_pool_dates
from app.services.social import SocialSyncError, sync_posts

SWITCHED_OFF = 3


def _run_hoyolab_worker() -> int:
    from app.services import hoyolab_worker

    return hoyolab_worker.serve(database.SessionLocal)


def _try_hoyolab(args: argparse.Namespace) -> int:
    from app.services import hoyolab_try

    refused = hoyolab_try.refusal(args.discord_id)
    if refused:
        print(refused, file=sys.stderr)
        return 1
    try:
        cookies = hoyolab_try.read_cookies(args.cookies_file, redeem=args.redeem is not None)
    except (CookieError, OSError, ValueError) as exc:
        reason = exc.reason if isinstance(exc, CookieError) else "the file could not be read"
        print(f"Nothing was sent: {reason}", file=sys.stderr)
        return 1
    return 0 if hoyolab_try.run(cookies, check_in=args.check_in, code=args.redeem) else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command", required=True)

    importing = commands.add_parser("import-data", help="import entities and updates (idempotent)")
    importing.add_argument("file", type=Path)
    importing.add_argument(
        "--refresh-names",
        action="store_true",
        help="also replace names that differ, on entries no person has edited",
    )
    importing.add_argument(
        "--create-only",
        action="store_true",
        help="add entries that do not exist yet and leave existing ones untouched",
    )

    commands.add_parser(
        "sync-news",
        help="mirror the official news, Starsea Call dates, official X posts and new redeem codes",
    )

    takes = commands.add_parser(
        "import-news-takes",
        help="load our own write-ups for news posts from a JSON file (idempotent)",
    )
    takes.add_argument("file", type=Path)

    bot = commands.add_parser("create-bot", help="create a bot account and print its API key")
    bot.add_argument("name")
    bot.add_argument("--role", default="editor")
    bot.add_argument("--scopes", default=",".join(ALL_SCOPES))

    revoke = commands.add_parser("revoke-bot-keys", help="revoke every key of a bot account")
    revoke.add_argument("name")

    commands.add_parser("vapid-keys", help="print a new key pair for web push")
    commands.add_parser("hoyolab-keys", help="print a new key pair for HoYoLAB links")
    commands.add_parser(
        "hoyolab-rewrap",
        help="seal every HoYoLAB link again with the current public key (idempotent)",
    )
    commands.add_parser(
        "hoyolab-worker", help="run the queued and scheduled HoYoLAB check-ins and codes"
    )
    commands.add_parser(
        "hoyolab-enabled",
        help=f"exit with 0 when HoYoLAB links are switched on and {SWITCHED_OFF} when they are off",
    )
    commands.add_parser(
        "hoyolab-cleanup",
        help="delete old HoYoLAB jobs and the links of people without access for 7 days; "
        "the worker does this itself, so run it every hour only while the feature is off",
    )
    trying = commands.add_parser(
        "hoyolab-try",
        help="development only: one account lookup and one status read with your own cookies",
    )
    trying.add_argument("--discord-id", required=True)
    trying.add_argument("--cookies-file", type=Path)
    trying.add_argument("--check-in", action="store_true", help="also check in for today")
    trying.add_argument("--redeem", metavar="CODE", help="also redeem this one code")
    commands.add_parser(
        "planet-scans",
        help="finish the planet scans that wait, scan the planets kept listed again after a "
        "price change, delete old scans and read the partner's market lists when they are more "
        "than five minutes old; run it every minute",
    )
    commands.add_parser(
        "clear-anonymous-photos",
        help="delete stored pictures of passports made without an account (idempotent)",
    )
    commands.add_parser("reset-push", help="wait for the daily reset, then notify subscribers")
    commands.add_parser("send-reset-push", help="notify subscribers of the daily reset now")
    refused = commands.add_parser(
        "refused-push",
        help="count the stored devices whose push address is not a browser push service; "
        "nothing is ever sent to them",
    )
    refused.add_argument("--delete", action="store_true", help="also delete them")
    dev = commands.add_parser(
        "dev-session",
        help="development only: sign a local test account in without Discord",
    )
    dev.add_argument("username")
    dev.add_argument("--role", default="editor")

    args = parser.parse_args(argv)
    if args.command == "hoyolab-worker":
        return _run_hoyolab_worker()
    if args.command == "hoyolab-enabled":
        return 0 if get_settings().hoyolab_enabled else SWITCHED_OFF
    if args.command == "hoyolab-cleanup":
        deleted = hoyolab_cleanup.run(database.SessionLocal, datetime.now(UTC))
        print(json.dumps({"deleted": deleted}))
        return 0
    if args.command == "planet-scans":
        get_settings().check_partner_address()
        try:
            planet_scan.run_pass(database.SessionLocal)
        finally:
            planet_scan.refresh_market_feed(database.SessionLocal)
        return 0
    if args.command == "hoyolab-try":
        return _try_hoyolab(args)
    with database.SessionLocal() as session:
        if args.command == "import-data":
            try:
                data = json.loads(args.file.read_text(encoding="utf-8"))
                report = import_data(
                    session,
                    data,
                    refresh_names=args.refresh_names,
                    create_only=args.create_only,
                )
            except (ImportError_, json.JSONDecodeError, OSError) as exc:
                session.rollback()
                print(f"Import failed, nothing written: {exc}", file=sys.stderr)
                return 1
            session.commit()
            print(json.dumps(report.as_dict(), indent=2))
        elif args.command == "import-news-takes":
            try:
                report = import_takes(session, json.loads(args.file.read_text(encoding="utf-8")))
            except (NewsTakesError, json.JSONDecodeError, OSError) as exc:
                session.rollback()
                print(f"Import failed, nothing written: {exc}", file=sys.stderr)
                return 1
            session.commit()
            print(json.dumps(report))
        elif args.command == "sync-news":
            sources = (
                ("news", "News", sync_news, NewsSyncError),
                ("poolDates", "Starsea Call dates", sync_pool_dates, PoolDatesError),
                ("posts", "Official posts", sync_posts, SocialSyncError),
                ("codes", "Redeem codes", sync_codes, CodesSyncError),
            )
            reports = {}
            for key, label, sync, error in sources:
                try:
                    reports[key] = sync(session)
                except error as exc:
                    session.rollback()
                    print(f"{label} sync failed, nothing written: {exc}", file=sys.stderr)
                else:
                    session.commit()
            message = notify.code_feed_message(
                reports.get("codes") or {}, get_settings().frontend_url
            )
            if message:
                notify.send(message)
            try:
                reports["search"] = indexnow.submit_changes(session)
            except httpx.HTTPError as exc:
                session.rollback()
                print(f"Search engine ping failed: {exc}", file=sys.stderr)
            else:
                session.commit()
            print(json.dumps(reports))
            if len(reports) < len(sources) + 1:
                return 1
        elif args.command == "create-bot":
            scopes = tuple(x.strip() for x in args.scopes.split(",") if x.strip())
            try:
                user, key = auth_service.create_bot(session, args.name, args.role, scopes)
            except ValueError as exc:
                print(str(exc), file=sys.stderr)
                return 1
            session.commit()
            print(f"Bot '{user.username}' ({user.role}), scopes: {', '.join(scopes)}")
            print("API key (shown once, store it now):")
            print(key)
        elif args.command == "revoke-bot-keys":
            count = auth_service.revoke_keys(session, args.name)
            session.commit()
            print(f"Revoked {count} key(s).")
        elif args.command == "clear-anonymous-photos":
            cleared = anonymous_passport.clear_stored_photos(session)
            session.commit()
            print(f"Cleared {cleared} picture(s).")
        elif args.command == "vapid-keys":
            public, private = push.new_keys()
            print(f"MP_VAPID_PUBLIC_KEY={public}")
            print(f"MP_VAPID_PRIVATE_KEY={private}")
        elif args.command == "hoyolab-keys":
            public, private = hoyolab_vault.new_keys()
            print(f"MP_HOYOLAB_PUBLIC_KEY={public}")
            print(f"MP_HOYOLAB_PRIVATE_KEYS={private}")
        elif args.command == "hoyolab-rewrap":
            try:
                report = hoyolab_links.rewrap_all(session)
            except hoyolab_vault.VaultError as exc:
                print(f"Rewrap failed, nothing written: {exc}", file=sys.stderr)
                return 1
            session.commit()
            print(json.dumps(report))
            if report["failed"]:
                return 1
        elif args.command == "refused-push":
            print(json.dumps(push.refused_report(session, args.delete), indent=2))
        elif args.command in ("reset-push", "send-reset-push"):
            hour = None
            if args.command == "reset-push":
                wait, hour = push.next_reset()
                time.sleep(wait + 5)
            print(json.dumps({"hour": hour, **push.send_reset(session, hour)}))
        elif args.command == "dev-session":
            if get_settings().environment != "development":
                print("dev-session only runs with MP_ENVIRONMENT=development.", file=sys.stderr)
                return 1
            try:
                _user, token = auth_service.create_dev_session(session, args.username, args.role)
            except ValueError as exc:
                print(str(exc), file=sys.stderr)
                return 1
            session.commit()
            print(f"Signed in '{args.username}' as {args.role}. Set this cookie on the site:")
            print(f"mp_session={sign_session(token)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
