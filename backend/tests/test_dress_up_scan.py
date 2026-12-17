import base64
import io
import json
import uuid

import httpx
import pytest
from PIL import Image, ImageDraw

from app.config import get_settings
from app.models import Entity
from app.services import dress_up_scan as scan
from app.services.editing import Actor
from tests.test_blueprint_scan import STUDIO_SCAN, png

PEOPLE = Actor(uuid.uuid4(), "visitor")


def clothing(number, category, **names):
    return Entity(
        key=f"clothing.{number}",
        kind="clothing",
        section="clothing",
        slug=f"c{number}",
        catalog_no=number,
        visibility="public",
        name=names,
        description={"eng": names.get("desc", "")},
        game={"category": category},
    )


def outfit_set(number, pieces, **names):
    return Entity(
        key=f"outfit-set.{number}",
        kind="outfit-set",
        section="outfit-sets",
        slug=f"s{number}",
        catalog_no=number,
        visibility="public",
        name=names,
        game={"pieces": pieces},
    )


@pytest.fixture()
def wardrobe(db):
    db.add_all(
        [
            clothing(1, "hair", eng="Starry Curls", jpn="スターカール", fra="Boucles étoilées"),
            clothing(2, "face", eng="Unfallen Rain Eyes", kor="내리지 않는 비 눈"),
            clothing(3, "face", eng="Soft Brows"),
            clothing(4, "hat", eng="Navy Beret", desc="A navy beret with a star"),
            clothing(5, "top", eng="Sailor Shirt", desc="White shirt with a blue neckerchief"),
            clothing(6, "bottom", eng="Zigzag Shorts", desc="Cream shorts"),
            clothing(7, "shoes", eng="Sunflower Shoes"),
            clothing(8, "hat", eng="Red Jester Hat"),
            clothing(9, "top", eng="Starry Curls"),
            clothing(20, "top", eng="Sheep Puffer Jacket", desc="A puffy jacket with sheep"),
            clothing(21, "top", eng="Simple Denim Jacket", desc="A blue jacket"),
            clothing(22, "top", eng="Fluffy Sheep Coat", desc="A dark coat"),
            clothing(24, "hat", eng="Navy Cap", desc="A navy cap"),
            clothing(25, "hair", eng="Messy Short Hair"),
            outfit_set(1, ["clothing.4", "clothing.5"], eng="Sproutling", jpn="スプラウトリング"),
        ]
    )
    db.commit()
    return scan.load_catalog(db)


def test_names_normalize_across_case_punctuation_and_width():
    assert scan.plain("Ｓｔａｒｒｙ　Ｃｕｒｌｓ") == scan.plain("starry curls")
    assert scan.plain("Starry-Curls!") == scan.plain("STARRY  curls")
    assert scan.plain("スターカール") == scan.plain("ｽﾀｰｶｰﾙ")


def test_an_exact_name_matches_in_any_locale_and_is_sure(wardrobe):
    for name in ("Starry Curls", "スターカール", "ｽﾀｰｶｰﾙ", "boucles étoilées", "STARRY CURLS."):
        item = scan.named_item(wardrobe, "hair", name, "eng")
        assert item["refs"] == ["clothing.1"], name
        assert item["sure"] is True
        assert item["how"] == "name"
    korean = scan.named_item(wardrobe, "eyes", "내리지 않는 비 눈", "kor")
    assert korean["refs"] == ["clothing.2"]
    assert korean["label"] == "내리지 않는 비 눈"


def test_a_close_name_matches_only_above_a_strict_threshold(wardrobe):
    near = scan.named_item(wardrobe, "eyes", "Unfallen Rain Eyez", "eng")
    assert near["refs"] == ["clothing.2"]
    assert near["sure"] is False
    assert scan.named_item(wardrobe, "eyes", "Rainy Eyes", "eng") is None
    assert scan.named_item(wardrobe, "hair", "Sta", "eng") is None


def test_the_tab_restricts_what_a_name_can_match(wardrobe):
    assert scan.named_item(wardrobe, "hair", "Starry Curls", "eng")["refs"] == ["clothing.1"]
    assert scan.named_item(wardrobe, "top", "Starry Curls", "eng")["refs"] == ["clothing.9"]
    assert scan.named_item(wardrobe, "eyes", "Starry Curls", "eng") is None
    assert scan.named_item(wardrobe, "eyebrows", "Unfallen Rain Eyes", "eng")["refs"] == [
        "clothing.2"
    ]


def test_an_outfit_set_name_brings_the_whole_set(wardrobe):
    item = scan.named_item(wardrobe, "sets", "スプラウトリング", "eng")
    assert item["setPieces"] == ["clothing.4", "clothing.5"]
    assert item["label"] == "Sproutling"


def test_skin_tones_read_the_number_in_every_form():
    assert scan.skin_number("#7") == 7
    assert scan.skin_number("＃７") == 7
    assert scan.skin_number("# 12") == 12
    assert scan.skin_number("Starry Curls") is None
    assert scan.skin_number(None) is None


def header(**fields):
    return scan.read_header(
        json.dumps({"dressUp": True, "icon": 0, "tab": "", "name": "", **fields})
    )


def test_the_tab_comes_from_the_highlighted_icon_and_the_title():
    assert header(icon=1, name="Sproutling").tab == "sets"
    assert header(icon=3).tab == "top"
    assert header(icon=7).tab == "accessories"
    assert header(icon=8, tab="Hairstyle", name="Starry Curls").tab == "hair"
    assert header(icon=8, tab="eyes").tab == "eyes"
    assert header(icon=8, tab="brows").tab == "eyebrows"
    assert header(icon=8, tab="skin", name="#7").tab == "skin"
    assert header(icon=8, name="#7").tab == "skin"
    assert header(icon=0, tab="outfits").tab == "sets"
    assert header(icon=9).tab is None


def test_a_reply_that_is_not_the_dress_up_screen_is_other():
    assert scan.read_header('{"dressUp": false, "icon": 1}').dress_up is False
    assert scan.read_header("no json").dress_up is False
    assert scan.read_header('Sure:\n```json\n{"dressUp": true, "icon": 2}\n```').tab == "dress"


def test_a_user_id_is_never_kept_as_a_name():
    assert header(icon=1, name="UID: 600307253").name is None
    assert header(icon=1, name="600307253").name is None
    assert header(icon=1, name="Sproutling").name == "Sproutling"


def test_the_character_box_matches_the_reference_layout_and_scales_with_height():
    assert scan.character_box(2000, 837) == (701, 117, 1381, 762)
    left, top, right, bottom = scan.character_box(1920, 1080)
    assert (bottom - top) / 1080 == pytest.approx(0.77, abs=0.01)
    assert right - left == pytest.approx(0.8124 * 1080, abs=2)
    assert abs((left + right) / 2 - 1013) <= 2
    assert 0 <= left < right <= 1920
    left, _top, right, _bottom = scan.character_box(390, 844)
    assert (left, right) == (0, 390)


def test_the_character_box_leaves_out_the_option_grid_the_buttons_and_the_user_id():
    picture = Image.new("RGB", (2000, 837), (0, 0, 0))
    left, top, right, bottom = scan.character_box(*picture.size)
    assert left > 0.34 * 2000 and right < 0.70 * 2000
    assert top > 0.12 * 837 and bottom < 0.92 * 837
    assert bottom < 0.975 * 837
    header_left, header_top, header_right, header_bottom = scan.header_box(*picture.size)
    assert header_bottom < top + 0.07 * 837
    assert (header_left, header_top, header_right) == (0, 0, 2000)


SIZES = [
    (2000, 837),
    (1920, 1080),
    (1280, 720),
    (390, 844),
    (2532, 1170),
    (4000, 1000),
    (3000, 64),
    (64, 64),
    (16, 16),
]


@pytest.mark.parametrize("size", SIZES)
def test_every_crop_stays_above_the_blanked_bottom_for_any_picture_shape(size):
    width, height = size
    start = round(scan.BOTTOM_MASK * height)
    for box in (
        scan.character_box(width, height),
        scan.panel_box(width, height),
        scan.header_box(width, height),
    ):
        left, top, right, bottom = box
        assert 0 <= left < right <= width and 0 <= top < bottom <= height, box
    for box in (scan.character_box(width, height), scan.panel_box(width, height)):
        assert box[3] <= start or height < 32
    picture = Image.new("RGB", size, (255, 255, 255))
    masked = scan.mask_bottom(picture)
    assert masked.getpixel((width - 1, height - 1)) == (128, 128, 128)
    assert masked.getpixel((0, height - 1)) == (128, 128, 128)
    assert masked.getpixel((width // 2, 0)) == (255, 255, 255)
    assert picture.getpixel((width - 1, height - 1)) == (255, 255, 255)


@pytest.mark.parametrize("size", SIZES)
def test_ordinary_pictures_lose_the_whole_bottom_strip(size):
    width, height = size
    masked = scan.mask_bottom(Image.new("RGB", size, (255, 255, 255)), scan.ORDINARY_BOTTOM_MASK)
    assert masked.getpixel((width // 2, height - 1)) == (128, 128, 128)
    assert masked.getpixel((width // 2, 0)) == (255, 255, 255)


def test_the_model_never_sees_the_bottom_of_a_screenshot(db, wardrobe, monkeypatch):
    sent = []
    answers(
        monkeypatch,
        [
            json.dumps({"dressUp": True, "icon": 8, "tab": "hairstyle", "name": "Starry Curls"}),
            '{"hex": ""}',
        ],
        sent,
    )
    marked = Image.new("RGB", (2000, 837), (255, 255, 255))
    ImageDraw.Draw(marked).rectangle((0, 780, 2000, 837), fill=(255, 0, 0))
    out = io.BytesIO()
    marked.save(out, "PNG")
    scan.scan(db, PEOPLE, [out.getvalue()], "eng")
    for call in sent:
        url = call["messages"][1]["content"][1]["image_url"]["url"]
        shown = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGB")
        reds = [
            shown.getpixel((x, y)) for x in range(0, shown.width, 8) for y in range(shown.height)
        ]
        assert not any(r > 200 and g < 60 and b < 60 for r, g, b in reds)


def test_item_names_with_uid_inside_are_kept_but_ids_are_not():
    for name in ("Liquid Shirt", "Guide Cap", "Druid Robe"):
        assert scan.clean_name(name) == name
    for name in ("UID: 5", "uid", "600307253", "X 1234567"):
        assert scan.clean_name(name) is None


def test_tiny_and_broken_pictures_are_refused_not_crashed():
    with pytest.raises(scan.Invalid):
        scan.open_picture(picture(10, 10))
    good = picture(100, 100)
    with pytest.raises(scan.Invalid):
        scan.open_picture(good[: len(good) // 2])
    with pytest.raises(scan.Invalid):
        scan.open_picture(b"not a picture at all")
    assert scan.describe_slot("top", {"type": "shirt", "colors": 5}) == "shirt"


def test_visual_candidates_are_shortlisted_by_slot_and_description(wardrobe):
    hats = scan.shortlist(
        wardrobe, "hat", {"type": "beret", "colors": ["navy"], "features": ["star"]}
    )
    assert [piece.key for piece in hats] == ["clothing.4", "clothing.24"]
    assert scan.shortlist(wardrobe, "hat", {"type": "boots"}) == []
    assert (
        scan.shortlist(wardrobe, "top", {"type": "shirt", "colors": ["white"]})[0].key
        == "clothing.5"
    )
    assert scan.shortlist(wardrobe, "hat", None) == []


def test_a_choice_must_come_from_the_offered_list(wardrobe):
    lists = {"hat": [wardrobe.clothing[3]], "top": [wardrobe.clothing[4]]}
    chosen = scan.read_choices(json.dumps({"hat": "navy beret", "top": "Starry Curls"}), lists)
    assert list(chosen) == ["hat"]


def result(kind="dressUp", tab=None, items=None, **rest):
    return scan.PictureResult(kind, tab, None, items or [], **rest)


def item(how, tab, ref, sure=False):
    return {
        "how": how,
        "tab": tab,
        "slot": tab,
        "layer": "base",
        "alternatives": [],
        "name": ref,
        "label": ref,
        "sure": sure,
        "refs": [ref],
        "setPieces": None,
    }


def test_several_pictures_merge_and_names_beat_visual_guesses():
    merged = scan.merge(
        [
            result(
                tab="sets",
                items=[item("visual", "hat", "clothing.8"), item("visual", "top", "clothing.5")],
            ),
            result(tab="accessories", items=[item("name", "hat", "clothing.4", True)]),
            result(
                tab="hair",
                items=[item("name", "hair", "clothing.1", True)],
                colors=[{"target": "hair", "hex": "#aa2200"}],
            ),
            result(tab="skin", skin=7),
            result(kind="other"),
        ]
    )
    by_tab = {entry["tab"]: entry for entry in merged["items"]}
    assert by_tab["hat"]["refs"] == ["clothing.4"] and by_tab["hat"]["how"] == "name"
    assert by_tab["top"]["how"] == "visual"
    assert by_tab["hair"]["sure"] is True
    assert merged["skin"] == 7
    assert merged["colors"] == [{"target": "hair", "hex": "#aa2200"}]
    assert len(merged["pictures"]) == 5


def test_a_set_comes_first_so_single_pieces_can_replace_its_parts():
    set_item = {**item("name", "sets", "clothing.1", True), "setPieces": ["clothing.4"]}
    merged = scan.merge(
        [result(items=[item("name", "top", "clothing.5", True)]), result(items=[set_item])]
    )
    assert [entry["tab"] for entry in merged["items"]] == ["sets", "top"]


def answers(monkeypatch, replies, sent=None):
    queue = list(replies)

    def post(url, json=None, headers=None, timeout=None):
        if sent is not None:
            sent.append(json)
        reply = queue.pop(0) if len(queue) > 1 else queue[0]
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": reply}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/v1/chat/completions")
    monkeypatch.setattr(httpx, "post", post)


def picture(width=2000, height=837, color=(240, 220, 160)):
    out = io.BytesIO()
    Image.new("RGB", (width, height), color).save(out, "PNG")
    return out.getvalue()


def test_a_named_set_needs_one_model_call_and_sends_only_the_header_strip(
    db, wardrobe, monkeypatch
):
    sent = []
    answers(monkeypatch, [json.dumps({"dressUp": True, "icon": 1, "name": "Sproutling"})], sent)
    found = scan.scan(db, PEOPLE, [picture()], "eng")
    assert len(sent) == 1
    url = sent[0]["messages"][1]["content"][1]["image_url"]["url"]
    shown = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1])))
    assert shown.size[0] == 1400 and shown.size[1] == pytest.approx(1400 * 0.2 * 837 / 2000, abs=2)
    assert sent[0]["temperature"] == 0
    assert found["items"][0]["setPieces"] == ["clothing.4", "clothing.5"]
    assert found["items"][0]["how"] == "name"


def test_a_custom_mix_is_read_visually_in_three_calls_from_the_character_column(
    db, wardrobe, monkeypatch
):
    sent = []
    replies = [
        json.dumps({"dressUp": True, "icon": 1, "name": ""}),
        json.dumps(
            {"hat": {"type": "beret", "colors": ["navy"], "features": ["star"]}, "top": None}
        ),
        json.dumps({"hat": "Navy Beret"}),
    ]
    answers(monkeypatch, replies, sent)
    found = scan.scan(db, PEOPLE, [picture()], "eng")
    assert len(sent) == 3
    crop = sent[1]["messages"][1]["content"][1]["image_url"]["url"]
    shown = Image.open(io.BytesIO(base64.b64decode(crop.split(",", 1)[1])))
    assert shown.size[0] / shown.size[1] == pytest.approx(680 / 645, abs=0.02)
    assert "Navy Beret" in sent[2]["messages"][1]["content"][0]["text"]
    assert found["items"] == [
        {
            "how": "visual",
            "tab": "hat",
            "name": "navy beret",
            "label": "Navy Beret",
            "slot": "hat",
            "layer": "base",
            "alternatives": [],
            "confidence": 0.35,
            "sure": False,
            "refs": ["clothing.4"],
            "setPieces": None,
        }
    ]


def test_model_calls_and_pictures_are_bounded(db, wardrobe, monkeypatch):
    sent = []
    answers(monkeypatch, [json.dumps({"dressUp": False})], sent)
    pictures = [picture(color=(10 * n, 20, 30)) for n in range(scan.PICTURES_MAX)]
    scan.scan(db, PEOPLE, pictures, "eng")
    assert len(sent) <= scan.MODEL_CALLS_MAX
    with pytest.raises(scan.Invalid):
        scan.scan(db, PEOPLE, pictures + [picture()], "eng")
    with pytest.raises(scan.Invalid):
        scan.scan(db, PEOPLE, [], "eng")


def test_one_request_is_charged_once_whatever_the_picture_count(anon, seeded, monkeypatch):
    sent = []
    answers(monkeypatch, [json.dumps({"dressUp": True, "icon": 0})], sent)
    here = {"X-Real-IP": "9.9.9.40"}
    many = {"pictures": [png(), png(), png(), png()]}
    for _ in range(3):
        assert anon.post(STUDIO_SCAN, json=many, headers=here).status_code == 200
    assert anon.post(STUDIO_SCAN, json=many, headers=here).status_code == 429
    assert len(sent) == 12


def test_more_pictures_than_allowed_are_refused_before_any_model_call(anon, seeded, monkeypatch):
    sent = []
    answers(monkeypatch, ["{}"], sent)
    seven = {"pictures": [png()] * 7}
    assert anon.post(STUDIO_SCAN, json=seven, headers={"X-Real-IP": "9.9.9.41"}).status_code == 422
    assert sent == []


def shapes():
    made = {}
    for number, color in (
        (10, (120, 80, 60)),
        (11, (200, 60, 60)),
        (12, (60, 120, 200)),
        (13, (230, 200, 60)),
        (14, (90, 160, 90)),
    ):
        icon = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
        pen = ImageDraw.Draw(icon)
        if number == 10:
            pen.ellipse((15, 20, 85, 90), fill=color)
            pen.ellipse((35, 50, 65, 85), fill=(40, 30, 30))
        elif number == 11:
            pen.rectangle((20, 15, 80, 90), fill=color)
            pen.rectangle((20, 15, 45, 40), fill=(255, 255, 255))
        elif number == 12:
            pen.polygon([(50, 10), (90, 90), (10, 90)], fill=color)
            pen.ellipse((40, 55, 60, 75), fill=(255, 255, 255))
        elif number == 13:
            pen.ellipse((10, 10, 90, 90), fill=color)
            pen.ellipse((30, 30, 70, 70), fill=(0, 0, 0, 0))
        else:
            pen.rectangle((10, 40, 90, 60), fill=color)
            pen.rectangle((40, 10, 60, 90), fill=color)
        out = io.BytesIO()
        icon.save(out, "PNG")
        made[f"https://cdn.miracleparade.com/icons/{number}.png"] = (icon, out.getvalue())
    return made


def grid_screenshot(icons, checked):
    picture = Image.new("RGB", (2000, 837), (235, 205, 150))
    pen = ImageDraw.Draw(picture)
    spots = [(134, 205), (277, 195), (430, 195), (130, 335), (278, 335)]
    for (_url, (icon, _raw)), (cx, cy) in zip(icons.items(), spots, strict=True):
        pen.ellipse((cx - 55, cy - 55, cx + 55, cy + 55), fill=(170, 180, 190))
        scaled = icon.resize((117, 117))
        picture.paste(scaled, (cx - 58, cy - 58), scaled)
    cx, cy = spots[checked]
    bx, by = cx + 42, cy - 40
    pen.ellipse((bx - 20, by - 20, bx + 20, by + 20), fill=(60, 60, 55))
    pen.line([(bx - 11, by), (bx - 3, by + 9), (bx + 12, by - 9)], fill=(255, 238, 107), width=6)
    return picture


def hair_catalog(icons, skip=None):
    pieces = [
        scan.Candidate(
            f"clothing.{url.rsplit('/', 1)[1].split('.')[0]}",
            {"eng": f"Style {index}"},
            "",
            "hair",
            url,
        )
        for index, url in enumerate(icons)
        if url != skip
    ]
    return scan.Catalog([], pieces)


def test_the_checked_thumbnail_is_found_by_its_badge_and_matched_to_the_catalog_icon():
    from app.services import icon_match

    icons = shapes()
    raws = {url: raw for url, (_icon, raw) in icons.items()}
    for checked in range(5):
        icon_match.forget_signatures()
        picture = grid_screenshot(icons, checked)
        badge = icon_match.find_badge(picture)
        assert badge is not None
        found = scan.icon_item(picture, hair_catalog(icons), "hair", "eng", raws.get)
        assert found["refs"] == [f"clothing.{10 + checked}"], checked
        assert found["how"] == "icon"
        assert 0.6 <= found["confidence"] <= 0.95


def test_a_thumbnail_whose_icon_is_not_in_the_catalog_is_not_guessed():
    from app.services import icon_match

    icons = shapes()
    raws = {url: raw for url, (_icon, raw) in icons.items()}
    icon_match.forget_signatures()
    picture = grid_screenshot(icons, 2)
    missing = list(icons)[2]
    assert (
        scan.icon_item(picture, hair_catalog(icons, skip=missing), "hair", "eng", raws.get) is None
    )


def test_a_screen_without_a_check_badge_has_nothing_to_match():
    from app.services import icon_match

    assert icon_match.find_badge(Image.new("RGB", (2000, 837), (235, 205, 150))) is None


def test_icons_are_only_fetched_from_the_site_cdn():
    from app.services import icon_match

    assert icon_match.fetch_icon("https://elsewhere.example/icons/1.webp") is None
    assert icon_match.fetch_icon("http://cdn.miracleparade.com/icons/1.webp") is None


def test_icon_signatures_are_cached_between_scans():
    from app.services import icon_match

    icons = shapes()
    icon_match.forget_signatures()
    calls = []

    def fetch(url):
        calls.append(url)
        return icons[url][1]

    entries = [(url.rsplit("/", 1)[1], url) for url in icons]
    icon_match.signatures_for(entries, fetch)
    icon_match.signatures_for(entries, fetch)
    assert len(calls) == len(icons)


def test_a_category_tab_without_a_name_is_read_from_the_checked_icon(db, monkeypatch):
    from app.services import icon_match

    icons = shapes()
    icon_match.forget_signatures()
    for number in range(10, 15):
        db.add(
            Entity(
                key=f"clothing.{number}",
                kind="clothing",
                section="clothing",
                slug=f"h{number}",
                catalog_no=number,
                visibility="public",
                name={"eng": f"Style {number}"},
                icon=f"https://cdn.miracleparade.com/icons/{number}.png",
                game={"category": "hair"},
            )
        )
    db.commit()
    by_url = {url: raw for url, (_icon, raw) in icons.items()}
    monkeypatch.setattr(icon_match, "fetch_icon", by_url.get)
    sent = []
    answers(
        monkeypatch,
        [
            json.dumps({"dressUp": True, "icon": 8, "tab": "hairstyle", "name": ""}),
            '{"hex": "#aa2200"}',
        ],
        sent,
    )
    out = io.BytesIO()
    grid_screenshot(icons, 3).save(out, "PNG")
    found = scan.scan(db, PEOPLE, [out.getvalue()], "eng")
    assert [(item["how"], item["refs"], item["slot"]) for item in found["items"]] == [
        ("icon", ["clothing.13"], "hair")
    ]
    assert found["colors"] == [{"target": "hair", "hex": "#aa2200"}]
    assert len(sent) == 2


CUSTOM_MIX = {
    "hat": {"type": "beret", "colors": ["navy"], "features": ["yellow star", "blue gem"]},
    "hair": {"visible": False, "coveredBy": "hat", "type": "curls", "colors": ["red"]},
    "top": {"type": "shirt", "colors": ["white"], "features": ["sailor collar", "neckerchief"]},
    "outer": {"type": "jacket", "colors": ["dark"], "features": ["puffy", "sheep"]},
    "bottom": {"type": "shorts", "colors": ["cream"], "features": ["zigzag"]},
    "held": None,
}


def custom_mix(db, monkeypatch, choice, sent=None):
    answers(
        monkeypatch,
        [
            json.dumps({"dressUp": True, "icon": 1, "name": ""}),
            json.dumps(CUSTOM_MIX),
            json.dumps(choice),
        ],
        sent,
    )
    return scan.scan(db, PEOPLE, [picture()], "eng")


def test_hair_hidden_under_a_hat_is_not_guessed_and_the_player_is_pointed_to_the_tab(
    db, wardrobe, monkeypatch
):
    sent = []
    found = custom_mix(db, monkeypatch, {"hat": ["Navy Beret"], "hair": ["Messy Short Hair"]}, sent)
    assert len(sent) == 3
    assert "Messy Short Hair" not in sent[2]["messages"][1]["content"][0]["text"]
    assert all(item["slot"] != "hair" for item in found["items"])
    assert {"slot": "hair", "reason": "covered"} in found["skipped"]
    assert {"slot": "eyes", "reason": "appearance"} in found["skipped"]
    assert scan.hair_hidden({"visible": True, "coveredBy": ""}) is False
    assert scan.hair_hidden({"visible": True, "coveredBy": "hood"}) is True
    assert scan.hair_hidden({"type": "curls"}) is True


def test_a_jacket_over_the_shirt_is_described_separately_and_kept_as_an_extra_layer(
    db, wardrobe, monkeypatch
):
    sent = []
    found = custom_mix(
        db, monkeypatch, {"top": ["Sailor Shirt"], "outer": ["Sheep Puffer Jacket"]}, sent
    )
    menu = sent[2]["messages"][1]["content"][0]["text"]
    assert "outer:" in menu and "Sheep Puffer Jacket" in menu
    outer_menu = menu.split("outer:")[1]
    assert "Sailor Shirt" not in outer_menu.split("\n\n")[0]
    layers = {(item["slot"], item["layer"]): item["refs"] for item in found["items"]}
    assert layers[("top", "base")] == ["clothing.5"]
    assert layers[("top", "outer")] == ["clothing.20"]


def test_each_visual_slot_offers_up_to_three_candidates_in_the_same_calls(
    db, wardrobe, monkeypatch
):
    sent = []
    found = custom_mix(
        db,
        monkeypatch,
        {
            "hat": ["Navy Beret", "Navy Cap", "Red Jester Hat", "Navy Beret", "Not Listed"],
            "outer": "Fluffy Sheep Coat",
        },
        sent,
    )
    assert len(sent) == 3
    by_layer = {(item["slot"], item["layer"]): item for item in found["items"]}
    hat = by_layer[("hat", "base")]
    assert hat["refs"] == ["clothing.4"]
    assert [other["ref"] for other in hat["alternatives"]] == ["clothing.24"]
    assert by_layer[("top", "outer")]["refs"] == ["clothing.22"]
    assert scan.read_choices('{"hat": ["x"]}', {"hat": [wardrobe.clothing[3]]}) == {}


def test_covered_slots_are_counted_for_the_stats(db, wardrobe, monkeypatch):
    from app.services import scan_stats

    found = custom_mix(db, monkeypatch, {"hat": ["Navy Beret"]})
    assert scan_stats.summarize(found)["skipped_covered"] == 1


def test_a_name_shared_by_two_categories_is_not_sure_and_set_pieces_are_known_ones(db, wardrobe):
    db.add_all([clothing(30, "hat", eng="Twin Name"), clothing(31, "accessory", eng="Twin Name")])
    db.add(outfit_set(2, ["clothing.4", "clothing.9999"], eng="Half Set"))
    db.commit()
    catalog = scan.load_catalog(db)
    twin = scan.named_item(catalog, "accessories", "Twin Name", "eng")
    assert twin["sure"] is False and len(twin["refs"]) == 2
    half = scan.named_item(catalog, "sets", "Half Set", "eng")
    assert half["setPieces"] == ["clothing.4"]
    assert "sets" in catalog.indexes
    again = scan.named_item(catalog, "sets", "Half Set", "eng")
    assert again == half


def test_one_failing_picture_does_not_discard_the_others(db, wardrobe, monkeypatch):
    replies = [json.dumps({"dressUp": True, "icon": 1, "name": "Sproutling"})]
    calls = []

    def post(url, json=None, headers=None, timeout=None):
        calls.append(1)
        if len(calls) == 2:
            raise httpx.ConnectError("down")
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": replies[0]}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/v1/chat/completions")
    monkeypatch.setattr(httpx, "post", post)
    found = scan.scan(db, PEOPLE, [picture(color=(1, 2, 3)), picture(color=(4, 5, 6))], "eng")
    kinds = sorted(entry["kind"] for entry in found["pictures"])
    assert kinds == ["dressUp", "failed"]
    assert found["items"][0]["setPieces"] == ["clothing.4", "clothing.5"]


def test_when_every_picture_fails_nothing_is_charged(anon, seeded, monkeypatch):
    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/v1/chat/completions")

    def post(url, json=None, headers=None, timeout=None):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(httpx, "post", post)
    here = {"X-Real-IP": "9.9.8.50"}
    for _ in range(3):
        assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 503
    answers(monkeypatch, [json.dumps({"dressUp": True, "icon": 0})])
    for _ in range(3):
        assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 200
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429


def test_the_catalog_connection_is_released_before_the_model_is_asked(db, wardrobe, monkeypatch):
    order = []
    original = db.commit
    monkeypatch.setattr(db, "commit", lambda: (order.append("commit"), original())[1])
    answers(monkeypatch, [json.dumps({"dressUp": True, "icon": 0})])
    real = httpx.post

    def watching(*args, **kwargs):
        order.append("model")
        return real(*args, **kwargs)

    monkeypatch.setattr(httpx, "post", watching)
    scan.scan(db, PEOPLE, [picture()], "eng")
    assert order[0] == "commit" and "model" in order


def test_icon_signatures_are_fetched_outside_the_lock_and_failures_are_retried(monkeypatch):
    from app.services import icon_match

    icons = shapes()
    url, (_icon, raw) = next(iter(icons.items()))
    icon_match.forget_signatures()
    entries = [("a", url)]
    reached = []

    def nested(link):
        reached.append(icon_match.signatures_for([], lambda _u: None))
        return None

    icon_match.signatures_for(entries, nested)
    assert reached == [[]]
    assert icon_match.signatures_for(entries, lambda _u: raw) == []
    clock = [icon_match.time.monotonic() + icon_match.RETRY_SECONDS + 1]
    monkeypatch.setattr(icon_match.time, "monotonic", lambda: clock[0])
    assert len(icon_match.signatures_for(entries, lambda _u: raw)) == 1
    other = [("a", url + "?v=2")]
    fetched = []
    icon_match.signatures_for(other, lambda link: fetched.append(link) or raw)
    assert fetched == [url + "?v=2"]


def test_a_screen_flooded_with_yellow_is_not_searched_for_a_badge():
    from app.services import icon_match

    assert icon_match.find_badge(Image.new("RGB", (2000, 837), (255, 238, 107))) is None


def failing(monkeypatch, make):
    calls = []

    def post(url, json=None, headers=None, timeout=None):
        calls.append(timeout)
        return make(url)

    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/v1/chat/completions")
    monkeypatch.setattr(httpx, "post", post)
    return calls


def status(code):
    return lambda url: httpx.Response(code, json={}, request=httpx.Request("POST", url))


def test_a_rejected_picture_is_not_refunded_so_the_quota_still_fills(anon, seeded, monkeypatch):
    failing(monkeypatch, status(400))
    here = {"X-Real-IP": "9.9.8.51"}
    for _ in range(3):
        assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 503
    assert anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code == 429


def test_refunds_for_upstream_failures_stop_after_a_small_hourly_cap(anon, seeded, monkeypatch):
    failing(monkeypatch, status(500))
    here = {"X-Real-IP": "9.9.8.52"}
    codes = [
        anon.post(STUDIO_SCAN, json={"pictures": [png()]}, headers=here).status_code
        for _ in range(8)
    ]
    assert codes[:3] == [503, 503, 503]
    assert 429 in codes


def test_a_rate_limited_model_is_not_asked_twice(db, wardrobe, monkeypatch):
    calls = failing(monkeypatch, status(429))
    with pytest.raises(scan.ScanUnavailable) as failure:
        scan.scan(db, PEOPLE, [picture()], "eng")
    assert len(calls) == 1
    assert failure.value.transient is True


def test_a_retry_is_charged_to_the_call_budget(monkeypatch):
    calls = failing(monkeypatch, status(503))
    with pytest.raises(scan.ScanUnavailable):
        scan.ask_model("s", "u", "data:image/jpeg;base64,AA==", scan.Budget(calls=2))
    assert len(calls) == 2
    calls.clear()
    with pytest.raises(scan.ScanUnavailable):
        scan.ask_model("s", "u", "data:image/jpeg;base64,AA==", scan.Budget(calls=1))
    assert len(calls) == 1


def test_a_scan_past_its_deadline_asks_nothing(monkeypatch):
    calls = failing(monkeypatch, status(200))
    budget = scan.Budget()
    budget.deadline = scan.time.monotonic() - 1
    assert scan.ask_model("s", "u", "data:image/jpeg;base64,AA==", budget) == ""
    assert calls == []
    live = scan.Budget()
    failing(monkeypatch, status(503))
    with pytest.raises(scan.ScanUnavailable):
        scan.ask_model("s", "u", "data:image/jpeg;base64,AA==", live)
    assert all(timeout <= scan.CALL_TIMEOUT for timeout in calls)


def test_a_failed_color_read_keeps_the_name_match(db, wardrobe, monkeypatch):
    replies = [json.dumps({"dressUp": True, "icon": 8, "tab": "hairstyle", "name": "Starry Curls"})]
    calls = []

    def post(url, json=None, headers=None, timeout=None):
        calls.append(1)
        if len(calls) > 1:
            raise httpx.ConnectError("down")
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": replies[0]}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(get_settings(), "ask_url", "http://helper.test/v1/chat/completions")
    monkeypatch.setattr(httpx, "post", post)
    found = scan.scan(db, PEOPLE, [picture()], "eng")
    assert [entry["kind"] for entry in found["pictures"]] == ["dressUp"]
    assert found["items"][0]["refs"] == ["clothing.1"]
    assert found["colors"] == []


def test_a_starved_picture_is_skipped_not_failed(db, wardrobe, monkeypatch):
    answers(monkeypatch, [json.dumps({"dressUp": False})])
    monkeypatch.setattr(scan, "MODEL_CALLS_MAX", 0)
    original = scan.Budget
    monkeypatch.setattr(scan, "Budget", lambda: original(calls=0))
    found = scan.scan(db, PEOPLE, [picture()], "eng")
    assert [entry["kind"] for entry in found["pictures"]] == ["skipped"]


def test_model_text_loses_user_id_digits_before_it_reaches_the_client():
    named = scan.describe_slot("top", {"type": "shirt 600307253", "colors": ["UID red"]})
    assert "600307253" not in named and "uid" not in named.casefold()
    assert "shirt" in named and "red" in named
    from app.services import blueprint_scan, market_scan

    _screen, seen = blueprint_scan.read_answer(
        json.dumps({"items": [{"name": "Moon Lamp 600307253", "qty": 1}]})
    )
    assert seen == [("Moon Lamp", 1)]
    rows = market_scan.read_answer(
        json.dumps({"rows": [{"icon": "carrot 123456789", "arrow": "up", "price": 5}]})
    )
    assert rows[0][0] == "carrot"


def test_one_exception_class_serves_every_scan_service():
    from app.services import blueprint_scan, market_scan

    assert scan.ScanUnavailable is blueprint_scan.ScanUnavailable
    assert market_scan.ScanUnavailable is blueprint_scan.ScanUnavailable


def test_the_ordinary_screenshot_path_releases_the_connection_before_its_model_call(
    db, wardrobe, monkeypatch
):
    order = []
    original = db.commit
    monkeypatch.setattr(db, "commit", lambda: (order.append("commit"), original())[1])
    answers(monkeypatch, [json.dumps({"dressUp": False}), json.dumps({"items": []})])
    real = httpx.post

    def watching(*args, **kwargs):
        order.append("model")
        return real(*args, **kwargs)

    monkeypatch.setattr(httpx, "post", watching)
    scan.scan(db, PEOPLE, [picture()], "eng")
    models = [at for at, step in enumerate(order) if step == "model"]
    assert len(models) == 2
    assert "commit" in order[models[0] + 1 : models[1]]


def test_an_icon_waits_for_the_load_already_in_flight(monkeypatch):
    import threading

    from app.services import icon_match

    _url, (_icon, raw) = next(iter(shapes().items()))
    icon_match.forget_signatures()
    gate = threading.Event()
    started = threading.Event()
    fetched = []

    def slow(link):
        fetched.append(link)
        started.set()
        gate.wait(5)
        return raw

    entries = [("a", "https://cdn.miracleparade.com/icons/a.png")]
    results = []
    first = threading.Thread(
        target=lambda: results.append(icon_match.signatures_for(entries, slow))
    )
    first.start()
    assert started.wait(5)
    second = threading.Thread(
        target=lambda: results.append(icon_match.signatures_for(entries, slow))
    )
    second.start()
    gate.set()
    first.join(5)
    second.join(5)
    assert len(fetched) == 1
    assert [len(found) for found in results] == [1, 1]


def test_one_icon_that_raises_does_not_sink_the_others():
    from app.services import icon_match

    _url, (_icon, raw) = next(iter(shapes().items()))
    icon_match.forget_signatures()

    def fetch(link):
        if link.endswith("bad.png"):
            raise RuntimeError("boom")
        return raw

    entries = [("bad", "u/bad.png"), ("good", "u/good.png")]
    assert [found.key for found in icon_match.signatures_for(entries, fetch)] == ["good"]


def test_the_icon_cache_is_bounded_and_a_reset_is_not_undone(monkeypatch):
    from app.services import icon_match

    _url, (_icon, raw) = next(iter(shapes().items()))
    icon_match.forget_signatures()
    monkeypatch.setattr(icon_match, "CACHE_MAX", 3)
    icon_match.signatures_for([(str(n), f"u/{n}") for n in range(6)], lambda _u: raw)
    assert len(icon_match._signatures) == 3

    def resetting(_link):
        icon_match.forget_signatures()
        return raw

    icon_match.signatures_for([("late", "u/late")], resetting)
    assert icon_match._signatures == {}
    assert icon_match._loading == {}


def test_matching_survives_a_missing_size_and_equal_candidates():
    from app.services import icon_match

    crop = Image.new("RGB", (icon_match.WORK, icon_match.WORK), (10, 10, 10))
    allowed = Image.new("L", (icon_match.WORK, icon_match.WORK), 255)
    tile = (Image.new("RGB", (34, 34), (10, 10, 10)), Image.new("L", (34, 34), 255))
    sparse = icon_match.Signature(
        "a", {31: (Image.new("RGB", (31, 31)), Image.new("L", (31, 31), 255))}
    )
    same = [icon_match.Signature("k", {34: tile}), icon_match.Signature("k", {34: tile})]
    assert icon_match.best_match(crop, allowed, [sparse, sparse]) is None
    icon_match.best_match(crop, allowed, same)
