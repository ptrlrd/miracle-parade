import logging
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger("miracleparade.notify")

FIELD_WORDS = {"name": "name", "description": "description", "notes": "notes", "override": "facts"}
LIMIT = 300


def _clip(text: str, limit: int = LIMIT) -> str:
    text = " ".join(str(text).split())
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _title(revision: dict[str, Any]) -> str:
    entity = revision["entity"]
    name = (entity.get("name") or {}).get("eng")
    if not name:
        proposed = next(
            (c["after"] for c in revision.get("diff") or [] if c["path"] == "name.eng"), None
        )
        name = proposed if isinstance(proposed, str) else "an unnamed entry"
    return _clip(name, 120)


def _changed(revision: dict[str, Any]) -> str:
    fields = []
    for change in revision.get("diff") or []:
        word = FIELD_WORDS.get(change["path"].split(".")[0])
        if word and word not in fields:
            fields.append(word)
    return ", ".join(fields) or "details"


def review_message(revision: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    author = (revision.get("author") or {}).get("username") or "someone"
    entity = revision["entity"]
    new_page = not (entity.get("name") or {}).get("eng")
    kind = entity["kind"]
    title = _title(revision)
    what = f"a new {kind}" if new_page else f"an edit to the {kind}"
    where = f" in the section **{_clip(entity['section'], 60)}**" if entity.get("section") else ""
    lines = [f"**{_clip(author, 80)}** suggested {what} **{title}**{where} ({_changed(revision)})."]
    if revision.get("comment"):
        lines.append(f"> {_clip(revision['comment'])}")
    lines.append(f"Review it: {frontend_url.rstrip('/')}/contribute/review")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def decision_message(revision: dict[str, Any]) -> dict[str, Any]:
    reviewer = (revision.get("reviewer") or {}).get("username") or "an editor"
    author = (revision.get("author") or {}).get("username") or "someone"
    verdict = "approved" if revision["status"] == "approved" else "declined"
    line = f"**{_clip(reviewer, 80)}** {verdict} the suggestion by **{_clip(author, 80)}** "
    line += f"for **{_title(revision)}**."
    if revision["status"] == "rejected" and revision.get("reviewNote"):
        line += f"\n> {_clip(revision['reviewNote'])}"
    return {"content": line, "allowed_mentions": {"parse": []}}


def friend_card_message(card: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    name = _clip(card["name"], 40) or "no name"
    lines = [
        f"Friend card saved: **{name}** ({card['server']}, {card['galaxy']}), "
        f"Star Code `{_clip(card['starCode'], 30)}`."
    ]
    if card["note"]:
        lines.append(f"> {_clip(card['note'])}")
    lines.append(f"See the board: {frontend_url.rstrip('/')}/tools/friend-board")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


POST_KINDS = {"event": "Event invite", "team": "Team-up post"}


def community_post_message(post: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    lines = [f"{POST_KINDS.get(post['kind'], 'Post')} saved: **{_plain(post['title'], 60)}**."]
    if post["code"]:
        lines.append(f"Code `{_plain(post['code'], 40)}`.")
    if post["link"]:
        lines.append(f"Link: <{_plain(post['link'], 200)}>")
    if post["starCode"]:
        lines.append(f"{post['server']}, Star Code `{_plain(post['starCode'], 30)}`.")
    if post["note"]:
        lines.append(f"> {_plain(post['note'])}")
    lines.append(f"See the board: {frontend_url.rstrip('/')}/tools/code-board")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def trade_listing_message(listing: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    label = "Selling" if listing["kind"] == "sell" else "Wanted"
    name = _plain((listing["item"]["name"] or {}).get("eng") or listing["item"]["id"], 60)
    price = f", {listing['price']} each" if listing["price"] else ""
    lines = [
        f"Trade listing saved ({label}): **{name}** x{listing['quantity']}{price} "
        f"({listing['server']}), Star Code `{_plain(listing['starCode'], 30)}`."
    ]
    if listing["note"]:
        lines.append(f"> {_plain(listing['note'])}")
    lines.append(f"See the board: {frontend_url.rstrip('/')}/market?view=trading")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


TRADE_REPORT_REASONS = {
    "not_in_game": "not an in-game item",
    "rude_note": "rude note",
    "wrong_code": "wrong Star Code",
    "other": "other",
}


def trade_report_message(report: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    label = "Selling" if report["kind"] == "sell" else "Wanted"
    name = _plain((report["item"]["name"] or {}).get("eng") or report["item"]["id"], 60)
    reason = TRADE_REPORT_REASONS.get(report["reason"], "other")
    lines = [
        f"Trade listing reported ({reason}): {label} **{name}** x{report['quantity']} "
        f"({report['server']}), Star Code `{_plain(report['starCode'], 30)}`."
    ]
    if report["note"]:
        lines.append(f"> {_plain(report['note'])}")
    state = "hidden until an admin reviews it" if report["hidden"] else "still visible"
    lines.append(f"Reports: {report['reports']} ({state}).")
    lines.append(f"Review: {frontend_url.rstrip('/')}/account#market")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def question_message(question: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    lines = [
        f"Question asked by {_plain(question['author'], 40)}: **{_plain(question['title'], 100)}**",
        f"> {_plain(question['body'], 300)}",
        f"Read it: {frontend_url.rstrip('/')}/minicorner/questions/{question['id']}",
    ]
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def question_reply_message(reply: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    lines = [
        f"Reply by {_plain(reply['author'], 40)} on **{_plain(reply['questionTitle'], 100)}**",
        f"> {_plain(reply['body'], 300)}",
        f"Read it: {frontend_url.rstrip('/')}/minicorner/questions/{reply['questionId']}",
    ]
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


REPORT_REASONS = {
    "wrong_price": "wrong price",
    "wrong_items": "wrong items",
    "bad_code": "Star Code does not work",
    "offensive_name": "offensive name",
    "bad_photo": "offensive photo",
    "other": "other",
}


def _plain(text: str, limit: int = LIMIT) -> str:
    return _clip(text, limit).replace("`", "'").replace("@", "@\u200b")


def market_report_message(report: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    name = _plain(report["name"], 40) or "no name"
    reason = REPORT_REASONS.get(report["reason"], "other")
    lines = [
        f"Market listing reported ({reason}): **{name}** ({report['server']}), "
        f"Star Code `{_plain(report['starCode'], 30)}`."
    ]
    if report["note"]:
        lines.append(f"> {_plain(report['note'])}")
    if report["crops"]:
        lines.append(f"Crops: {_plain(', '.join(report['crops']), 400)}")
    if report["shop"]:
        lines.append(f"Shop: {_plain(', '.join(report['shop']), 600)}")
    state = "hidden until an admin reviews it" if report["hidden"] else "still visible"
    lines.append(f"Reports: {report['reports']} ({state}).")
    lines.append(f"Review: {frontend_url.rstrip('/')}/account#market")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def passport_report_message(report: dict[str, Any], frontend_url: str) -> dict[str, Any]:
    name = _plain(report["name"], 40) or "no name"
    reason = REPORT_REASONS.get(report["reason"], "other")
    lines = [f"Passport picture reported ({reason}): **{name}**."]
    if report["note"]:
        lines.append(f"> {_plain(report['note'])}")
    state = "hidden until an admin reviews it" if report["hidden"] else "still visible"
    lines.append(f"Reports: {report['reports']} ({state}).")
    lines.append(f"Review: {frontend_url.rstrip('/')}/account#market")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def code_report_message(code: str, frontend_url: str) -> dict[str, Any]:
    lines = [
        f"Redeem code reported as not working: `{_plain(code, 40)}`.",
        f"Review: {frontend_url.rstrip('/')}/account#code-reports",
    ]
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def code_feed_message(report: dict[str, Any], frontend_url: str) -> dict[str, Any] | None:
    lines = []
    for item in report.get("added", []):
        reward = _plain(item["reward"], 120) or "reward not listed"
        flag = "" if item["matched"] else " (reward kept in English, check the item names)"
        lines.append(f"New redeem code found: `{_plain(item['code'], 40)}`, {reward}{flag}.")
    for code in report.get("expired", []):
        lines.append(f"Redeem code no longer works: `{_plain(code, 40)}`, marked expired.")
    if not lines:
        return None
    lines.append(f"Codes page: {frontend_url.rstrip('/')}/redeemable-codes")
    return {"content": "\n".join(lines), "allowed_mentions": {"parse": []}}


def _post(url: str, payload: dict[str, Any], channel: str) -> None:
    if not url:
        return
    try:
        httpx.post(url, json=payload, timeout=10).raise_for_status()
    except httpx.HTTPError as exc:
        logger.warning("%s channel message failed: %s", channel, exc.__class__.__name__)


def send(payload: dict[str, Any]) -> None:
    _post(get_settings().discord_review_webhook_url, payload, "review")


def send_market(payload: dict[str, Any]) -> None:
    _post(get_settings().discord_market_webhook_url, payload, "market")
