import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlsplit

MAX_SOURCE = 400_000
MAX_DEPTH = 24
IMAGE_HOSTS = frozenset({"fastcdn.hoyoverse.com"})

BLOCKS = frozenset({"p", "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "caption"})
CELLS = frozenset({"th", "td"})
HEADINGS = {"h1": "h3", "h2": "h3", "h3": "h3", "h4": "h4", "h5": "h5", "h6": "h6"}
ALIASES = {"b": "strong", "strong": "strong", "i": "em", "em": "em"}
VOID = frozenset({"br", "img", "hr", "input", "meta", "link", "source", "wbr", "area", "col"})
DROPPED_WITH_CONTENT = frozenset(
    {
        "script",
        "style",
        "iframe",
        "object",
        "embed",
        "noscript",
        "template",
        "head",
        "title",
        "svg",
        "math",
        "textarea",
        "select",
        "option",
        "button",
        "form",
        "video",
        "audio",
        "canvas",
        "frame",
        "frameset",
        "applet",
        "base",
        "xmp",
        "plaintext",
    }
)
NUMBER = re.compile(r"^\d{1,4}$")
SPAN = re.compile(r"^[1-9]\d?$")


class _Node:
    __slots__ = ("tag", "attrs", "children")

    def __init__(self, tag: str, attrs: dict[str, str]) -> None:
        self.tag = tag
        self.attrs = attrs
        self.children: list[_Node | str] = []


class _Builder(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = _Node("root", {})
        self.stack = [self.root]
        self.skipping: str | None = None
        self.skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if self.skipping:
            if tag == self.skipping:
                self.skip_depth += 1
            return
        if tag in DROPPED_WITH_CONTENT:
            if tag not in VOID:
                self.skipping = tag
                self.skip_depth = 1
            return
        node = _Node(tag, {name: value or "" for name, value in attrs})
        self.stack[-1].children.append(node)
        if tag not in VOID and len(self.stack) < MAX_DEPTH:
            self.stack.append(node)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag: str) -> None:
        if self.skipping:
            if tag == self.skipping:
                self.skip_depth -= 1
                if self.skip_depth == 0:
                    self.skipping = None
            return
        for position in range(len(self.stack) - 1, 0, -1):
            if self.stack[position].tag == tag:
                del self.stack[position:]
                return

    def handle_data(self, data: str) -> None:
        if not self.skipping:
            self.stack[-1].children.append(data)


def safe_url(value: str, hosts: frozenset[str] | None = None) -> str | None:
    value = re.sub(r"[\x00-\x20\x7f]+", "", value)
    try:
        parts = urlsplit(value)
    except ValueError:
        return None
    if parts.scheme != "https" or not parts.hostname or parts.username or parts.password:
        return None
    if hosts is not None and parts.hostname.lower() not in hosts:
        return None
    return value


def _size(value: str | None) -> str | None:
    return value if value and NUMBER.match(value) and int(value) > 0 else None


def _tracking_pixel(attrs: dict[str, str]) -> bool:
    for key in ("width", "height"):
        if attrs.get(key, "").strip() in ("0", "1"):
            return True
    style = re.sub(r"\s+", "", attrs.get("style", "").lower())
    return (
        bool(re.search(r"(?:width|height):(?:0|1)(?:px)?(?:;|$)", style)) or "display:none" in style
    )


def _has_content(rendered: str) -> bool:
    return bool(re.search(r"<(?:img|table)\b", rendered)) or bool(
        re.sub(r"<[^>]*>|&nbsp;|\s", "", rendered)
    )


def _render_children(node: _Node) -> str:
    return "".join(
        escape(child, quote=False) if isinstance(child, str) else _render(child)
        for child in node.children
    )


def _render(node: _Node) -> str:
    tag = node.tag
    if tag == "br":
        return "<br>"
    if tag == "img":
        src = safe_url(node.attrs.get("src", ""), IMAGE_HOSTS)
        if not src or _tracking_pixel(node.attrs):
            return ""
        extra = "".join(
            f' {name}="{value}"'
            for name in ("width", "height")
            if (value := _size(node.attrs.get(name)))
        )
        alt = escape(node.attrs.get("alt", "").strip(), quote=True)
        return f'<img src="{escape(src, quote=True)}" alt="{alt}"{extra} loading="lazy">'
    inner = _render_children(node)
    if tag == "a":
        href = safe_url(node.attrs.get("href", ""))
        if not href or not _has_content(inner):
            return inner
        target = escape(href, quote=True)
        return f'<a href="{target}" rel="nofollow noopener" target="_blank">{inner}</a>'
    if tag in HEADINGS:
        name = HEADINGS[tag]
        return f"<{name}>{inner.strip()}</{name}>" if _has_content(inner) else ""
    if tag in ALIASES:
        name = ALIASES[tag]
        return f"<{name}>{inner}</{name}>" if _has_content(inner) else inner
    if tag == "table":
        if not _has_content(inner):
            return ""
        return f'<div class="news-table"><table>{inner}</table></div>'
    if tag in BLOCKS:
        return f"<{tag}>{inner}</{tag}>" if _has_content(inner) else ""
    if tag in CELLS:
        extra = "".join(
            f' {name}="{value}"'
            for name in ("colspan", "rowspan")
            if (value := node.attrs.get(name)) and SPAN.match(value)
        )
        return f"<{tag}{extra}>{inner}</{tag}>"
    return inner


def sanitize_news_html(source: str | None) -> str:
    if not isinstance(source, str) or not source.strip():
        return ""
    builder = _Builder()
    builder.feed(source[:MAX_SOURCE])
    builder.close()
    return _render_children(builder.root).strip()


def plain_text(html: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", html)).strip()
