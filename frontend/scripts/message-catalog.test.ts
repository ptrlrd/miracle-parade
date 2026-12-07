import { describe, expect, it } from "vitest";
import {
  catalogProblems,
  flatten,
  mergeTranslated,
  messageProblems,
  messageShape,
  missingEntries,
} from "./message-catalog.mjs";

const english = {
  home: {
    title: "Welcome",
    stat: "{count, plural, one {<n>#</n> article} other {<n>#</n> articles}}",
    by: "{who, select, she {Her list} he {His list} other {Their list}}",
    lead: "Read <link>the <b>guide</b></link> to {name}.",
  },
  nav: { home: "Home" },
};

describe("message shape", () => {
  it("reads placeholders, plural and select branches and nested tags", () => {
    const stat = messageShape(english.home.stat);
    expect(stat.args).toEqual({ count: "plural" });
    expect([...stat.branches.count]).toEqual(["one", "other"]);
    expect([...stat.tags]).toEqual(["n"]);
    const lead = messageShape(english.home.lead);
    expect(lead.args).toEqual({ name: "value" });
    expect([...lead.tags].sort()).toEqual(["b", "link"]);
    expect(lead.errors).toEqual([]);
    expect(messageShape("{when, date, medium} at {price, number, ::currency/USD}").args).toEqual({
      when: "date",
      price: "number",
    });
  });

  it("reports broken syntax", () => {
    expect(messageShape("Hello {name").errors).not.toEqual([]);
    expect(messageShape("Hello name}").errors).not.toEqual([]);
    expect(messageShape("<link>open").errors).not.toEqual([]);
    expect(messageShape("<b><i>crossed</b></i>").errors).not.toEqual([]);
    expect(messageShape("{count, plural, one {# day}}").errors).not.toEqual([]);
    expect(messageShape("{count, plural, uno {# día} other {# días}}").errors).not.toEqual([]);
    expect(messageShape("Tom's {name} and '{literal}'").errors).toEqual([]);
  });
});

describe("comparing a translation with English", () => {
  it("accepts other plural categories and a plain count", () => {
    expect(
      messageProblems(
        english.home.stat,
        "{count, plural, one {<n>#</n> статья} few {<n>#</n> статьи} many {<n>#</n> статей} other {<n>#</n> статьи}}",
      ),
    ).toEqual([]);
    expect(messageProblems(english.home.stat, "{count, plural, other {<n>#</n>件の記事}}")).toEqual([]);
    expect(messageProblems("{count, plural, one {# page} other {# pages}}", "{count}ページ")).toEqual([]);
  });

  it("refuses lost, renamed or added placeholders and tags", () => {
    expect(messageProblems(english.home.lead, "Lisez <link>le guide</link> de {name}.")).not.toEqual([]);
    expect(messageProblems(english.home.lead, "Lisez <link>le <b>guide</b></link>.")).not.toEqual([]);
    expect(messageProblems(english.home.lead, "Lisez <lien>le <b>guide</b></lien> de {nom}.")).toHaveLength(2);
    expect(messageProblems(english.nav.home, "Accueil {count}")).not.toEqual([]);
    expect(messageProblems(english.nav.home, "  ")).toEqual(["empty text"]);
    expect(messageProblems("{name}", "{name, plural, other {#}}")).not.toEqual([]);
  });

  it("keeps the branches of a select", () => {
    expect(
      messageProblems(english.home.by, "{who, select, she {Sa liste} he {Sa liste} other {Leur liste}}"),
    ).toEqual([]);
    expect(
      messageProblems(english.home.by, "{who, select, elle {Sa liste} other {Leur liste}}"),
    ).not.toEqual([]);
  });
});

describe("catalog files", () => {
  const french = { nav: { home: "Accueil" } };

  it("lists the English text of every missing key", () => {
    expect(missingEntries(english, french)).toEqual({
      "home.title": english.home.title,
      "home.stat": english.home.stat,
      "home.by": english.home.by,
      "home.lead": english.home.lead,
    });
    expect(missingEntries(english, {})).toEqual(flatten(english));
  });

  it("names keys English lacks", () => {
    expect(catalogProblems(english, { nav: { start: "Début" } })).toEqual([
      "nav.start: English has no such key",
    ]);
  });

  it("merges translated text in English key order and keeps what is there", () => {
    const { catalog, report } = mergeTranslated(english, french, {
      "home.lead": "Lisez <link>le <b>guide</b></link> de {name}.",
      "home.title": "Bienvenue",
      "nav.home": "Maison",
    });
    expect(JSON.stringify(catalog)).toBe(
      JSON.stringify({
        home: { title: "Bienvenue", lead: "Lisez <link>le <b>guide</b></link> de {name}." },
        nav: { home: "Accueil" },
      }),
    );
    expect(report).toEqual({
      added: ["home.lead", "home.title"],
      replaced: [],
      kept: ["nav.home"],
      refused: [],
    });
  });

  it("replaces existing text only when asked", () => {
    const { catalog, report } = mergeTranslated(english, french, { "nav.home": "Maison" }, { replace: true });
    expect(catalog).toEqual({ nav: { home: "Maison" } });
    expect(report.replaced).toEqual(["nav.home"]);
  });

  it("refuses entries that differ from English and unknown keys", () => {
    const { catalog, report } = mergeTranslated(english, french, {
      "home.stat": "<n>{count}</n> articles",
      "home.lead": "Lisez le guide de {name}.",
      "home.nope": "Rien",
      "home.title": "",
    });
    expect(catalog).toEqual({ home: { stat: "<n>{count}</n> articles" }, nav: { home: "Accueil" } });
    expect(report.added).toEqual(["home.stat"]);
    expect(report.refused).toHaveLength(3);
  });
});
