from datetime import UTC, datetime

from app.services import retrieval
from app.services.datatables import Table


def named(eng):
    return {"eng": eng}


def entry(kind, slug, name, description="", **fields):
    return {
        "id": f"{kind}.{slug}",
        "kind": kind,
        "slug": slug,
        "name": named(name),
        "description": named(description),
        **fields,
    }


FILLER = [
    entry("furniture", f"filler-{at}", f"Filler Chair {at}", "A plain chair for the planet.")
    for at in range(120)
]


def corpus_of(payloads, tables=()):
    source = retrieval._Source(
        "test",
        payloads,
        list(tables),
        {},
        names={payload["id"]: payload["name"] for payload in payloads},
    )
    return retrieval._build_corpus(source, "eng")


def luca_fruits():
    return Table(
        "luca-fruits",
        {
            "title": named("Luca Fruits"),
            "intro": named("Luca Fruits restyle part of your planet."),
            "sections": [
                {
                    "id": "fruits",
                    "columns": [
                        {"key": "fruit", "label": named("Luca Fruit")},
                        {"key": "effect", "label": named("Effect")},
                    ],
                    "rows": [
                        {"fruit": named("Hexia Meadows"), "effect": named("Grass Color")},
                        {"fruit": named("Starlined Meadows"), "effect": named("Grass Pattern")},
                    ],
                }
            ],
        },
        datetime.now(UTC),
    )


def test_aliases_stand_for_the_word_asked():
    asked = retrieval._asked("What quest is the meteorite for?")
    assert asked["memo"] == ("quest", retrieval.ALIAS_FACTOR)
    assert asked["meteorite"] == ("meteorite", 1.0)
    assert "galaxy" in retrieval._asked("Which planet do you recommend")
    assert "galaxy" not in retrieval._asked("How big can my planet get")


def test_filler_words_are_not_searched():
    assert retrieval.tokens("that everyone always wants it") == []


def test_misspelled_words_reach_longer_titles():
    corpus = corpus_of(
        [
            *FILLER,
            entry("forage", "meteorite-ore", "Meteorite Ore", "Dug out of dirt mounds."),
            entry("neighbor", "tika", "Tika", "An agriculture student."),
        ]
    )
    assert "meteorite" in retrieval._near(corpus, "metior")
    assert "tika" in retrieval._near(corpus, "tikka")
    top = retrieval.search(corpus, "how do i get metior ores")[0][0]
    assert top.path == "/gallery/meteorite-ore"


def test_a_phrase_from_the_question_lifts_the_row_that_holds_it():
    dyed = [
        entry("clothing", f"dyed-{at}", f"Dyed Shirt {at}", "Change its color at the dye shop.")
        for at in range(60)
    ]
    corpus = corpus_of(
        [
            *FILLER,
            *dyed,
            entry("clothing", "dewy-grass-farming-garb", "Dewy Grass Farming Garb"),
            entry("guide", "change-hair", "How to Change Hair Color", notes=named("Hair color.")),
        ],
        [luca_fruits()],
    )
    top = retrieval.search(corpus, "How can i change grass color")[0][0]
    assert top.title == "Luca Fruits: Hexia Meadows"
    assert retrieval._pairs("How can i change grass color") == ["change grass", "grass color"]


def test_a_phrase_found_almost_everywhere_earns_nothing():
    corpus = corpus_of(FILLER)
    in_order = retrieval.search(corpus, "plain chair")[0][1]
    reversed_order = retrieval.search(corpus, "chair plain")[0][1]
    assert in_order == reversed_order


def test_neighbors_name_the_islet_where_you_meet_them():
    tika = entry("neighbor", "tika", "Tika", "An agriculture student.")
    islet = entry(
        "islet",
        "fruit-laden-islet",
        "Fruit-Laden Islet",
        type="encounter",
        neighbor={"id": tika["id"], "kind": "neighbor"},
    )
    corpus = corpus_of([*FILLER, tika, islet])
    chunk = next(chunk for chunk in corpus.chunks if chunk.path == "/neighbors/tika")
    assert "meetOnStarseaIslet: Fruit-Laden Islet" in chunk.text


def test_renamed_tools_answer_to_their_old_local_names():
    aliases = {tool["path"]: tool["aliases"] for tool in retrieval.TOOLS}
    assert "カレンダー" in aliases["/calendar"]
    assert "穿搭工坊" in aliases["/tools/outfit-studio"]
    assert "Friend board" in aliases["/tools/friend-board"]


def test_guide_source_titles_leave_out_heading_ids():
    body = "\n\n".join(
        [
            "## 1. Guicang Grove {#guicang-grove}",
            "### Light the three braziers {#star-braziers}",
            "Walk up to each brazier and use the action button to light it.",
            "### Use {braces} freely",
            "Only an id at the end of a heading is left out of its title.",
        ]
    )
    guide = entry("guide", "snowspring-planet", "Snowspring Planet", notes=named(body))
    corpus = corpus_of([guide])
    titles = [chunk.title for chunk in corpus.chunks if chunk.path == "/guides/snowspring-planet"]
    assert "Snowspring Planet: Light the three braziers" in titles
    assert "Snowspring Planet: Use {braces} freely" in titles
    assert not any("{#" in title for title in titles)
