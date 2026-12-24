import json
import uuid

import pytest
from sqlalchemy import select

from app.kinds import KIND_SECTION, slugify
from app.models import Entity
from app.serialize import search_payloads
from app.services import name_index as name_index_module
from app.services import public as public_service

index = public_service.name_index


def add(db, kind, number, name, description="", visibility="public"):
    entity = Entity(
        id=uuid.uuid4(),
        key=f"{kind}.{number}",
        kind=kind,
        section=KIND_SECTION[kind],
        slug=slugify(next(iter(name.values())) if isinstance(name, dict) else name)
        if visibility == "public"
        else None,
        catalog_no=number,
        name=name if isinstance(name, dict) else {"eng": name},
        description={"eng": description} if description else {},
        game={},
        visibility=visibility,
    )
    db.add(entity)
    db.commit()
    return entity


def names(anon, query, lang="eng"):
    body = anon.get("/api/search", params={"q": query, "lang": lang, "limit": 20}).json()
    return [r["name"] for g in body["groups"] for r in g["results"]]


def generation_meta():
    current = (index.directory / name_index_module.CURRENT_FILE).read_text().strip()
    return json.loads((index.directory / current / name_index_module.META_FILE).read_text())


@pytest.fixture
def fish(db):
    add(db, "critter", 41006, "Mosquitofish")
    add(db, "recipe", 52001, "Veggie Stir-Fry")
    add(db, "critter", 41007, "Channel Catfish")
    add(db, "furniture", 63001, "Mosquito Net", "Keeps the mosquito fish away.")
    add(db, "critter", 41900, "Mosquito Phantom", visibility="unnamed")


def test_the_index_is_built_from_public_rows_only(anon, db, fish):
    assert "Mosquitofish" in names(anon, "mosquito fish")
    assert index.index is not None
    assert generation_meta()["documents"] == 4
    hits = index.search(db, ["mosquito", "phantom"], "eng", False)
    assert all("phantom" not in hit.blob for hit in hits)


def test_an_edited_name_is_found_after_the_next_check(anon, db, fish):
    assert names(anon, "glow worm") == []
    entity = db.scalar(select(Entity).where(Entity.key == "critter.41007"))
    entity.name = {"eng": "Glowworm"}
    db.commit()
    assert "Glowworm" in names(anon, "glow worm")
    assert "Channel Catfish" not in names(anon, "cat fish")


def test_a_newly_published_entry_is_found_and_an_unpublished_one_vanishes_at_once(
    anon, db, fish, monkeypatch
):
    assert "Mosquito Phantom" not in names(anon, "mosquito phan tom")
    monkeypatch.setattr(name_index_module, "CHECK_SECONDS", 3600)
    entity = db.scalar(select(Entity).where(Entity.key == "critter.41006"))
    entity.visibility = "unnamed"
    db.commit()
    assert "Mosquitofish" not in names(anon, "mosquito fish")
    assert "Mosquitofish" not in names(anon, "mosquitofish")
    assert "Mosquitofish" not in [
        e["name"]["eng"] for e in anon.get("/api/critter?q=mosquito%20fish").json()
    ]


def test_search_falls_back_when_a_build_fails(anon, db, fish, monkeypatch):
    def broken(session):
        raise RuntimeError("no")

    monkeypatch.setattr(index, "documents", broken)
    assert "Mosquitofish" in names(anon, "mosquito fish")
    assert index.failed
    assert index.index is None


def test_a_corrupted_index_falls_back_and_is_rebuilt(anon, db, fish, monkeypatch):
    assert "Mosquitofish" in names(anon, "mosquito fish")
    generation = index.directory / index.generation
    working = index.documents
    index.configure(index.directory)
    index.blocking = True
    for path in generation.iterdir():
        if path.name != name_index_module.META_FILE:
            path.write_bytes(b"garbage")
    monkeypatch.setattr(index, "documents", lambda session: (_ for _ in ()).throw(OSError("x")))
    assert "Mosquitofish" in names(anon, "mosquito fish")
    assert index.failed
    assert index.index is None
    monkeypatch.setattr(index, "documents", working)
    index.retry_at = 0.0
    assert "Mosquitofish" in names(anon, "mosquito fish")
    assert index.index is not None and not index.failed
    assert index.generation != generation.name


def test_a_typo_still_finds_the_name_below_real_matches(anon, db, fish):
    found = names(anon, "mosqito fish")
    assert "Mosquitofish" in found
    assert names(anon, "mosquito fish")[0] == "Mosquitofish"


def test_typos_stay_out_when_real_matches_exist(anon, db, fish):
    for number, name in ((41101, "Dishfish One"), (41102, "Dishfish Two"), (41103, "Dishfish Tre")):
        add(db, "critter", number, name)
    assert "Mosquitofish" not in names(anon, "dishfish")


@pytest.mark.parametrize(
    ("name", "query", "lang"),
    [
        ({"jpn": "モチモチの木", "eng": "Mochi Tree"}, "モチ", "jpn"),
        ({"chs": "月亮灯", "eng": "Moon Lamp CN"}, "月亮 灯", "chs"),
        ({"kor": "달램프", "eng": "Dal Lamp"}, "달램", "kor"),
        ({"tha": "โคมไฟดวงจันทร์", "eng": "Thai Lamp"}, "โคมไฟ", "tha"),
        ({"fra": "Crème Brûlée", "eng": "Cream Burnt"}, "creme brulee", "fra"),
    ],
)
def test_each_language_family_is_found(anon, db, name, query, lang):
    add(db, "furniture", 64001, name)
    assert any(found in (name.get("eng"), name.get(lang)) for found in names(anon, query, lang))


def test_exact_and_prefix_matches_rank_first_and_names_before_descriptions(anon, db, fish):
    add(db, "critter", 41300, "Fish Stew Fan")
    add(db, "critter", 41301, "Fish")
    ranked = names(anon, "fish")
    assert ranked[0] == "Fish" or ranked.index("Fish") < ranked.index("Fish Stew Fan")
    spaced = names(anon, "mosquito fish")
    assert spaced.index("Mosquitofish") < spaced.index("Mosquito Net")


def test_a_ready_index_answers_search_without_scanning_names_with_like(anon, db, fish, monkeypatch):
    assert "Mosquitofish" in names(anon, "mosquito fish")

    def forbidden(*args, **kwargs):
        raise AssertionError("names were scanned with LIKE")

    monkeypatch.setattr(public_service, "_any_name_like", forbidden)
    assert "Mosquitofish" in names(anon, "mosquito fish")
    assert "Veggie Stir-Fry" in names(anon, "stirfry")


def test_descriptions_in_the_visitors_language_are_searched(anon, db, fish):
    entity = add(db, "furniture", 64100, {"eng": "Night Thing"})
    entity.description = {
        "eng": "A lamp.",
        "jpn": "夜に光るランプです",
        "fra": "Une lampe élégante",
    }
    db.commit()
    assert "Night Thing" in names(anon, "ランプ", "jpn")
    assert "Night Thing" not in names(anon, "ランプ", "fra")
    assert "Night Thing" in names(anon, "elegante lampe", "fra")


def test_a_single_character_query_still_uses_the_plain_path(anon, db, fish):
    add(db, "furniture", 64200, {"eng": "Cat Tower", "jpn": "猫タワー"})
    assert "猫タワー" in names(anon, "猫", "jpn")


def test_two_character_queries_are_served_by_the_index(anon, db, fish, monkeypatch):
    add(db, "furniture", 64300, {"eng": "Moon Lamp", "chs": "月亮灯"})
    assert "月亮灯" in names(anon, "月亮", "chs")

    def forbidden(*args, **kwargs):
        raise AssertionError("names were scanned with LIKE")

    monkeypatch.setattr(public_service, "_any_name_like", forbidden)
    assert "月亮灯" in names(anon, "月亮", "chs")


def test_unpublished_candidates_leave_no_gap(anon, db, fish, monkeypatch):
    for number in range(41200, 41210):
        add(db, "critter", number, f"Zebrafish {number}")
    assert len(names(anon, "zebrafish")) >= 5
    monkeypatch.setattr(name_index_module, "CHECK_SECONDS", 3600)
    for entity in db.scalars(
        select(Entity).where(Entity.key.in_([f"critter.{n}" for n in range(41200, 41203)]))
    ):
        entity.visibility = "unnamed"
    db.commit()
    found = public_service.search(db, "zebrafish", "eng", per_group=5)
    shown = [result["name"] for group in found["groups"] for result in group["results"]]
    assert len(shown) == 5
    assert all(not name.endswith(("41200", "41201", "41202")) for name in shown)


def test_search_results_carry_the_same_fields_as_the_full_payloads(db, seeded):
    entities = list(db.scalars(select(Entity).where(Entity.visibility == "public")))
    full = public_service.public_payloads(db, entities)
    lean = search_payloads(db, entities)
    for entity, whole, light in zip(entities, full, lean, strict=True):
        assert public_service._search_result(light, "eng") == public_service._search_result(
            whole, "eng"
        ), entity.key


def test_a_query_error_keeps_the_index_and_does_not_start_a_rebuild(anon, db, fish, monkeypatch):
    assert "Mosquitofish" in names(anon, "mosquito fish")
    opened = index.generation
    builds = []
    real = index.documents
    monkeypatch.setattr(index, "documents", lambda session: builds.append(1) or real(session))

    def broken(self, *args, **kwargs):
        raise ValueError("bad query")

    monkeypatch.setattr(name_index_module._Parts, "tiered", broken)
    assert "Mosquitofish" in names(anon, "mosquitofish")
    assert index.index is not None and not index.failed
    assert index.generation == opened
    assert builds == []


def test_a_failed_read_marks_the_index_broken_and_waits_before_rebuilding(
    anon, db, fish, monkeypatch
):
    assert "Mosquitofish" in names(anon, "mosquito fish")
    builds = []
    real = index.documents
    monkeypatch.setattr(index, "documents", lambda session: builds.append(1) or real(session))

    def unreadable(self, *args, **kwargs):
        raise OSError("gone")

    monkeypatch.setattr(index, "_collect", lambda *args: unreadable(None))
    assert "Mosquitofish" in names(anon, "mosquito fish")
    assert index.failed and index.index is None
    monkeypatch.undo()
    assert "Mosquitofish" in names(anon, "mosquito fish")
    assert builds == []


def test_a_rebuild_waits_for_a_quiet_period_but_never_past_the_maximum(anon, db, fish, monkeypatch):
    assert "Mosquitofish" in names(anon, "mosquito fish")
    builds = []
    real = index.documents
    monkeypatch.setattr(index, "documents", lambda session: builds.append(1) or real(session))
    monkeypatch.setattr(name_index_module, "QUIET_SECONDS", 1000.0)
    monkeypatch.setattr(name_index_module, "MAX_WAIT_SECONDS", 5000.0)
    entity = db.scalar(select(Entity).where(Entity.key == "critter.41007"))
    entity.name = {"eng": "Glowworm"}
    db.commit()
    assert "Glowworm" not in names(anon, "glow worm")
    assert builds == []
    entity.name = {"eng": "Glowworm Two"}
    db.commit()
    names(anon, "glow worm")
    assert builds == []
    index.changed_at -= 2000
    names(anon, "glow worm")
    index.wait()
    assert builds == [1]
    assert "Glowworm Two" in names(anon, "glow worm")


def test_a_rebuild_starts_after_the_maximum_wait_even_while_edits_continue(
    anon, db, fish, monkeypatch
):
    assert "Mosquitofish" in names(anon, "mosquito fish")
    monkeypatch.setattr(name_index_module, "QUIET_SECONDS", 1000.0)
    monkeypatch.setattr(name_index_module, "MAX_WAIT_SECONDS", 50.0)
    entity = db.scalar(select(Entity).where(Entity.key == "critter.41007"))
    entity.name = {"eng": "Glowworm"}
    db.commit()
    names(anon, "glow worm")
    index.pending_since -= 100
    entity.name = {"eng": "Glowworm Again"}
    db.commit()
    names(anon, "glow worm")
    index.wait()
    assert "Glowworm Again" in names(anon, "glow worm")


def test_a_failed_build_leaves_no_staging_folder(db, fish, monkeypatch):
    def broken(session):
        raise KeyboardInterrupt

    monkeypatch.setattr(index, "documents", broken)
    with pytest.raises(KeyboardInterrupt):
        index.build(db, "fingerprint")
    assert [path.name for path in index.directory.iterdir() if path.name.endswith(".tmp")] == []


def test_long_words_are_gram_capped():
    assert len(name_index_module._grams("a" * 80)) == name_index_module.MAX_GRAM_CHARS - 2


def test_a_wide_first_search_serves_broad_queries_without_one_search_per_kind(
    anon, db, fish, monkeypatch
):
    for number in range(42000, 42200):
        add(db, "critter", number, f"Broadfish {number}")
    assert names(anon, "broadfish")
    calls = []
    real = index._collect
    monkeypatch.setattr(index, "_collect", lambda *args: calls.append(args[2]) or real(*args))
    names(anon, "broadfish")
    assert calls == [name_index_module.WIDE_LIMIT]


@pytest.mark.parametrize(
    "typed",
    [
        '"mosquitofish"',
        "“mosquitofish”",
        "'mosquitofish'",
        "‘mosquitofish’",
        "«mosquitofish»",
        "「mosquitofish」",
        "*mosquitofish*",
        '"mosquito fish"',
        '"Mosquitofish',
    ],
)
def test_quotes_around_a_search_do_not_change_what_it_finds(anon, fish, typed):
    assert names(anon, typed) == names(anon, typed.strip("\"“”'‘’«»「」*"))
    assert "Mosquitofish" in names(anon, typed)


def test_a_quoted_number_and_quotes_alone(anon, fish):
    assert names(anon, '"41006"') == names(anon, "41006") == ["Mosquitofish"]
    assert names(anon, '"#41006"') == ["Mosquitofish"]
    assert names(anon, '""') == []


def test_the_answer_repeats_the_query_as_it_was_typed(anon, fish):
    body = anon.get("/api/search", params={"q": '"mosquitofish"'}).json()
    assert body["query"] == '"mosquitofish"'
    assert body["total"] >= 1


def test_a_name_with_quotes_in_it_is_found_with_and_without_them(anon, db):
    add(db, "furniture", 63002, 'The "Quiet" Lamp')
    for typed in ("the quiet lamp", 'the "quiet" lamp', "quiet lamp", "thequietlamp"):
        assert names(anon, typed) == ['The "Quiet" Lamp']


def test_quotes_are_dropped_when_the_index_is_not_available(anon, db, fish, monkeypatch):
    monkeypatch.setattr(public_service, "_search_indexed", lambda *args: None)
    assert "Mosquitofish" in names(anon, '"mosquitofish"')
