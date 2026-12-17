import io
import logging
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any

import httpx
from PIL import Image, ImageChops, ImageDraw, ImageStat

logger = logging.getLogger("miracleparade.studio")

ICON_PREFIX = "https://cdn.miracleparade.com/icons/"
ICON_TIMEOUT = 10.0
ICON_BYTES_MAX = 400_000
ICON_WORKERS = 8
WORK = 40
CROP_SIDE = 0.17
CROP_LEFT = -0.135
CROP_TOP = -0.04
GRID_WIDTH = 0.30
GRID_TOP = 0.12
GRID_BOTTOM = 0.95
BADGE_MIN = 0.02
BADGE_MAX = 0.07
BADGE_DARK = 0.30
BADGE_RADIUS = 0.033
SIZES = (31, 34, 37)
COARSE = range(-6, 7, 2)
ACCEPT_MAX = 14.0
ACCEPT_RATIO = 1.35
RETRY_SECONDS = 60.0
BADGE_PIXELS_MAX = 4000
REFINE_TOP = 8
COARSE_SIZE = SIZES[1]


@dataclass
class Signature:
    key: str
    sizes: dict[int, tuple[Image.Image, Image.Image]]


@dataclass
class Badge:
    x: float
    y: float


def fetch_icon(url: str) -> bytes | None:
    if not url.startswith(ICON_PREFIX):
        return None
    try:
        response = httpx.get(url, timeout=ICON_TIMEOUT)
        response.raise_for_status()
    except httpx.HTTPError as wrong:
        logger.warning("icon fetch failed: %s", wrong.__class__.__name__)
        return None
    return response.content if len(response.content) <= ICON_BYTES_MAX else None


def signature(key: str, raw: bytes) -> Signature | None:
    try:
        icon = Image.open(io.BytesIO(raw)).convert("RGBA")
    except (OSError, ValueError):
        return None
    flat = Image.new("RGB", icon.size, (128, 128, 128))
    flat.paste(icon, (0, 0), icon)
    alpha = icon.getchannel("A").point(lambda value: 255 if value > 128 else 0)
    sizes = {
        size: (
            flat.resize((size, size), Image.BILINEAR),
            alpha.resize((size, size)).point(lambda value: 255 if value > 128 else 0),
        )
        for size in SIZES
    }
    return Signature(key, sizes)


_signatures: dict[tuple[str, str], Signature] = {}
_failed: dict[tuple[str, str], float] = {}
_loading: set[tuple[str, str]] = set()
_lock = threading.Lock()


def signatures_for(
    entries: list[tuple[str, str]], fetch: Callable[[str], bytes | None]
) -> list[Signature]:
    now = time.monotonic()
    with _lock:
        missing = [
            entry
            for entry in entries
            if entry not in _signatures
            and entry not in _loading
            and now - _failed.get(entry, -RETRY_SECONDS) >= RETRY_SECONDS
        ]
        _loading.update(missing)

    def load(entry: tuple[str, str]) -> tuple[tuple[str, str], Signature | None]:
        raw = fetch(entry[1])
        return entry, signature(entry[0], raw) if raw else None

    if missing:
        try:
            with ThreadPoolExecutor(max_workers=ICON_WORKERS) as pool:
                loaded = list(pool.map(load, missing))
        finally:
            with _lock:
                _loading.difference_update(missing)
        with _lock:
            for entry, found in loaded:
                if found:
                    _signatures[entry] = found
                else:
                    _failed[entry] = time.monotonic()
    with _lock:
        return [_signatures[entry] for entry in entries if entry in _signatures]


def forget_signatures() -> None:
    with _lock:
        _signatures.clear()
        _failed.clear()
        _loading.clear()


def find_badge(picture: Image.Image) -> Badge | None:
    width, height = picture.size
    scale = 2
    top = round(GRID_TOP * height)
    region = picture.crop((0, top, round(GRID_WIDTH * width), round(GRID_BOTTOM * height)))
    region = region.resize((max(1, region.width // scale), max(1, region.height // scale)))
    red, green, blue = region.split()
    yellow = ImageChops.multiply(
        ImageChops.multiply(
            red.point(lambda v: 255 if v > 225 else 0), green.point(lambda v: 255 if v > 210 else 0)
        ),
        blue.point(lambda v: 255 if v < 150 else 0),
    )
    columns = region.width
    lit = {index for index, value in enumerate(yellow.getdata()) if value}
    if len(lit) > BADGE_PIXELS_MAX:
        return None
    pixels = region.load()
    seen: set[int] = set()
    best: tuple[float, Badge] | None = None
    for start in lit:
        if start in seen:
            continue
        stack, cells = [start], []
        seen.add(start)
        while stack:
            cell = stack.pop()
            cells.append(cell)
            x, y = cell % columns, cell // columns
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    nx, ny = x + dx, y + dy
                    near = ny * columns + nx
                    if (
                        0 <= nx < columns
                        and 0 <= ny < region.height
                        and near in lit
                        and near not in seen
                    ):
                        seen.add(near)
                        stack.append(near)
        xs = [cell % columns for cell in cells]
        ys = [cell // columns for cell in cells]
        box_width = (max(xs) - min(xs) + 1) * scale
        if not BADGE_MIN * height <= box_width <= BADGE_MAX * height:
            continue
        dark = _dark_share(pixels, region.size, lit, columns, (min(xs), min(ys), max(xs), max(ys)))
        if dark >= BADGE_DARK and (best is None or dark > best[0]):
            best = (
                dark,
                Badge((min(xs) + max(xs)) / 2 * scale, (min(ys) + max(ys)) / 2 * scale + top),
            )
    return best[1] if best else None


def _dark_share(
    pixels: Any, size: tuple[int, int], lit: set[int], columns: int, box: tuple[int, int, int, int]
) -> float:
    width, height = size
    left, top, right, bottom = box
    total = dark = 0
    for y in range(max(0, top - 4), min(height, bottom + 5)):
        for x in range(max(0, left - 4), min(width, right + 5)):
            if y * columns + x in lit:
                continue
            red, green, blue = pixels[x, y]
            total += 1
            dark += red + green + blue < 270
    return dark / total if total else 0.0


def thumbnail(picture: Image.Image, badge: Badge) -> tuple[Image.Image, Image.Image]:
    height = picture.height
    left = round(badge.x + CROP_LEFT * height)
    top = round(badge.y + CROP_TOP * height)
    side = round(CROP_SIDE * height)
    crop = picture.crop((left, top, left + side, top + side)).resize((WORK, WORK), Image.BILINEAR)
    allowed = Image.new("L", (WORK, WORK), 255)
    radius = BADGE_RADIUS * height / side * WORK
    cx = (badge.x - left) / side * WORK
    cy = (badge.y - top) / side * WORK
    ImageDraw.Draw(allowed).ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=0)
    return crop, allowed


def _distance(
    crop: Image.Image,
    allowed: Image.Image,
    template: tuple[Image.Image, Image.Image],
    size: int,
    dx: int,
    dy: int,
) -> float:
    x0 = (WORK - size) // 2 + dx
    y0 = (WORK - size) // 2 + dy
    if x0 < 0 or y0 < 0 or x0 + size > WORK or y0 + size > WORK:
        return 1e9
    rgb, mask = template
    window = ImageChops.multiply(mask, allowed.crop((x0, y0, x0 + size, y0 + size)))
    if window.getbbox() is None:
        return 1e9
    difference = ImageChops.difference(crop.crop((x0, y0, x0 + size, y0 + size)), rgb)
    return sum(ImageStat.Stat(difference, window).mean) / 3


def score(
    crop: Image.Image, allowed: Image.Image, found: Signature, sizes: tuple[int, ...] | None = None
) -> float:
    best = 1e9
    for size in sizes or tuple(found.sizes):
        template = found.sizes[size]
        tried: dict[tuple[int, int], float] = {}
        for dx in COARSE:
            for dy in COARSE:
                tried[(dx, dy)] = _distance(crop, allowed, template, size, dx, dy)
        (cx, cy), value = min(tried.items(), key=lambda pair: pair[1])
        best = min(best, value)
        for dx in range(cx - 1, cx + 2):
            for dy in range(cy - 1, cy + 2):
                if (dx, dy) not in tried:
                    best = min(best, _distance(crop, allowed, template, size, dx, dy))
    return best


def best_match(
    crop: Image.Image, allowed: Image.Image, candidates: list[Signature]
) -> tuple[str, float, float] | None:
    if len(candidates) < 2:
        return None
    coarse = sorted(
        (score(crop, allowed, found, (COARSE_SIZE,)), found.key, found) for found in candidates
    )
    ranked = sorted(
        (score(crop, allowed, found), key) for _first, key, found in coarse[:REFINE_TOP]
    )
    if len(ranked) < 2:
        return None
    (first, key), (second, _other) = ranked[0], ranked[1]
    if first > ACCEPT_MAX or second < first * ACCEPT_RATIO:
        return None
    return key, first, second / max(first, 0.01)
