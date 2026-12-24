import hashlib
import hmac
import io
import re
from datetime import UTC, datetime
from typing import Any

from PIL import Image, UnidentifiedImageError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import StudioCard
from app.services import uploads
from app.services.editing import Actor, Conflict, Invalid, NotFound
from app.services.stats import require_admin

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
LOOKUP = {char: value for value, char in enumerate(ALPHABET)}
LOOK_LINK_VERSION = 1
CHECK_BYTES = 2
MAX_LINK_BYTES = 8192
MAX_CODE_LENGTH = 512
MAX_VARINT_BYTES = 8
MAX_SAFE = 2**53 - 1
MAX_WORN = 32
MAX_PIECE_ID = 999_999_999_999
MAX_COLOR_LENGTH = 24
MAX_POSE_LENGTH = 24
KNOWN_FLAGS = 31
FULL_FLAG = 1
POSE_FLAG = 16
COLOR_FLAGS = (("skin", 2), ("hair_color", 4), ("eye_color", 8))
DECIMAL_TOKEN = re.compile(r"(0|[1-9][0-9]{0,14})", re.ASCII)
COLOR_ID = re.compile(r"[\w-]{1,24}", re.ASCII)
POSE_ID = re.compile(r"[a-z0-9-]{1,24}", re.ASCII)
CHARACTER_PREFIX = re.compile(r"n[0-9]{1,6}\.", re.ASCII)

CARD_WIDTH = 1200
CARD_HEIGHT = 630
ASPECT = CARD_WIDTH / CARD_HEIGHT
ASPECT_TOLERANCE = 0.02
MIN_WIDTH = 600
MAX_WIDTH = 2400
MAX_BYTES = 1_500_000
FORMATS = ("PNG", "JPEG", "WEBP")
QUALITY = 85
KEY_PREFIX = "icons/cards/studio"
UPLOADS_PER_HOUR = 10
HOUR_SECONDS = 3600


class Malformed(Exception):
    pass


def from_base64url(text: str) -> bytes | None:
    if len(text) % 4 == 1 or len(text) > -(-MAX_LINK_BYTES * 4 // 3):
        return None
    out = bytearray()
    bits = 0
    held = 0
    for char in text:
        value = LOOKUP.get(char)
        if value is None:
            return None
        held = ((held << 6) | value) & 0xFFFF
        bits += 6
        if bits >= 8:
            bits -= 8
            out.append((held >> bits) & 0xFF)
    if held & ((1 << bits) - 1):
        return None
    return bytes(out)


def crc16(data: bytes) -> int:
    crc = 0xFFFF
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return crc


class Reader:
    def __init__(self, data: bytes) -> None:
        self.data = data
        self.at = 0

    def byte(self) -> int:
        if self.at >= len(self.data):
            raise Malformed("truncated")
        value = self.data[self.at]
        self.at += 1
        return value

    def varint(self) -> int:
        value = 0
        scale = 1
        for count in range(1, MAX_VARINT_BYTES + 1):
            byte = self.byte()
            value += (byte & 127) * scale
            if byte < 128:
                if count > 1 and byte == 0:
                    raise Malformed("overlong varint")
                if value > MAX_SAFE:
                    raise Malformed("varint range")
                return value
            scale *= 128
        raise Malformed("varint length")

    def bounded(self, high: int, low: int = 0) -> int:
        value = self.varint()
        if value < low or value > high:
            raise Malformed("out of range")
        return value

    def ascii(self, length: int) -> str:
        return "".join(chr(self.byte()) for _ in range(length))

    def token(self, max_length: int, pattern: re.Pattern[str]) -> str:
        tag = self.varint()
        if tag % 2 == 0:
            text = str(tag // 2)
            if not DECIMAL_TOKEN.fullmatch(text) or not pattern.fullmatch(text):
                raise Malformed("token number")
            return text
        length = (tag + 1) // 2
        if length > max_length:
            raise Malformed("token length")
        text = self.ascii(length)
        if DECIMAL_TOKEN.fullmatch(text) or not pattern.fullmatch(text):
            raise Malformed("token text")
        return text

    def end(self) -> None:
        if self.at != len(self.data):
            raise Malformed("trailing bytes")


def read_look(reader: Reader) -> dict[str, Any]:
    flags = reader.byte()
    if flags & ~KNOWN_FLAGS:
        raise Malformed("flags")
    count = reader.bounded(MAX_WORN)
    ids: list[int] = []
    for at in range(count):
        piece = (ids[at - 1] if at else 0) + reader.varint() + 1
        if piece > MAX_PIECE_ID:
            raise Malformed("piece id")
        ids.append(piece)
    colors = {
        key: reader.token(MAX_COLOR_LENGTH, COLOR_ID) for key, flag in COLOR_FLAGS if flags & flag
    }
    pose = None
    if flags & POSE_FLAG:
        pose = reader.ascii(reader.bounded(MAX_POSE_LENGTH, 1))
        if not POSE_ID.fullmatch(pose):
            raise Malformed("pose")
    return {"ids": ids, "colors": colors, "pose": pose, "full": bool(flags & FULL_FLAG)}


def open_look(text: str | None) -> dict[str, Any] | None:
    if not text or len(text) > MAX_CODE_LENGTH:
        return None
    sealed = from_base64url(text)
    if sealed is None or len(sealed) < 1 + CHECK_BYTES:
        return None
    body = sealed[:-CHECK_BYTES]
    check = (sealed[-2] << 8) | sealed[-1]
    if crc16(body) != check or body[0] != LOOK_LINK_VERSION:
        return None
    reader = Reader(body[1:])
    try:
        look = read_look(reader)
        reader.end()
    except Malformed:
        return None
    return look


def look_part(code: str | None) -> str | None:
    if not code:
        return None
    prefix = CHARACTER_PREFIX.match(code)
    return code[prefix.end() :] if prefix else code


def open_card_code(code: str | None) -> dict[str, Any] | None:
    return open_look(look_part(code))


def require_code(code: str) -> str:
    if open_card_code(code) is None:
        raise Invalid("That is not an Outfit studio link.")
    return code


def uploader_hash(key: str) -> str:
    secret = get_settings().secret_key.encode()
    return hmac.new(secret, f"studio-card:{key}".encode(), hashlib.sha256).hexdigest()


def card_picture(raw: bytes) -> bytes:
    if len(raw) > MAX_BYTES:
        raise Invalid("The picture can be up to 1.5 MB.")
    try:
        picture = Image.open(io.BytesIO(raw))
        if picture.format not in FORMATS:
            raise Invalid("The picture has to be a PNG, JPEG or WebP.")
        width, height = picture.size
        if not MIN_WIDTH <= width <= MAX_WIDTH or height <= 0:
            raise Invalid("The picture is not a share card.")
        if abs(width / height / ASPECT - 1) > ASPECT_TOLERANCE:
            raise Invalid("The picture is not a share card.")
        picture.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as broken:
        raise Invalid("That file is not a picture.") from broken
    sized = picture.convert("RGB").resize((CARD_WIDTH, CARD_HEIGHT), Image.Resampling.LANCZOS)
    clean = Image.new("RGB", sized.size)
    clean.paste(sized)
    out = io.BytesIO()
    clean.save(out, "WEBP", quality=QUALITY, method=5)
    return out.getvalue()


def card_key(code: str) -> str:
    return f"{KEY_PREFIX}/{code}.webp"


def payload(card: StudioCard) -> dict[str, Any]:
    return {
        "code": card.code,
        "url": uploads.object_url(card.key),
        "width": CARD_WIDTH,
        "height": CARD_HEIGHT,
    }


def shown(session: Session, code: str) -> dict[str, Any]:
    card = session.get(StudioCard, code) if open_card_code(code) else None
    if card is None or card.removed:
        raise NotFound("No card for this look.")
    return payload(card)


def existing(session: Session, code: str) -> StudioCard | None:
    card = session.get(StudioCard, code)
    if card is not None and card.removed:
        raise Conflict("This look's card was taken down.")
    return card


def store(session: Session, code: str, raw: bytes, *, uploader: str) -> StudioCard:
    require_code(code)
    picture = card_picture(raw)
    card = StudioCard(
        code=code,
        key=card_key(code),
        uploader_hash=uploader_hash(uploader),
        created_at=datetime.now(UTC),
        removed=False,
    )
    session.add(card)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        found = existing(session, code)
        if found is None:
            raise
        return found
    try:
        uploads.put_object(card.key, picture)
    except Exception:
        session.delete(card)
        session.commit()
        raise
    return card


def remove(session: Session, actor: Actor, code: str) -> None:
    require_admin(actor)
    card = session.get(StudioCard, code)
    if card is None:
        raise NotFound("No card for this look.")
    if uploads.enabled():
        uploads.delete_object(card.key)
    card.removed = True
    session.commit()
