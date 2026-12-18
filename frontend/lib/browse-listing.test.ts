import { describe, expect, it } from "vitest";
import { applyState, CHUNK, defaultState } from "@/app/components/browse/state";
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
    expect(listing.cards[0].id).toBe("critter.199");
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
    expect(listing.counts).toEqual(applyState(all.items, defaultState(config), config, "en").counts);
    expect(listing.counts.type).toEqual({ fish: 100, bug: 100 });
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
