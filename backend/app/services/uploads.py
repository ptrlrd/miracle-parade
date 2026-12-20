import hashlib
import hmac
import io
from datetime import UTC, datetime
from urllib.parse import quote

import httpx
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import Settings, get_settings
from app.services.editing import Invalid

REGION = "auto"
SERVICE = "s3"
MAX_BYTES = 8 * 1024 * 1024
MAX_SIDE = 8000
SIZES = {"": 1600, "-640": 640}
FORMATS = ("PNG", "JPEG", "WEBP")
QUALITY = 82
CACHE = "public, max-age=31536000, immutable"
REQUEST_TIMEOUT = 30


class UploadsOff(Exception):
    pass


def enabled(settings: Settings | None = None) -> bool:
    settings = settings or get_settings()
    return all(
        (
            settings.uploads_account_id,
            settings.uploads_key_id,
            settings.uploads_secret,
            settings.uploads_bucket,
            settings.uploads_public_url,
        )
    )


def public_url(key: str, size: str = "", settings: Settings | None = None) -> str:
    if not key:
        return ""
    settings = settings or get_settings()
    return f"{settings.uploads_public_url.rstrip('/')}/{key}{size}.webp"


def bare_rgb(picture: Image.Image) -> Image.Image:
    converted = picture.convert("RGB")
    bare = Image.new("RGB", converted.size)
    bare.paste(converted)
    return bare


def screenshot_variants(raw: bytes) -> dict[str, bytes]:
    if len(raw) > MAX_BYTES:
        raise Invalid("The picture can be up to 8 MB.")
    try:
        picture = Image.open(io.BytesIO(raw))
        if picture.format not in FORMATS:
            raise Invalid("The picture has to be a PNG, JPEG or WebP.")
        if max(picture.size) > MAX_SIDE:
            raise Invalid("The picture is too large.")
        picture.load()
    except (UnidentifiedImageError, OSError) as broken:
        raise Invalid("That file is not a picture.") from broken
    picture = bare_rgb(ImageOps.exif_transpose(picture))
    variants: dict[str, bytes] = {}
    for suffix, width in SIZES.items():
        copy = picture.copy()
        copy.thumbnail((width, width * 4))
        out = io.BytesIO()
        copy.save(out, "WEBP", quality=QUALITY, method=5)
        variants[suffix] = out.getvalue()
    return variants


def _sign(key: bytes, message: str) -> bytes:
    return hmac.new(key, message.encode(), hashlib.sha256).digest()


def _signed(settings: Settings, method: str, key: str, body: bytes, now: datetime) -> httpx.Request:
    host = f"{settings.uploads_account_id}.r2.cloudflarestorage.com"
    path = f"/{settings.uploads_bucket}/{quote(key)}"
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    day = stamp[:8]
    payload = hashlib.sha256(body).hexdigest()
    headers = {"host": host, "x-amz-content-sha256": payload, "x-amz-date": stamp}
    if method == "PUT":
        headers["cache-control"] = CACHE
        headers["content-type"] = "image/jpeg" if key.endswith(".jpg") else "image/webp"
    names = ";".join(sorted(headers))
    canonical = "\n".join(
        [
            method,
            path,
            "",
            "".join(f"{name}:{headers[name]}\n" for name in sorted(headers)),
            names,
            payload,
        ]
    )
    scope = f"{day}/{REGION}/{SERVICE}/aws4_request"
    to_sign = "\n".join(
        ["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(canonical.encode()).hexdigest()]
    )
    signing = _sign(
        _sign(_sign(_sign(f"AWS4{settings.uploads_secret}".encode(), day), REGION), SERVICE),
        "aws4_request",
    )
    signature = hmac.new(signing, to_sign.encode(), hashlib.sha256).hexdigest()
    headers["authorization"] = (
        f"AWS4-HMAC-SHA256 Credential={settings.uploads_key_id}/{scope}, "
        f"SignedHeaders={names}, Signature={signature}"
    )
    return httpx.Request(method, f"https://{host}{path}", headers=headers, content=body)


def _send(
    requests: list[tuple[str, str, bytes]],
    client: httpx.Client | None,
    timeout: float = REQUEST_TIMEOUT,
) -> None:
    settings = get_settings()
    if not enabled(settings):
        raise UploadsOff("Picture uploads are not switched on.")
    own = client is None
    client = client or httpx.Client(timeout=timeout)
    try:
        now = datetime.now(UTC)
        for method, key, body in requests:
            response = client.send(_signed(settings, method, key, body, now))
            gone = method == "DELETE" and response.status_code == 404
            if response.status_code >= 300 and not gone:
                raise UploadsOff(f"Storage answered {response.status_code}.")
    finally:
        if own:
            client.close()


def put_object(key: str, body: bytes, *, client: httpx.Client | None = None) -> None:
    _send([("PUT", key, body)], client)


def delete_object(
    key: str, *, client: httpx.Client | None = None, timeout: float = REQUEST_TIMEOUT
) -> None:
    _send([("DELETE", key, b"")], client, timeout)


def object_url(key: str, settings: Settings | None = None) -> str:
    settings = settings or get_settings()
    return f"{settings.uploads_public_url.rstrip('/')}/{key}"


def store_screenshot(prefix: str, raw: bytes, *, client: httpx.Client | None = None) -> str:
    if not enabled():
        raise UploadsOff("Picture uploads are not switched on.")
    variants = screenshot_variants(raw)
    key = f"{prefix}/{hashlib.sha256(variants['']).hexdigest()[:16]}"
    _send([("PUT", f"{key}{suffix}.webp", body) for suffix, body in variants.items()], client)
    return key


PHOTO_RATIO = 5 / 7
PHOTO_RATIO_SLACK = 0.03
PHOTO_MAX_BYTES = 1_500_000
PHOTO_MIN_WIDTH = 360
PHOTO_MAX_WIDTH = 1440
PHOTO_WIDTH = 720
PHOTO_QUALITY = 86


def portrait_photo(raw: bytes) -> bytes:
    if len(raw) > PHOTO_MAX_BYTES:
        raise Invalid("The photo can be up to 1.5 MB.")
    try:
        picture = Image.open(io.BytesIO(raw))
        if picture.format not in FORMATS:
            raise Invalid("The photo has to be a PNG, JPEG or WebP.")
        width, height = picture.size
        if not PHOTO_MIN_WIDTH <= width <= PHOTO_MAX_WIDTH or height > PHOTO_MAX_WIDTH * 2:
            raise Invalid("The photo is the wrong size.")
        if abs(width / height - PHOTO_RATIO) > PHOTO_RATIO_SLACK:
            raise Invalid("The photo has to be a portrait with a 5 to 7 shape.")
        picture.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as broken:
        raise Invalid("That file is not a picture.") from broken
    picture = bare_rgb(picture)
    if picture.width > PHOTO_WIDTH:
        picture = picture.resize((PHOTO_WIDTH, round(PHOTO_WIDTH / PHOTO_RATIO)), Image.LANCZOS)
    out = io.BytesIO()
    picture.save(out, "JPEG", quality=PHOTO_QUALITY, optimize=True)
    return out.getvalue()


def photo_url(key: str, settings: Settings | None = None) -> str:
    return f"{object_url(key, settings)}.jpg" if key else ""


def store_photo(prefix: str, raw: bytes, *, client: httpx.Client | None = None) -> str:
    if not enabled():
        raise UploadsOff("Picture uploads are not switched on.")
    body = portrait_photo(raw)
    key = f"{prefix}/{hashlib.sha256(body).hexdigest()[:16]}"
    _send([("PUT", f"{key}.jpg", body)], client)
    return key
