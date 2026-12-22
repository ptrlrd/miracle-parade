import pytest

from app.services.news_html import sanitize_news_html

CDN = "https://fastcdn.hoyoverse.com/content-v2/hyg/1/a.jpg"


def test_keeps_the_allowed_markup_and_drops_styles():
    html = (
        '<p style="line-height: 2;">Hello <strong>world</strong> and <b>bold</b>, <i>it</i><br>'
        "next</p><ul><li>one</li><li>two</li></ul>"
    )
    assert sanitize_news_html(html) == (
        "<p>Hello <strong>world</strong> and <strong>bold</strong>, <em>it</em><br>next</p>"
        "<ul><li>one</li><li>two</li></ul>"
    )


def test_headings_start_below_the_page_heading():
    html = "<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4><h5>e</h5><h6>f</h6>"
    assert (
        sanitize_news_html(html) == "<h3>a</h3><h3>b</h3><h3>c</h3><h4>d</h4><h5>e</h5><h6>f</h6>"
    )


def test_links_must_be_absolute_https_and_open_safely():
    kept = sanitize_news_html('<a href="https://x.com/a?b=1&c=2" target="_self" rel="x">hi</a>')
    assert kept == (
        '<a href="https://x.com/a?b=1&amp;c=2" rel="nofollow noopener" target="_blank">hi</a>'
    )
    for href in (
        "http://example.com",
        "javascript:alert(1)",
        "JaVa\tScRiPt:alert(1)",
        "//example.com",
        "/relative",
        "data:text/html,x",
        "https://user:pw@example.com/",
        "",
    ):
        assert sanitize_news_html(f'<a href="{href}">text</a>') == "text", href


def test_images_come_only_from_the_official_cdn():
    assert sanitize_news_html(f'<img src="{CDN}" onerror="x()" style="y">') == (
        f'<img src="{CDN}" alt="" loading="lazy">'
    )
    assert sanitize_news_html(f'<img src="{CDN}" alt="Poster" width="640" height="360">') == (
        f'<img src="{CDN}" alt="Poster" width="640" height="360" loading="lazy">'
    )
    for src in (
        "https://evil.example/a.jpg",
        "http://fastcdn.hoyoverse.com/a.jpg",
        "https://fastcdn.hoyoverse.com.evil.example/a.jpg",
        "javascript:alert(1)",
        "data:image/svg+xml,<svg onload=alert(1)>",
    ):
        assert sanitize_news_html(f'<img src="{src}">') == "", src


def test_tracking_pixels_are_dropped():
    assert sanitize_news_html(f'<img src="{CDN}" width="1" height="1">') == ""
    assert sanitize_news_html(f'<img src="{CDN}" style="width:1px;height:1px">') == ""
    assert sanitize_news_html(f'<img src="{CDN}" style="display: none">') == ""


def test_tables_keep_their_shape_and_spans():
    html = (
        '<table class="x" style="a"><thead><tr><th colspan="2">H</th></tr></thead>'
        '<tbody><tr><td rowspan="x">a</td><td onclick="z()">b</td></tr></tbody></table>'
    )
    assert sanitize_news_html(html) == (
        '<div class="news-table"><table><thead><tr><th colspan="2">H</th></tr></thead>'
        "<tbody><tr><td>a</td><td>b</td></tr></tbody></table></div>"
    )


@pytest.mark.parametrize(
    "hostile",
    [
        "<script>alert(1)</script>",
        "<style>body{display:none}</style>",
        '<iframe src="https://evil.example"></iframe>',
        "<object data=x></object><embed src=x>",
        "<svg onload=alert(1)><circle/></svg>",
        "<math><mi>x</mi></math>",
        "<form action=x><input name=a><button>go</button></form>",
        "<video src=x controls></video><audio src=x></audio>",
        "<noscript><img src=x onerror=alert(1)></noscript>",
        "<template><script>alert(1)</script></template>",
        "<!-- <script>alert(1)</script> -->",
    ],
)
def test_dangerous_elements_vanish_with_their_content(hostile):
    assert sanitize_news_html(f"<p>safe</p>{hostile}") == "<p>safe</p>"


def test_output_never_carries_handlers_or_script_urls():
    nasty = (
        '<p onclick="a()" onmouseover=b() style="x:expression(1)">t</p>'
        '<a href="https://ok.example" onclick="c()" onfocus="d()">l</a>'
        '<div><span style="color:red"><u>kept text</u></span></div>'
        "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>"
        '<p title="&quot;><script>x</script>">q</p>'
    )
    out = sanitize_news_html(nasty).lower()
    for token in ("onclick", "onmouseover", "onfocus", "style=", "<script", "<div", "<span", "<u>"):
        assert token not in out, token
    assert "kept text" in out
    assert "&lt;script&gt;" in out


def test_text_is_escaped_and_broken_markup_is_closed():
    assert sanitize_news_html("<p>a < b & c</p>") == "<p>a &lt; b &amp; c</p>"
    assert sanitize_news_html("<p><strong>open") == "<p><strong>open</strong></p>"
    assert sanitize_news_html("</p></div>stray") == "stray"


def test_empty_blocks_and_bare_text_are_cleaned():
    assert sanitize_news_html('<p style="min-height:1.5em"></p><p> </p><p><br></p>') == ""
    assert sanitize_news_html("<p>&nbsp;</p><h4> </h4><ul><li></li></ul>") == ""
    assert sanitize_news_html("plain") == "plain"
    assert sanitize_news_html(None) == ""
    assert sanitize_news_html("   ") == ""


def test_deep_nesting_and_huge_input_do_not_blow_up():
    deep = "<p>" * 5000 + "x" + "</p>" * 5000
    assert "x" in sanitize_news_html(deep)
    huge = "<p>a</p>" * 200_000
    assert len(sanitize_news_html(huge)) <= 400_000 * 2
