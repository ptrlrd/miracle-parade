from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.services import retrieval

LABELS: dict[str, dict[str, list[str]]] = retrieval.SHARED["labels"]
CLEAR_LEAD = 1.5
SPACELESS_LEAD = 1.0
FACT_MAX = 300
SUMMARY_MAX = 360
SUMMARY_MIN = 20
LINES_MAX = 3
LOOSE_LEFT = 2
WHERE_EXTRAS = ("Distribution", "Islets")
EXTRA_FIELDS = {"ingredients": ("Ingredients",)}
STARTER_FIELDS = {"gifts": "lovedGifts", "where": "where", "ingredients": "ingredients"}
CLASS_FIELD = "creatureClass"
CREATURE_FIELDS = (CLASS_FIELD, "cooksInto")
INGREDIENT_KINDS = ("critter", "crop", "forage", "item")
CLASS_WORDS = frozenset(
    "count counts counted class kind kinds type types fit fits list ingredient ingredients".split()
)
CLASS_LISTED = 12
PRICE_WORDS = ("worth", "cost", "costs", "value")
EVERYDAY: dict[str, tuple[str, ...]] = {
    "lovedGifts": (
        "favorite",
        "favorites",
        "favourite",
        "favourites",
        "fave",
        "faves",
        "best gift",
        "like",
        "likes",
    ),
    "sellPrice": PRICE_WORDS,
    "buyPrice": PRICE_WORDS,
    CLASS_FIELD: (
        "class",
        "category",
        "kind",
        "type",
        "ingredient type",
        "ingredient kind",
        "count as",
    ),
    "cooksInto": ("cook", "cook with", "cooking", "dish", "dishes", "recipe", "recipes"),
}
PADDING = frozenset("thing things most gift gifts present presents item items stuff really".split())
GIFT_FIELDS = ("lovedGifts", "likedGifts", "dislikedGifts")
NUMBER_FIELDS = ("sellPrice", "buyPrice", "rarity")
SPACELESS_FILLER = sorted(
    (
        "は の を が で に と も か ね よ って です ます ですか いつ どこ どれ なに 何 誰 どう "
        "教えて "
        "ください について とは "
        "的 是 在 吗 嗎 呢 什么 什麼 时候 時候 哪里 哪裡 哪儿 多少 几 幾 "
        "怎么 怎麼 如何 请问 請問 谁 誰 "
        "은 는 이 가 을 를 의 에 에서 언제 어디 뭐 무엇 누구 얼마 어떻게 "
        "야 요 인가요 예요 이에요 알려줘 "
        "อะไร ที่ไหน เมื่อไหร่ เมื่อไร เท่าไหร่ เท่าไร คือ ของ ครับ คะ ค่ะ ไหม ยังไง อย่างไร ใคร"
    ).split(),
    key=len,
    reverse=True,
)
FILLER = [retrieval.fold(word) for word in SPACELESS_FILLER]


@dataclass(frozen=True)
class Fact:
    keys: tuple[str, ...]
    label: str
    value: str
    loose: bool = False
    core: bool = False


def _alike(a: str, b: str) -> bool:
    if a == b:
        return True
    short, long = sorted((a, b), key=len)
    return len(short) >= 4 and long.startswith(short) and len(long) - len(short) <= 2


def _rest(spoken: str, name: str) -> str:
    if retrieval.SPACELESS.search(name):
        return " ".join(spoken.replace(name, " ", 1).split())
    return " ".join(f" {spoken} ".replace(f" {name} ", " ", 1).split())


def _significant(rest: str) -> list[str]:
    return [word for word in rest.split() if len(word) >= 2 and word not in retrieval.STOPWORDS]


def _left_over(compact: str) -> str:
    for word in FILLER:
        compact = compact.replace(word, "")
    return compact


def _nothing_else(rest: str) -> bool:
    if retrieval.SPACELESS.search(rest):
        return len(_left_over(rest.replace(" ", ""))) <= LOOSE_LEFT
    return not _significant(rest)


def _asked(rest: str, fact: Fact, padding: frozenset[str] = frozenset()) -> bool:
    if retrieval.SPACELESS.search(rest):
        compact = rest.replace(" ", "")
        for key in fact.keys:
            pieces = key.split()
            if not pieces or any(piece not in compact for piece in pieces):
                continue
            left = compact
            for piece in sorted(pieces, key=len, reverse=True):
                left = left.replace(piece, "", 1)
            if len(_left_over(left)) <= LOOSE_LEFT:
                return True
        return False
    spoken = rest.split()
    wanted = [word for word in _significant(rest) if word not in padding]
    if padding and not wanted:
        return False
    for key in fact.keys:
        words = key.split()
        if not words or any(not any(_alike(want, word) for word in words) for want in wanted):
            continue
        if fact.loose:
            if wanted:
                return True
            continue
        covered = sum(any(_alike(word, said) for said in spoken) for word in words)
        if covered and covered * (2 if fact.core else 3) >= len(words) * (1 if fact.core else 2):
            return True
    return False


def _keys(field: str, locale: str) -> tuple[str, ...]:
    labels = LABELS[field]
    phrases = [
        *labels.get(locale, []),
        *labels[retrieval.DEFAULT_LOCALE],
        *EVERYDAY.get(field, ()),
    ]
    return tuple(dict.fromkeys(retrieval.phrase(text) for text in phrases))


def _label(field: str, locale: str) -> str:
    labels = LABELS[field]
    return (labels.get(locale) or labels[retrieval.DEFAULT_LOCALE])[0]


def _value(session: Session, payload: dict[str, Any], field: str, locale: str) -> str:
    raw = payload.get(field)
    if field == "birthday":
        return retrieval.day_text(raw, locale)
    if field == CLASS_FIELD:
        return ", ".join(name for name, _english in _classes(payload, locale))
    if field in GIFT_FIELDS or field == "cooksInto":
        return retrieval.flat(session, raw, locale) if isinstance(raw, list) else ""
    if field in NUMBER_FIELDS:
        number = raw.get("value") if isinstance(raw, dict) else None
        return f"{number:g}" if isinstance(number, int | float) else ""
    if field == "size":
        size = raw.get("value") if isinstance(raw, dict) else None
        if isinstance(size, dict) and size.get("w") and size.get("h"):
            return f"{size['w']} × {size['h']}"
        return ""
    if field == "materials":
        parts = []
        for item in raw if isinstance(raw, list) else []:
            if not isinstance(item, dict):
                continue
            name = retrieval.flat(session, item.get("item"), locale)
            if name:
                parts.append(f"{item.get('qty') or 1} × {name}")
        return ", ".join(parts)
    if field == "where":
        places: list[str] = []
        for spot in payload.get("spawn") or []:
            for biome in (spot.get("biomes") or []) if isinstance(spot, dict) else []:
                name = retrieval.flat(session, biome, locale)
                if name and name not in places:
                    places.append(name)
        return ", ".join(places)
    return ""


def _classes(payload: dict[str, Any], locale: str) -> list[tuple[str, str]]:
    named = [payload.get(CLASS_FIELD)] + [
        item.get("name") for item in payload.get("countsAs") or [] if isinstance(item, dict)
    ]
    found = []
    for name in named:
        if isinstance(name, dict):
            shown = retrieval.localize(name, locale)
            english = retrieval.localize(name, retrieval.DEFAULT_LOCALE)
            if shown and english:
                found.append((shown, english))
    return found


def _own_words(payload: dict[str, Any], field: str, locale: str) -> tuple[str, ...]:
    if field != CLASS_FIELD:
        return ()
    names = [name for pair in _classes(payload, locale) for name in pair]
    return tuple(dict.fromkeys(retrieval.phrase(name) for name in names))


def _class_members(session: Session, question: str, locale: str) -> str | None:
    spoken = retrieval.phrase(question[: retrieval.QUESTION_MAX])
    payloads = retrieval.entries(session)
    taken = {
        retrieval.phrase(name)
        for payload in payloads
        for name in (payload.get("name") or {}).values()
        if isinstance(name, str)
    }
    groups: dict[str, tuple[str, list[str]]] = {}
    for payload in payloads:
        if payload.get("kind") not in INGREDIENT_KINDS:
            continue
        member = retrieval.localize(payload.get("name"), locale)
        for shown, english in _classes(payload, locale):
            for key in {retrieval.phrase(shown), retrieval.phrase(english)}:
                if key and key not in taken and member:
                    groups.setdefault(key, (shown, []))[1].append(member)
    for key in sorted(groups, key=len, reverse=True):
        rest = _rest(spoken, key)
        if rest == spoken:
            continue
        left = [word for word in _significant(rest) if word not in CLASS_WORDS]
        if left and not _nothing_else(rest):
            return None
        shown, members = groups[key]
        listed = ", ".join(members[:CLASS_LISTED])
        more = len(members) - CLASS_LISTED
        value = f"{listed} (+{more})" if more > 0 else listed
        return f"{retrieval.hello(locale)} {shown}\n{_label(CLASS_FIELD, locale)}: {value}"
    return None


def _facts(session: Session, payload: dict[str, Any], locale: str) -> list[Fact]:
    found = [
        Fact(
            _keys(field, locale) + _own_words(payload, field, locale),
            _label(field, locale),
            _value(session, payload, field, locale),
            core=True,
        )
        for field in LABELS
        if field not in EXTRA_FIELDS
        and (field not in CREATURE_FIELDS or payload.get("kind") in INGREDIENT_KINDS)
    ]
    where = _keys("where", locale)
    for item in payload.get("extra") or []:
        if not isinstance(item, dict):
            continue
        label = retrieval.localize(item.get("label"), locale)
        value = retrieval.localize(item.get("value"), locale)
        if not label or not value:
            continue
        keys = (retrieval.phrase(label),)
        english = retrieval.localize(item.get("label"), retrieval.DEFAULT_LOCALE)
        if english in WHERE_EXTRAS:
            keys += where
        for field, labels in EXTRA_FIELDS.items():
            if english in labels:
                keys += _keys(field, locale)
        found.append(Fact(keys, label, value))
    return found


def answers(session: Session, payload: dict[str, Any], starter: str) -> bool:
    field = STARTER_FIELDS[starter]
    if field in EXTRA_FIELDS:
        return any(
            isinstance(item, dict)
            and retrieval.localize(item.get("label"), retrieval.DEFAULT_LOCALE)
            in EXTRA_FIELDS[field]
            and retrieval.localize(item.get("value"), retrieval.DEFAULT_LOCALE)
            for item in payload.get("extra") or []
        )
    return bool(_value(session, payload, field, retrieval.DEFAULT_LOCALE))


def _row_facts(subject: retrieval.Subject) -> tuple[list[Fact], list[Fact]]:
    cells: list[Fact] = []
    whole: list[Fact] = []
    for row in subject.rows:
        others = [
            (label, text) for label, text in row.cells if retrieval.phrase(text) != subject.name
        ]
        for label, text in others:
            cells.append(Fact((retrieval.phrase(label),), f"{row.table} · {label}", text))
        titles = tuple(retrieval.phrase(text) for text in (row.table, row.heading) if text)
        text = "; ".join(f"{label}: {text}" for label, text in others)
        whole.append(Fact(titles, row.table, text, loose=True))
    return cells, whole


def _clip(text: str, room: int) -> str:
    text = " ".join(text.split())
    return text if len(text) <= room else text[: room - 1].rstrip() + "…"


def _lines(title: str, facts: list[Fact]) -> str:
    seen: dict[tuple[str, str], None] = {}
    for fact in facts:
        seen.setdefault((fact.label, fact.value))
    body = [f"{label}: {_clip(value, FACT_MAX)}" for label, value in list(seen)[:LINES_MAX]]
    return "\n".join([title, *body])


def confident(ranked: retrieval.Ranked) -> retrieval.Subject | None:
    subject = ranked.subject
    if subject is None:
        return None
    lead = SPACELESS_LEAD if retrieval.SPACELESS.search(subject.name) else CLEAR_LEAD
    return subject if subject.score >= subject.runner_up * lead else None


def answer(session: Session, question: str, locale: str, ranked: retrieval.Ranked) -> str | None:
    listed = _class_members(session, question, locale)
    if listed:
        return listed
    subject = ranked.subject
    if subject is None or subject.score < subject.runner_up:
        return None
    chunk = subject.chunk
    payload = retrieval.entry(session, chunk.entry) if chunk.entry else None
    rest = _rest(retrieval.phrase(question[: retrieval.QUESTION_MAX]), subject.name)
    title = f"{retrieval.hello(locale)} {chunk.title}"
    if payload is not None and payload.get("kind") != "guide":
        facts = _facts(session, payload, locale)
        named = [fact for fact in facts if _asked(rest, fact)] or [
            fact for fact in facts if fact.core and _asked(rest, fact, PADDING)
        ]
        known = [fact for fact in named if fact.value]
        if known:
            return _lines(title, known)
        for group in _row_facts(subject):
            rows = [fact for fact in group if fact.value and _asked(rest, fact)]
            if rows:
                return _lines(title, rows)
        if named:
            return None
    if payload is None or confident(ranked) is None or not _nothing_else(rest):
        return None
    summary = " ".join(retrieval.localize(payload.get("description"), locale).split())
    if len(summary) < SUMMARY_MIN or retrieval.phrase(summary) == retrieval.phrase(chunk.title):
        return None
    return f"{title}\n{_clip(summary, SUMMARY_MAX)}"
