import { describe, expect, it } from "vitest";
import { groupByTab } from "./browse-groups";
import {
  applyState,
  barSelection,
  defaultState,
  groupedByTab,
  isDefaultQuery,
  panelFilterCount,
  parseState,
  pickCategory,
  pickTab,
  serializeState,
} from "./state";
import type { BrowseConfig, BrowseItem } from "./types";

const tabs = [
  { value: "aquatic", label: "Aquatic Creatures" },
  { value: "land", label: "Land Creatures" },
  { value: "crops", label: "Crops" },
];

const config: BrowseConfig = {
  segment: "gallery",
  noun: "entries",
  searchPlaceholder: "",
  primary: [],
  facets: [
    {
      key: "cat",
      label: "Category",
      bar: true,
      options: [
        { value: "fauna", label: "Fauna" },
        { value: "plants", label: "Plants" },
      ],
    },
    { key: "type", label: "Tab", bar: true, options: tabs },
  ],
  sorts: [
    { key: "game", label: "Default", field: "game", dir: "asc" },
    { key: "name", label: "Name", field: "name", dir: "asc" },
    { key: "price-desc", label: "Price", field: "price", dir: "desc" },
  ],
  labels: {},
  layout: "plates",
  plate: [],
  preview: { tags: [], facts: [] },
  columns: [],
  numbered: true,
  bar: {
    categoryFacet: "cat",
    tabFacet: "type",
    categories: [
      { value: "fauna", label: "Fauna", tabs: ["aquatic", "land"] },
      { value: "plants", label: "Plants", tabs: ["crops"] },
    ],
    links: [],
    legacy: {
      fish: ["aquatic"],
      bug: ["land"],
      crop: ["crops"],
      forage: ["crops", "land"],
    },
  },
};

function entry(id: string, tab: string, game: number, price: number | null): BrowseItem {
  return {
    id,
    kind: "critter",
    slug: id,
    href: `/gallery/${id}`,
    name: id,
    description: "",
    art: { kind: "critter", name: id } as unknown as BrowseItem["art"],
    catalogNo: game % 100000,
    fields: {},
    search: id,
    facets: { cat: [tab === "crops" ? "plants" : "fauna"], type: [tab] },
    sort: { game, name: id, price },
  };
}

const items = [
  entry("c1", "crops", 200001, 5),
  entry("l1", "land", 100001, 30),
  entry("a2", "aquatic", 2, 10),
  entry("a1", "aquatic", 1, 20),
  entry("l2", "land", 100002, null),
];

describe("grouped view", () => {
  it("sorts into game order by default", () => {
    expect(applyState(items, defaultState(config), config).items.map((item) => item.id)).toEqual([
      "a1",
      "a2",
      "l1",
      "l2",
      "c1",
    ]);
  });

  it("keeps tabs together in game order under any sort", () => {
    const state = { ...defaultState(config), sort: "price-desc", grouped: true };
    const loose = applyState(items, { ...state, grouped: false }, config).items.map((item) => item.id);
    expect(loose).toEqual(["l1", "a1", "a2", "c1", "l2"]);
    const result = applyState(items, state, config).items.map((item) => item.id);
    expect(result).toEqual(["a1", "a2", "l1", "l2", "c1"]);
  });

  it("builds a heading per tab with its count", () => {
    const state = { ...defaultState(config), sort: "price-desc", grouped: true };
    const { items: shown, counts } = applyState(items, state, config);
    const groups = groupByTab(shown, config, counts) ?? [];
    expect(groups.map((group) => [group.tab, group.label, group.count, group.items.length])).toEqual([
      ["aquatic", "Aquatic Creatures", 2, 2],
      ["land", "Land Creatures", 2, 2],
      ["crops", "Crops", 1, 1],
    ]);
  });

  it("counts a tab as every match even when only part of it is on screen", () => {
    const { items: shown, counts } = applyState(items, { ...defaultState(config), grouped: true }, config);
    const groups = groupByTab(shown.slice(0, 1), config, counts) ?? [];
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ tab: "aquatic", count: 2 });
    expect(groups[0].items).toHaveLength(1);
  });

  it("does not group cards that carry no tab", () => {
    const bare = items.map((each) => ({ ...each, facets: undefined }));
    expect(groupByTab(bare as never, config, {})).toBeNull();
  });

  it("counts categories and tabs without the bar's own selection", () => {
    const state = { ...defaultState(config), facets: { type: ["land"] } };
    const { counts, items: shown } = applyState(items, state, config);
    expect(shown.map((item) => item.id)).toEqual(["l1", "l2"]);
    expect(counts.cat).toEqual({ fauna: 4, plants: 1 });
    expect(counts.type).toEqual({ aquatic: 2, land: 2, crops: 1 });
  });

  it("puts unknown tabs last", () => {
    const stray = { ...entry("z", "mystery", 1, null), facets: { cat: ["fauna"], type: ["mystery"] } };
    expect(groupedByTab([stray, ...items], config).map((item) => item.id).at(-1)).toBe("z");
  });
});

describe("Omnidex URL state", () => {
  it("round trips category, tab, sort and grouping", () => {
    const state = {
      ...defaultState(config),
      facets: { type: ["shore"], cat: ["fauna"] },
      sort: "price-desc",
      grouped: true,
    };
    const query = serializeState(state, config);
    expect(new URLSearchParams(query).get("grouped")).toBe("1");
    const back = parseState(query, config);
    expect(back.sort).toBe("price-desc");
    expect(back.grouped).toBe(true);
    expect(back.facets.cat).toEqual(["fauna"]);
  });

  it("leaves the default address bare and ignores unknown values", () => {
    expect(serializeState(defaultState(config), config)).toBe("");
    const state = parseState("grouped=yes&type=nope&cat=nope&sort=nope", config);
    expect(state.grouped).toBe(false);
    expect(state.facets).toEqual({});
    expect(state.sort).toBe("game");
  });

  it("does not offer grouping on pages without a bar", () => {
    const plain = { ...config, bar: undefined };
    expect(parseState("grouped=1", plain).grouped).toBe(false);
  });
});

describe("Omnidex bar selection", () => {
  it("picking a tab drops the category and picking a category drops the tab", () => {
    const tab = pickTab(defaultState(config), config, "land");
    expect(tab.facets).toEqual({ type: ["land"] });
    expect(barSelection(tab, config)).toEqual({ category: "fauna", tabs: ["land"] });
    const category = pickCategory(tab, config, "plants");
    expect(category.facets).toEqual({ cat: ["plants"] });
    expect(barSelection(category, config)).toEqual({ category: "plants", tabs: [] });
    expect(pickCategory(category, config, null).facets).toEqual({});
  });

  it("is not the default query once a tab or grouping is chosen, and the panel does not count it", () => {
    const tab = pickTab(defaultState(config), config, "crops");
    expect(isDefaultQuery(tab, config)).toBe(false);
    expect(isDefaultQuery({ ...defaultState(config), grouped: true }, config)).toBe(false);
    expect(isDefaultQuery(defaultState(config), config)).toBe(true);
    expect(panelFilterCount(tab, config)).toBe(0);
    expect(panelFilterCount({ ...tab, found: "yes" }, config)).toBe(1);
  });
});

describe("old type links", () => {
  it("maps each old value to the new state", () => {
    expect(parseState("type=fish", config).facets).toEqual({ type: ["aquatic"] });
    expect(parseState("type=bug", config).facets).toEqual({ type: ["land"] });
    expect(parseState("type=crop", config).facets).toEqual({ type: ["crops"] });
    expect(parseState("type=forage", config).facets).toEqual({ type: ["crops", "land"] });
    expect(parseState("type=aquatic&type=fish", config).facets).toEqual({ type: ["aquatic"] });
  });

  it("falls back to everything for unknown values and writes new params", () => {
    expect(parseState("type=nope", config).facets).toEqual({});
    expect(serializeState(parseState("type=fish", config), config)).toBe("type=aquatic");
  });
});

describe("lists grouped without a tab bar", () => {
  const plain: BrowseConfig = {
    ...config,
    segment: "npcs",
    facets: [],
    bar: undefined,
    groups: [
      { value: "planet", label: "On your planet" },
      { value: "bazaar", label: "At the Bazaar" },
    ],
  };
  const card = (id: string, tab?: string) => ({ id, ...(tab ? { tab } : {}) }) as unknown as BrowseItem;

  it("puts the items under their group's name with a count", () => {
    const groups = groupByTab([card("a", "planet"), card("b", "planet"), card("c", "bazaar")], plain, {});
    expect(groups?.map(({ label, count, items }) => [label, count, items.length])).toEqual([
      ["On your planet", 2, 2],
      ["At the Bazaar", 1, 1],
    ]);
  });

  it("falls back to one plain list when an item has no group or the list has no groups", () => {
    expect(groupByTab([card("a", "planet"), card("b")], plain, {})).toBeNull();
    expect(groupByTab([card("a", "planet")], { ...plain, groups: undefined }, {})).toBeNull();
  });
});
