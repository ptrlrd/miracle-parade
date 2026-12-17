from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.kinds import KIND_SECTION, site_section
from app.services import datatables, notes, pool_dates, retrieval

GROUP_NAMES: dict[str, dict[str, list[str]]] = retrieval.SHARED["groups"]
NAMES_LISTED = 60
NAMES_SAMPLED = 12
LIST_ROOM = 700
PASSAGE_NAMES = 40
SPACELESS_LEFT = 4
GALAXIES = ("hexia", "taffeh")
KIND_GROUPS = tuple(kind for kind in GROUP_NAMES if kind in KIND_SECTION)
CATEGORY_GROUPS = {"fish": "fish", "bug": "bug", "animal": "critter"}
INGREDIENT_KINDS = ("critter", "crop", "forage", "item")
SPACELESS_ASKING = sorted(
    (
        "何人 何匹 何個 何種類 いくつ 一覧 リスト 全部 全員 すべて 全て 名前 教えて "
        "いる ある います あります "
        "多少 几个 幾個 几位 幾位 几种 幾種 列表 清单 清單 所有 全部 名字 名单 名單 有哪些 哪些 有 "
        "몇 명 개 마리 종류 목록 리스트 모두 전부 이름 있어 있나요 있어요 알려줘 "
        "กี่ คน ตัว อย่าง ชนิด รายชื่อ รายการ ทั้งหมด ชื่อ มี บ้าง"
    ).split(),
    key=len,
    reverse=True,
)


@dataclass
class Group:
    key: str
    path: str
    names: dict[str, list[str]]
    members: list[dict[str, Any]] = field(default_factory=list)

    def title(self, locale: str) -> str:
        listed = self.names.get(locale) or self.names[retrieval.DEFAULT_LOCALE]
        return listed[0]


def _single(word: str) -> str:
    word = retrieval.stem(word)
    return word[:-1] if len(word) >= 4 and word.endswith("s") and not word.endswith("ss") else word


def _stems(text: str) -> list[str]:
    return [_single(word) for word in retrieval.words(text)]


ASKING = frozenset(
    _single(word)
    for word in retrieval.fold(
        "the a an are is of in there their them they me please and all every each list lists name "
        "names named how many much total count number numbers show tell give what which who full "
        "complete whole game petit planet exist exists currently site wiki so far "
        "as kind type class "
        "wie viele viel gibt es liste alle allen namen der die das den im in "
        "combien de des d y a t il liste tous toutes les noms nom du "
        "cuantos cuantas hay lista todos todas los las nombres de del "
        "quantos quantas ha existem lista todos todas os as nomes de do da "
        "quanti quante ci sono elenco lista tutti tutte i le nomi dei delle di "
        "сколько есть существует список все всех имена названия "
        "berapa banyak jumlah ada daftar semua nama "
        "kac tane var liste tum hepsi isimleri adlari "
        "co bao nhieu danh sach tat ca ten cac nhung"
    ).split()
)


RIGHT_NOW = frozenset(
    _single(word)
    for word in retrieval.fold(
        "now right currently current active ongoing going on running live today available up "
        "event events pull pulls jetzt aktuell aktive gerade laufen maintenant actuel actuels "
        "actuellement en cours ahora actual actuales activos agora atual atuais ativos ora adesso "
        "attuali attivi сейчас текущие активные идут sekarang saat ini aktif simdi su an guncel "
        "acik hien tai bay gio dang mo happening happen happens out moment at these days there"
    ).split()
)
RIGHT_NOW_SPACELESS = (
    "现在",
    "目前",
    "当前",
    "現在",
    "當前",
    "今",
    "開催中",
    "지금",
    "현재",
    "ตอนนี้",
)
ALWAYS = "permanent"
POOL_TYPES = {"clothing": ("clothing", "outfit-set"), "furniture": ("furniture", "furniture-set")}
POOL_TYPE_WORDS = {
    "clothing": (
        "outfit outfits clothing clothes wardrobe 衣装 服装 衣服 服飾 服饰 의상 옷"
    ).split(),
    "furniture": "furniture furnishing furnishings decor 家具 가구".split(),
}
CURRENT = "current"


def _is_dish(payload: dict[str, Any]) -> bool:
    return not payload.get("materials") and any(
        isinstance(row, dict) and (row.get("label") or {}).get("eng") == "Ingredients"
        for row in payload.get("extra") or []
    )


def groups_of(payloads: list[dict[str, Any]]) -> list[Group]:
    found: dict[str, Group] = {}

    def add(key: str, path: str, names: dict[str, list[str]], payload: dict[str, Any]) -> None:
        found.setdefault(key, Group(key, path, names)).members.append(payload)

    for payload in payloads:
        kind = payload.get("kind")
        if kind in KIND_GROUPS:
            add(kind, f"/{site_section(kind)}", GROUP_NAMES[kind], payload)
        if kind == "critter":
            for key, category in CATEGORY_GROUPS.items():
                if payload.get("category") == category:
                    add(key, f"/omnidex?type={category}", GROUP_NAMES[key], payload)
        if kind in ("crop", "forage"):
            found[kind].path = f"/omnidex?type={kind}"
        if kind == "recipe" and _is_dish(payload):
            add("dish", "/recipes", GROUP_NAMES["dish"], payload)
        if kind in INGREDIENT_KINDS:
            classes = [(payload.get("classKey"), payload.get("creatureClass"))] + [
                (each.get("key"), each.get("name"))
                for each in payload.get("countsAs") or []
                if isinstance(each, dict)
            ]
            for key, name in classes:
                if isinstance(key, str) and isinstance(name, dict) and name:
                    names = {locale: [text] for locale, text in name.items() if text}
                    add(f"class:{key}", f"/omnidex?class={key}", names, payload)
    return list(found.values())


def _entry_names(payloads: list[dict[str, Any]]) -> set[str]:
    return {
        retrieval.phrase(name)
        for payload in payloads
        for name in (payload.get("name") or {}).values()
        if isinstance(name, str)
    }


def _cut(stems: list[str], wanted: list[str]) -> list[str] | None:
    size = len(wanted)
    for at in range(len(stems) - size + 1):
        if stems[at : at + size] == wanted:
            return stems[:at] + stems[at + size :]
    return None


def _variants(names: dict[str, list[str]], locale: str) -> list[str]:
    listed = [*names.get(locale, []), *names.get(retrieval.DEFAULT_LOCALE, [])]
    return list(dict.fromkeys(name for name in listed if name))


def _galaxy_cut(rest: list[str], locale: str) -> tuple[str | None, list[str]]:
    for galaxy in GALAXIES:
        for name in [*_variants(GROUP_NAMES[galaxy], locale), galaxy]:
            cut = None if retrieval.SPACELESS.search(name) else _cut(rest, _stems(name))
            if cut is not None:
                return galaxy, cut
    return None, rest


def _galaxy_within(compact: str, locale: str) -> tuple[str | None, str]:
    for galaxy in GALAXIES:
        for name in [*_variants(GROUP_NAMES[galaxy], locale), galaxy]:
            key = retrieval.fold(name).replace(" ", "")
            if key and key in compact:
                return galaxy, compact.replace(key, "", 1)
    return None, compact


def _spaceless_left(compact: str, extra: tuple[str, ...] = ()) -> int:
    for word in [*extra, *SPACELESS_ASKING, *notes.FILLER]:
        compact = compact.replace(retrieval.fold(word), "")
    for word in retrieval.STOPWORDS | ASKING:
        compact = compact.replace(word, "") if len(word) >= 2 else compact
    return len(compact)


def _pool_type_words(pool_type: str, locale: str) -> list[str]:
    names = [
        name for kind in POOL_TYPES[pool_type] for name in _variants(GROUP_NAMES[kind], locale)
    ]
    return sorted(dict.fromkeys([*names, *POOL_TYPE_WORDS[pool_type]]), key=len, reverse=True)


def _pool_type_cut(rest: list[str], locale: str) -> tuple[str | None, list[str], int]:
    for pool_type in POOL_TYPES:
        for word in _pool_type_words(pool_type, locale):
            wanted = [] if retrieval.SPACELESS.search(word) else _stems(word)
            cut = _cut(rest, wanted) if wanted else None
            if cut is not None:
                return pool_type, cut, len(" ".join(wanted))
    return None, rest, 0


def _pool_type_within(compact: str, locale: str) -> tuple[str | None, str, int]:
    for pool_type in POOL_TYPES:
        for word in _pool_type_words(pool_type, locale):
            key = retrieval.fold(word).replace(" ", "")
            if key and key in compact:
                return pool_type, compact.replace(key, "", 1), len(key)
    return None, compact, 0


def find(session: Session, question: str, locale: str) -> tuple[Group, str | None] | None:
    payloads = retrieval.entries(session)
    spoken = retrieval.phrase(question[: retrieval.QUESTION_MAX])
    stems = _stems(spoken)
    compact = spoken.replace(" ", "")
    taken = _entry_names(payloads)
    best: tuple[int, Group, list[str] | None, str, str | None] | None = None
    for group in groups_of(payloads):
        banners = group.key == "banner"
        for name in _variants(group.names, locale):
            if group.key.startswith("class:") and retrieval.phrase(name) in taken:
                continue
            if retrieval.SPACELESS.search(name):
                key = retrieval.fold(name).replace(" ", "")
                if len(key) < 2 or key not in compact:
                    continue
                left = compact.replace(key, "", 1)
                pool_type, left, bonus = (
                    _pool_type_within(left, locale) if banners else (None, left, 0)
                )
                if best is None or len(key) + bonus > best[0]:
                    best = (len(key) + bonus, group, None, left, pool_type)
                continue
            wanted = _stems(name)
            cut = _cut(stems, wanted) if wanted else None
            if cut is None:
                continue
            pool_type, cut, bonus = _pool_type_cut(cut, locale) if banners else (None, cut, 0)
            size = len(" ".join(wanted)) + bonus
            if best is None or size > best[0]:
                best = (size, group, cut, "", pool_type)
    if best is None:
        return None
    _size, group, rest, left, qualifier = best
    banners = group.key == "banner"
    if rest is None:
        if group.key == "neighbor":
            qualifier, left = _galaxy_within(left, locale)
        extra = RIGHT_NOW_SPACELESS if banners else ()
        return (group, qualifier) if _spaceless_left(left, extra) <= SPACELESS_LEFT else None
    if group.key == "neighbor":
        qualifier, rest = _galaxy_cut(rest, locale)
    allowed = ASKING | RIGHT_NOW if banners else ASKING
    return (group, qualifier) if all(word in allowed for word in rest) else None


def _named(payloads: list[dict[str, Any]], locale: str) -> list[str]:
    names = [retrieval.localize(payload.get("name"), locale) for payload in payloads]
    return [name for name in names if name]


def _listed(names: list[str]) -> str:
    whole = ", ".join(names)
    if len(names) <= NAMES_LISTED and len(whole) <= LIST_ROOM:
        return whole
    return f"{', '.join(names[:NAMES_SAMPLED])} (+{len(names) - NAMES_SAMPLED})"


def answer(session: Session, question: str, locale: str) -> tuple[str, dict[str, str]] | None:
    found = find(session, question, locale)
    if found is None:
        return None
    group, qualifier = found
    members = group.members
    title = group.title(locale)
    galaxy = None
    if qualifier in POOL_TYPES:
        types = _pool_types(session, members)
        members = [m for m in members if types.get(m.get("id")) == qualifier]
        title = f"{title}, {_variants(GROUP_NAMES[qualifier], locale)[0]}"
    elif qualifier:
        galaxy = qualifier
        members = [m for m in members if (m.get("galaxy") or {}).get("value") == galaxy]
        title = f"{title}, {_variants(GROUP_NAMES[galaxy], locale)[0]}"
    if not members:
        return None
    if group.key == "banner":
        return _banners(members, title, locale), {"title": title, "href": group.path}
    lines = [f"{retrieval.hello(locale)} {title}: {len(members)}", _listed(_named(members, locale))]
    if group.key == "neighbor" and not galaxy:
        gifted = [m for m in members if m.get("lovedGifts")]
        if gifted and len(gifted) < len(members):
            label = _phrase("giftLists", locale)
            lines.append(f"{label} ({len(gifted)}): {_listed(_named(gifted, locale))}")
    return "\n".join(lines), {"title": group.title(locale), "href": group.path}


def _pool_type_of(refs: list[str]) -> str | None:
    counts = {
        pool_type: sum(1 for ref in refs if ref.split(".", 1)[0] in kinds)
        for pool_type, kinds in POOL_TYPES.items()
    }
    top = max(counts.values())
    return next((pool_type for pool_type, n in counts.items() if n == top), None) if top else None


def _pool_types(session: Session, members: list[dict[str, Any]]) -> dict[str, str | None]:
    sections: dict[tuple[str, str], list[str]] = {}
    for key in {t.get("table") for m in members for t in m.get("tables") or [] if t.get("table")}:
        for section in (datatables.table(session, key) or {}).get("sections") or []:
            refs = [
                item["ref"]
                for row in section.get("rows") or []
                for cell in row.values()
                if isinstance(cell, list)
                for item in cell
                if isinstance(item, dict) and isinstance(item.get("ref"), str)
            ]
            sections[(key, str(section.get("id")))] = refs
    found: dict[str, str | None] = {}
    for member in members:
        refs = [
            f"{ref.get('kind')}." for ref in member.get("featured") or [] if isinstance(ref, dict)
        ]
        for pick in member.get("tables") or []:
            refs += sections.get((pick.get("table"), pick.get("section")), [])
        found[member.get("id")] = _pool_type_of(refs)
    return found


def _phrase(key: str, locale: str) -> str:
    phrase = retrieval.SHARED["phrases"][key]
    return phrase.get(locale) or phrase[retrieval.DEFAULT_LOCALE]


def _banners(members: list[dict[str, Any]], title: str, locale: str) -> str:
    moment = datetime.now(UTC)
    status = {id(m): pool_dates.status_now(m, moment) for m in members}
    now = [m for m in members if status[id(m)] == CURRENT]
    always = [m for m in members if status[id(m)] == ALWAYS]
    lines = [f"{retrieval.hello(locale)} {title}"]
    if now:
        lines.append(f"{_phrase('bannersNow', locale)}: {_listed(_named(now, locale))}")
    if always:
        lines.append(f"{_phrase('bannersAlways', locale)}: {_listed(_named(always, locale))}")
    return "\n".join(lines)


def passages(payloads: list[dict[str, Any]], locale: str) -> list[tuple[str, str, str]]:
    found = []
    totals = []
    for group in groups_of(payloads):
        title = group.title(locale)
        names = _named(group.members, locale)
        shown = ", ".join(names[:PASSAGE_NAMES])
        more = f" (+{len(names) - PASSAGE_NAMES})" if len(names) > PASSAGE_NAMES else ""
        found.append((title, group.path, f"{title}: {len(names)}. {shown}{more}"))
        if not group.key.startswith("class:"):
            totals.append(f"{title}: {len(names)}")
    if totals:
        found.append(("Miracle Parade", "/", "Miracle Parade: " + "; ".join(totals) + "."))
    return found
