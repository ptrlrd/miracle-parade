import { describe, expect, it } from "vitest";
import { canShowMore, listPhase, listView, needsFullList, nextShownCount } from "./browse-view";
import { defaultState, parseState } from "./state";
import type { BrowseConfig, BrowseItem, BrowseListing } from "./types";

const config: BrowseConfig = {
  segment: "gallery",
  noun: "creatures",
  searchPlaceholder: "Search",
  facets: [
    {
      key: "type",
      label: "Type",
      options: [
        { value: "fish", label: "Fish" },
        { value: "bug", label: "Bug" },
      ],
    },
  ],
  primary: ["type"],
  sorts: [
    { key: "catalog", label: "Catalog", field: "catalog", dir: "asc" },
    { key: "name", label: "Name", field: "name", dir: "asc" },
  ],
  labels: {},
  layout: "plates",
  plate: [],
  preview: { tags: [], facts: [] },
  columns: [],
};

function item(n: number): BrowseItem {
  return {
    id: `critter.${n}`,
    kind: "critter",
    slug: `c${n}`,
    href: `/gallery/c${n}`,
    name: `Creature ${n}`,
    description: "",
    art: { id: `critter.${n}`, kind: "critter" },
    catalogNo: n,
    rarity: null,
    search: `creature ${n}`,
    facets: { type: [n % 2 ? "fish" : "bug"] },
    sort: { catalog: n, name: `Creature ${n}` },
    fields: {},
  };
}

const ALL = Array.from({ length: 100 }, (_, n) => item(n + 1));

const slim: BrowseListing = {
  config,
  total: 100,
  cards: ALL.slice(0, 60),
  counts: { type: { fish: 50, bug: 50 } },
  everything: null,
};

const whole: BrowseListing = { ...slim, cards: [], everything: ALL };

describe("needsFullList", () => {
  it("is false for the default query and true for any other", () => {
    expect(needsFullList(slim, defaultState(config), config, false)).toBe(false);
    expect(needsFullList(slim, parseState("q=creature+7", config), config, false)).toBe(true);
    expect(needsFullList(slim, parseState("type=fish", config), config, false)).toBe(true);
    expect(needsFullList(slim, parseState("sort=name", config), config, false)).toBe(true);
    expect(needsFullList(slim, parseState("view=list", config), config, false)).toBe(false);
  });

  it("is true for a tracker even on the default query", () => {
    expect(needsFullList(slim, defaultState(config), config, true)).toBe(true);
  });

  it("is never needed when the page already carries the whole list", () => {
    expect(needsFullList(whole, parseState("q=creature+7", config), config, true)).toBe(false);
  });
});

describe("listView", () => {
  it("shows the first page and the server counts until the full list arrives", () => {
    const view = listView(slim, null, parseState("type=fish", config), config, "en");
    expect(view.items).toBe(slim.cards);
    expect(view.matches).toBe(100);
    expect(view.counts).toBe(slim.counts);
  });

  it("applies the state to the full list once it is there", () => {
    const view = listView(slim, ALL, parseState("type=fish&sort=name", config), config, "en");
    expect(view.total).toBe(100);
    expect(view.matches).toBe(50);
    expect(view.items.every((card) => Number(card.slug.slice(1)) % 2 === 1)).toBe(true);
    expect(view.items.slice(0, 3).map((card) => card.name)).toEqual(["Creature 1", "Creature 3", "Creature 5"]);
  });

  it("counts variants only when they are searched for, never in the total", () => {
    const withVariant = [...ALL, { ...ALL[0], id: "critter.900", slug: "c900", name: "Skin 900", search: "skin 900", variant: true }];
    const plain = listView(slim, withVariant, defaultState(config), config, "en");
    expect(plain.total).toBe(100);
    expect(plain.matches).toBe(100);
    const named = listView(slim, withVariant, parseState("q=skin+900", config), config, "en");
    expect(named.items.map((card) => card.id)).toEqual(["critter.900"]);
    expect(named.total).toBe(100);
  });

  it("searches the full list, not only the first page", () => {
    const view = listView(slim, ALL, parseState("q=creature+99", config), config, "en");
    expect(view.items.map((card) => card.id)).toEqual(["critter.99"]);
  });

  it("applies the Found filter for a tracker once the index is there", () => {
    const marked = new Set(["critter.1", "critter.2", "critter.80"]);
    const isFound = (id: string) => marked.has(id);
    const yes = listView(slim, ALL, parseState("found=yes", config), config, "en", isFound);
    expect(yes.items.map((card) => card.id)).toEqual(["critter.1", "critter.2", "critter.80"]);
    const no = listView(slim, ALL, parseState("found=no", config), config, "en", isFound);
    expect(no.matches).toBe(97);
    expect(no.counts.found).toEqual({ yes: 3, no: 97, notThree: 3, radiant: 0, notRadiant: 3 });
  });

  it("uses a small list straight from the page", () => {
    const view = listView(whole, null, parseState("q=creature+5", config), config, "en");
    expect(view.items.map((card) => card.id)).toEqual(ALL.filter((entry) => String(entry.catalogNo).includes("5")).map((entry) => entry.id));
    expect(view.matches).toBe(19);
  });
});

describe("listPhase", () => {
  it("waits while the index loads and fails when it does not arrive", () => {
    expect(listPhase(true, null, false)).toBe("waiting");
    expect(listPhase(true, null, true)).toBe("failed");
  });

  it("is ready when nothing more is needed or the list is there", () => {
    expect(listPhase(false, null, false)).toBe("ready");
    expect(listPhase(false, null, true)).toBe("ready");
    expect(listPhase(true, ALL, false)).toBe("ready");
    expect(listPhase(true, ALL, true)).toBe("ready");
  });
});

describe("canShowMore", () => {
  it("offers more only while there is more and the list has not failed", () => {
    expect(canShowMore("ready", true)).toBe(true);
    expect(canShowMore("waiting", true)).toBe(true);
    expect(canShowMore("failed", true)).toBe(false);
    expect(canShowMore("ready", false)).toBe(false);
    expect(canShowMore("failed", false)).toBe(false);
  });
});

describe("nextShownCount", () => {
  it("grows by one page, but waits for the list instead of growing past what it has", () => {
    expect(nextShownCount(true, 60, 771)).toBe(120);
    expect(nextShownCount(false, 60, 60)).toBe(120);
    expect(nextShownCount(false, 120, 60)).toBeNull();
  });
});
