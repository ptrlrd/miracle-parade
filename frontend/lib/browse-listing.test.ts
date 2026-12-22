import { describe, expect, it } from "vitest";
import { CHUNK } from "@/app/components/browse/state";
import type { BrowseConfig, BrowseData, BrowseItem } from "@/app/components/browse/types";
import { firstListing, toCard } from "./browse-listing";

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
    description: `About ${n}`,
    art: { id: `critter.${n}`, kind: "critter" },
    catalogNo: 1000 - n,
    rarity: null,
    search: `creature ${n}`,
    facets: { type: [n % 2 ? "fish" : "bug"] },
    sort: { catalog: 1000 - n, name: `Creature ${n}` },
    fields: {},
  };
}

function data(count: number): BrowseData {
  return { config, items: Array.from({ length: count }, (_, n) => item(n)) };
}

describe("firstListing", () => {
  it("sends only the first page in the default order, without the search fields", () => {
    const listing = firstListing(data(200), "en");
    expect(listing.everything).toBeNull();
    expect(listing.total).toBe(200);
    expect(listing.cards).toHaveLength(CHUNK);
    expect(listing.cards.map((card) => card.id)).toEqual(
      Array.from({ length: CHUNK }, (_, at) => `critter.${199 - at}`),
    );
    for (const card of listing.cards) {
      expect(Object.keys(card)).not.toEqual(expect.arrayContaining(["search"]));
      expect(card).not.toHaveProperty("facets");
      expect(card).not.toHaveProperty("sort");
      expect(card).not.toHaveProperty("hours");
    }
  });

  it("matches the counts of the full list in the default state", () => {
    const all = data(200);
    const listing = firstListing(all, "en");
    expect(listing.counts).toEqual({ type: { fish: 100, bug: 100 } });
  });

  it("sends a small list whole and skips the cards", () => {
    const listing = firstListing(data(CHUNK), "en");
    expect(listing.everything).toHaveLength(CHUNK);
    expect(listing.cards).toEqual([]);
    expect(listing.total).toBe(CHUNK);
  });
});

describe("toCard", () => {
  it("keeps what a card shows and drops the filter fields", () => {
    expect(Object.keys(toCard(item(1))).sort()).toEqual(
      ["art", "catalogNo", "description", "fields", "href", "id", "kind", "name", "rarity", "slug"].sort(),
    );
  });
});

import { pageCount, pageHref, pageWindow, slicePage, toTile } from "./browse-listing";

describe("numbered pages", () => {
  it("counts pages and builds addresses", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(60)).toBe(1);
    expect(pageCount(936)).toBe(16);
    expect(pageHref("furniture", 1)).toBe("/furniture");
    expect(pageHref("furniture", 3)).toBe("/furniture/page/3");
  });

  it("links every page when there are few and thins out when there are many", () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    const many = pageWindow(1, 40);
    expect(many).toContain(null);
    expect(many).toContain(40);
    expect(many).toContain(10);
    expect(many.length).toBeLessThan(20);
  });
});

describe("tiles on numbered pages", () => {
  it("keeps only what the tile draws and drops the description and the other fields", () => {
    const wide: BrowseConfig = { ...config, plate: [{ left: ["a", "b"], right: "c" }] };
    const card = {
      ...toCard(item(1)),
      fields: { a: { type: "none" as const }, c: { type: "none" as const }, z: { type: "none" as const } },
    };
    const tile = toTile(card, wide);
    expect(Object.keys(tile.fields).sort()).toEqual(["a", "c"]);
    expect(tile.description).toBe("");
    expect(tile.name).toBe(card.name);
    expect(tile.href).toBe(card.href);
  });
});

describe("numbered pages and variants", () => {
  it("leaves variant entries out of every page and the page count", () => {
    const base = data(70);
    const withSkins: BrowseData = {
      ...base,
      items: [...base.items, ...Array.from({ length: 5 }, (_, n) => ({ ...item(900 + n), variant: true }))],
    };
    const first = firstListing(withSkins, "en");
    expect(first.total).toBe(70);
    const second = slicePage(withSkins, "en", 2);
    expect(second.pages).toBe(2);
    expect(second.cards).toHaveLength(10);
    const listed = [...first.cards, ...second.cards].map((card) => card.id);
    expect(listed.some((id) => Number(id.split(".")[1]) >= 900)).toBe(false);
  });
});

describe("numbered page contents", () => {
  it("continues the default order exactly where the first page ends", () => {
    const all = data(150);
    const first = firstListing(all, "en").cards.map((card) => card.id);
    const second = slicePage(all, "en", 2);
    const third = slicePage(all, "en", 3);
    expect(second.pages).toBe(3);
    expect(second.cards).toHaveLength(CHUNK);
    expect(third.cards).toHaveLength(30);
    expect([...first, ...second.cards.map((card) => card.id), ...third.cards.map((card) => card.id)]).toEqual(
      Array.from({ length: 150 }, (_, at) => `critter.${149 - at}`),
    );
  });

  it("gives the same card fields as the first page so the cards look alike", () => {
    const all = data(150);
    const [shown] = firstListing(all, "en").cards;
    const [paged] = slicePage(all, "en", 2).cards;
    expect(Object.keys(paged).sort()).toEqual(Object.keys(shown).sort());
  });
});
