import { describe, expect, it } from "vitest";
import {
  applyState,
  clearFilters,
  defaultState,
  nextSortForField,
  parseState,
  serializeState,
  toggleFacet,
  toggleFound,
} from "./state";
import type { BrowseConfig, BrowseItem } from "./types";

const config: BrowseConfig = {
  segment: "gallery",
  noun: "entries",
  searchPlaceholder: "",
  facets: [
    {
      key: "type",
      label: "Type",
      options: [
        { value: "fish", label: "Fish" },
        { value: "bug", label: "Bug" },
      ],
    },
    {
      key: "season",
      label: "Season",
      options: [
        { value: "spring", label: "Spring" },
        { value: "winter", label: "Winter" },
      ],
    },
  ],
  sorts: [
    { key: "catalog", label: "Catalogue number", field: "catalog", dir: "asc" },
    { key: "name", label: "Name", field: "name", dir: "asc" },
    { key: "name-desc", label: "Name Z to A", field: "name", dir: "desc" },
    { key: "rarity-desc", label: "Rarity high", field: "rarity", dir: "desc" },
    { key: "rarity-asc", label: "Rarity low", field: "rarity", dir: "asc" },
    { key: "price-desc", label: "Price high", field: "price", dir: "desc" },
    { key: "price-asc", label: "Price low", field: "price", dir: "asc" },
  ],
  labels: {},
  layout: "plates",
  plate: [],
  preview: { tags: [], facts: [] },
  columns: [],
};

function item(
  index: number,
  name: string,
  type: string,
  seasons: string[],
  price: number | null,
  rarity: number | null = null,
): BrowseItem {
  return {
    id: `x.${name}`,
    kind: "critter",
    slug: name,
    href: `/gallery/${name}`,
    name,
    description: "",
    art: { id: `x.${name}`, kind: "critter" },
    catalogNo: index + 1,
    search: name.toLowerCase(),
    facets: { type: [type], season: seasons },
    sort: { catalog: index + 1, name, price, rarity },
    fields: {},
  };
}

const items = [
  item(0, "Koi", "fish", ["spring", "winter"], 450, 3),
  item(1, "Angler", "fish", ["winter"], null, 5),
  item(2, "Moth", "bug", ["spring"], 80, null),
  item(3, "Beetle", "bug", ["winter"], 900, 1),
];

const names = (state = defaultState(config)) =>
  applyState(items, state, config).items.map((i) => i.name);

describe("browse URL state", () => {
  it("round-trips through the query string", () => {
    const state = parseState(
      "?q=ko&type=fish&type=bug&season=winter&found=no&sort=name&view=list",
      config,
    );
    expect(state).toEqual({
      q: "ko",
      facets: { type: ["fish", "bug"], season: ["winter"] },
      found: "no",
      sort: "name",
      view: "list",
    });
    expect(serializeState(state, config)).toBe(
      "q=ko&type=fish&type=bug&season=winter&found=no&sort=name&view=list",
    );
  });

  it("leaves defaults out and ignores unknown keys and values", () => {
    expect(serializeState(defaultState(config), config)).toBe("");
    const state = parseState("type=dragon&sort=nope&view=cards&found=maybe&utm=1", config);
    expect(state).toEqual(defaultState(config));
    expect(parseState("sort=default", config).sort).toBe("catalog");
  });

  it("keeps every real sort in the URL except the default one", () => {
    for (const { key } of config.sorts) {
      const query = serializeState({ ...defaultState(config), sort: key }, config);
      expect(query).toBe(key === "catalog" ? "" : `sort=${key}`);
      expect(parseState(query, config).sort).toBe(key);
    }
  });
});

describe("browse filtering", () => {
  it("matches any value inside a facet and all facets together", () => {
    let state = toggleFacet(defaultState(config), "type", "fish");
    expect(names(state)).toEqual(["Koi", "Angler"]);
    state = toggleFacet(state, "type", "bug");
    expect(names(state)).toEqual(["Koi", "Angler", "Moth", "Beetle"]);
    state = toggleFacet(state, "season", "spring");
    expect(names(state)).toEqual(["Koi", "Moth"]);
    expect(names(clearFilters(state))).toHaveLength(4);
  });

  it("counts each option with the other facets applied", () => {
    const state = toggleFacet(defaultState(config), "type", "fish");
    const { counts } = applyState(items, state, config);
    expect(counts.type).toEqual({ fish: 2, bug: 2 });
    expect(counts.season).toEqual({ spring: 1, winter: 2 });
  });

  it("filters by every word of the text query", () => {
    expect(names({ ...defaultState(config), q: "  BEE " })).toEqual(["Beetle"]);
    expect(names({ ...defaultState(config), q: "bee koi" })).toEqual([]);
  });
});

describe("found filter", () => {
  const isFound = (id: string) => id === "x.Koi" || id === "x.Moth";

  it("keeps only found or only not-found entries", () => {
    const yes = toggleFound(defaultState(config), "yes");
    expect(applyState(items, yes, config, "en", isFound).items.map((i) => i.name)).toEqual([
      "Koi",
      "Moth",
    ]);
    const no = toggleFound(yes, "no");
    expect(no.found).toBe("no");
    expect(applyState(items, no, config, "en", isFound).items.map((i) => i.name)).toEqual([
      "Angler",
      "Beetle",
    ]);
    expect(toggleFound(no, "no").found).toBe("all");
  });

  it("combines with facets and counts both sides", () => {
    let state = toggleFacet(defaultState(config), "type", "fish");
    state = toggleFound(state, "yes");
    const result = applyState(items, state, config, "en", isFound);
    expect(result.items.map((i) => i.name)).toEqual(["Koi"]);
    expect(result.counts.found).toEqual({ yes: 1, no: 1 });
    expect(result.counts.type).toEqual({ fish: 1, bug: 1 });
  });

  it("is not applied while the marks are unknown, and clears with the rest", () => {
    const state = toggleFound(defaultState(config), "yes");
    const result = applyState(items, state, config);
    expect(result.items).toHaveLength(4);
    expect(result.counts.found).toBeUndefined();
    expect(clearFilters(state).found).toBe("all");
    expect(serializeState(state, config)).toBe("found=yes");
  });
});

describe("browse sorting", () => {
  it("defaults to catalogue order", () => {
    expect(names()).toEqual(["Koi", "Angler", "Moth", "Beetle"]);
    expect(names({ ...defaultState(config), sort: "name-desc" })).toEqual([
      "Moth",
      "Koi",
      "Beetle",
      "Angler",
    ]);
  });

  it("sorts by rarity with unknown rarity last", () => {
    expect(names({ ...defaultState(config), sort: "rarity-desc" })).toEqual([
      "Angler",
      "Koi",
      "Beetle",
      "Moth",
    ]);
    expect(names({ ...defaultState(config), sort: "rarity-asc" })).toEqual([
      "Beetle",
      "Koi",
      "Angler",
      "Moth",
    ]);
  });

  it("sorts by name and keeps unknown values last in both directions", () => {
    expect(names({ ...defaultState(config), sort: "name" })).toEqual([
      "Angler",
      "Beetle",
      "Koi",
      "Moth",
    ]);
    expect(names({ ...defaultState(config), sort: "price-desc" })).toEqual([
      "Beetle",
      "Koi",
      "Moth",
      "Angler",
    ]);
    expect(names({ ...defaultState(config), sort: "price-asc" })).toEqual([
      "Moth",
      "Koi",
      "Beetle",
      "Angler",
    ]);
  });

  it("cycles a column header between ascending and descending", () => {
    expect(nextSortForField(config, "catalog", "price")).toBe("price-asc");
    expect(nextSortForField(config, "name", "name")).toBe("name-desc");
    expect(nextSortForField(config, "price-asc", "catalog")).toBe("catalog");
    expect(nextSortForField(config, "price-asc", "price")).toBe("price-desc");
    expect(nextSortForField(config, "price-desc", "price")).toBe("price-asc");
    expect(nextSortForField(config, "catalog", "nope")).toBeNull();
  });
});
