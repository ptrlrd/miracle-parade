import { describe, expect, it } from "vitest";
import {
  applyState,
  clearFilters,
  defaultState,
  isDefaultQuery,
  nextSortForField,
  offeredFoundChoices,
  offeredOptions,
  outAtHour,
  parseHour,
  parseState,
  pickFacet,
  resolveHour,
  secondaryFilterCount,
  serializeState,
  setHour,
  switchSide,
  toggleFacet,
  toggleFound,
} from "./state";
import type { BrowseConfig, BrowseItem, BrowseState } from "./types";

const config: BrowseConfig = {
  segment: "gallery",
  noun: "entries",
  searchPlaceholder: "",
  primary: ["type"],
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
      hour: null,
      sort: "name",
      view: "list",
      grouped: false,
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

describe("default query", () => {
  it("ignores the view and nothing else", () => {
    const base = defaultState(config);
    expect(isDefaultQuery(base, config)).toBe(true);
    expect(isDefaultQuery({ ...base, view: "list" }, config)).toBe(true);
    expect(isDefaultQuery({ ...base, q: " " }, config)).toBe(true);
    expect(isDefaultQuery({ ...base, q: "ko" }, config)).toBe(false);
    expect(isDefaultQuery({ ...base, sort: "name" }, config)).toBe(false);
    expect(isDefaultQuery({ ...base, found: "yes" }, config)).toBe(false);
    expect(isDefaultQuery({ ...base, hour: 3 }, config)).toBe(false);
    expect(isDefaultQuery({ ...base, facets: { type: ["fish"] } }, config)).toBe(false);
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
    expect(result.counts.found).toEqual({ yes: 1, no: 1, notThree: 1, radiant: 0, notRadiant: 1 });
    expect(result.counts.type).toEqual({ fish: 1, bug: 1 });
  });

  it("keeps found entries that are below 3 stars or have none set", () => {
    const levels: Record<string, number> = { "x.Koi": 3, "x.Moth": 1 };
    const starLevel = (id: string) => levels[id] ?? 0;
    const state = toggleFound(defaultState(config), "notThree");
    expect(state.found).toBe("notThree");
    const result = applyState(items, state, config, "en", isFound, null, starLevel);
    expect(result.items.map((i) => i.name)).toEqual(["Moth"]);
    expect(result.counts.found).toEqual({ yes: 2, no: 2, notThree: 1, radiant: 0, notRadiant: 2 });
    expect(applyState(items, state, config, "en", isFound).items.map((i) => i.name)).toEqual(["Koi", "Moth"]);
  });

  it("round-trips through the address and is read back", () => {
    const state = toggleFound(defaultState(config), "notThree");
    expect(serializeState(state, config)).toBe("found=notThree");
    expect(parseState("found=notThree", config).found).toBe("notThree");
    expect(parseState("found=whatever", config).found).toBe("all");
    expect(clearFilters(state).found).toBe("all");
  });

  it("splits found creatures into Radiant and not Radiant yet, whatever their stars", () => {
    const crop = { ...item(4, "Radish", "crop", ["winter"], 20), kind: "crop" as const };
    const pool = [...items, crop];
    const found = (id: string) => isFound(id) || id === crop.id;
    const radiant = (id: string) => id === "x.Koi" || id === "x.Angler";
    const run = (choice: "radiant" | "notRadiant") =>
      applyState(pool, toggleFound(defaultState(config), choice), config, "en", found, null, () => 3, radiant);
    expect(run("radiant").items.map((i) => i.name)).toEqual(["Koi"]);
    expect(run("notRadiant").items.map((i) => i.name)).toEqual(["Moth"]);
    expect(run("radiant").counts.found).toEqual({ yes: 3, no: 2, notThree: 0, radiant: 1, notRadiant: 1 });
    expect(run("notRadiant").counts.type).toEqual({ fish: 0, bug: 1 });
  });

  it("keeps the Radiant choices in the address, toggles them off and clears them", () => {
    for (const choice of ["radiant", "notRadiant"] as const) {
      const state = parseState(`found=${choice}`, config);
      expect(state.found).toBe(choice);
      expect(serializeState(state, config)).toBe(`found=${choice}`);
      expect(toggleFound(state, choice).found).toBe("all");
      expect(clearFilters(state).found).toBe("all");
    }
  });

  it("offers the star and Radiant choices only for creatures, or when already picked", () => {
    expect(offeredFoundChoices(true, "all")).toEqual(["yes", "no", "notThree", "radiant", "notRadiant"]);
    expect(offeredFoundChoices(false, "all")).toEqual(["yes", "no"]);
    expect(offeredFoundChoices(false, "notRadiant")).toEqual(["yes", "no", "notRadiant"]);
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

describe("filters behind More filters", () => {
  it("counts picks outside the primary facets, including the hour", () => {
    let state = toggleFacet(defaultState(config), "type", "fish");
    expect(secondaryFilterCount(state, config)).toBe(0);
    state = toggleFacet(state, "season", "winter");
    state = toggleFound(state, "yes");
    expect(secondaryFilterCount(state, config)).toBe(1);
    expect(secondaryFilterCount(setHour(state, 6), config)).toBe(2);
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

describe("browse hour filter", () => {
  const timed: BrowseConfig = { ...config, hourFilter: true };
  const night = { ...item(4, "Snakehead", "fish", ["winter"], 700), hours: [[18, 6]] as [number, number][] };
  const morning = { ...item(5, "Skipper", "bug", ["spring"], 60), hours: [[6, 12]] as [number, number][] };
  const split = {
    ...item(6, "Owl", "bug", ["winter"], 300),
    hours: [
      [4, 7],
      [20, 23],
    ] as [number, number][],
  };
  const pool = [...items, night, morning, split];
  const at = (hour: BrowseState["hour"], clockHour: number | null = null, base = defaultState(timed)) =>
    applyState(pool, setHour(base, hour), timed, "en", undefined, clockHour).items.map((i) => i.name);

  it("reads only whole hours of the day and the live clock keyword", () => {
    expect(parseHour("0")).toBe(0);
    expect(parseHour("23")).toBe(23);
    expect(parseHour("now")).toBe("now");
    for (const raw of [null, "", "24", "-1", "1.5", "noon", "007"]) expect(parseHour(raw)).toBeNull();
  });

  it("treats a range that wraps past midnight as one night", () => {
    expect(outAtHour(night, 12)).toBe(false);
    expect(outAtHour(night, 18)).toBe(true);
    expect(outAtHour(night, 23)).toBe(true);
    expect(outAtHour(night, 0)).toBe(true);
    expect(outAtHour(night, 5)).toBe(true);
    expect(outAtHour(night, 6)).toBe(false);
  });

  it("keeps entries with no hours under every hour", () => {
    for (let hour = 0; hour < 24; hour += 1) {
      expect(outAtHour({}, hour)).toBe(true);
      expect(outAtHour({ hours: [] }, hour)).toBe(true);
      expect(at(hour)).toEqual(expect.arrayContaining(["Koi", "Angler", "Moth", "Beetle"]));
    }
  });

  it("hides timed entries outside their hours", () => {
    expect(at(null)).toHaveLength(7);
    expect(at(12)).toEqual(["Koi", "Angler", "Moth", "Beetle"]);
    expect(at(22)).toEqual(["Koi", "Angler", "Moth", "Beetle", "Snakehead", "Owl"]);
    expect(at(6)).toEqual(["Koi", "Angler", "Moth", "Beetle", "Skipper", "Owl"]);
  });

  it("follows the clock it is given and shows everything until the clock is known", () => {
    expect(resolveHour("now", 9)).toBe(9);
    expect(resolveHour("now", null)).toBeNull();
    expect(resolveHour(3, 9)).toBe(3);
    expect(at("now", 9)).toEqual(["Koi", "Angler", "Moth", "Beetle", "Skipper"]);
    expect(at("now")).toHaveLength(7);
  });

  it("works together with facets, search and their counts", () => {
    const fish = toggleFacet(defaultState(timed), "type", "fish");
    expect(at(12, null, fish)).toEqual(["Koi", "Angler"]);
    expect(at(20, null, fish)).toEqual(["Koi", "Angler", "Snakehead"]);
    expect(at(20, null, { ...defaultState(timed), q: "owl" })).toEqual(["Owl"]);
    const { counts } = applyState(pool, setHour(fish, 12), timed);
    expect(counts.type).toEqual({ fish: 2, bug: 2 });
    expect(counts.season).toEqual({ spring: 1, winter: 2 });
  });

  it("round-trips through the query string and clears with the other filters", () => {
    const state = parseState("type=fish&hour=18&sort=name", timed);
    expect(state.hour).toBe(18);
    expect(serializeState(state, timed)).toBe("type=fish&hour=18&sort=name");
    expect(serializeState(parseState("hour=now", timed), timed)).toBe("hour=now");
    expect(serializeState(parseState("hour=0", timed), timed)).toBe("hour=0");
    expect(parseState("hour=31", timed).hour).toBeNull();
    expect(clearFilters(state).hour).toBeNull();
  });

  it("ignores the hour on directories with no timed entries", () => {
    expect(parseState("hour=18", config).hour).toBeNull();
    expect(serializeState(setHour(defaultState(config), 18), config)).toBe("");
    expect(applyState(pool, setHour(defaultState(config), 12), config).items).toHaveLength(7);
  });
});

describe("offered facet options", () => {
  const many = Array.from({ length: 12 }, (_, at) => ({ value: `v${at}`, label: `V${at}` }));
  const counts = Object.fromEntries(many.map((option, at) => [option.value, at < 3 ? at + 1 : 0]));

  it("drops long-list options that match nothing right now", () => {
    expect(offeredOptions(many, counts, []).map((option) => option.value)).toEqual(["v0", "v1", "v2"].filter((v) => counts[v] > 0));
  });

  it("keeps a picked option even when it matches nothing", () => {
    expect(offeredOptions(many, counts, ["v9"]).map((option) => option.value)).toContain("v9");
  });

  it("leaves short lists alone so their chips do not jump", () => {
    const short = many.slice(0, 4);
    expect(offeredOptions(short, { v0: 0, v1: 0, v2: 0, v3: 0 }, [])).toHaveLength(4);
  });
});

describe("picking one value of a facet", () => {
  it("replaces what the facet held and leaves the others alone", () => {
    const state = toggleFacet(toggleFacet(defaultState(config), "type", "fish"), "season", "spring");
    const next = pickFacet(state, "type", "bug");
    expect(next.facets).toEqual({ type: ["bug"], season: ["spring"] });
    expect(state.facets.type).toEqual(["fish"]);
  });
});

describe("typing a name without its spaces, hyphens or apostrophes", () => {
  const dishes = [
    item(0, "Veggie Stir-Fry", "dish", [], null),
    item(1, "Granny's Veggie Fried Rice", "dish", [], null),
    item(2, "Mosquitofish", "fish", [], null),
    item(3, "Channel Catfish", "fish", [], null),
  ];
  const found = (q: string) =>
    applyState(dishes, { ...defaultState(config), q }, config).items.map((each) => each.name);

  it("finds the same entries as typing them exactly", () => {
    expect(found("stirfry")).toEqual(["Veggie Stir-Fry"]);
    expect(found("grannys")).toEqual(["Granny's Veggie Fried Rice"]);
    expect(found("mosquito fish")).toEqual(["Mosquitofish"]);
    expect(found("cat fish")).toEqual(["Channel Catfish"]);
    expect(found("rice veggie")).toEqual(["Granny's Veggie Fried Rice"]);
  });

  it("keeps the old matching and ignores very short queries", () => {
    expect(found("veggie")).toEqual(["Veggie Stir-Fry", "Granny's Veggie Fried Rice"]);
    expect(found("zz")).toEqual([]);
  });
});


describe("switching between cooking and crafting", () => {
  const pool: { facets: Record<string, string[]> }[] = [
    { facets: { type: ["cooking"], material: ["wheat"] } },
    { facets: { type: ["cooking"], material: ["egg"] } },
    { facets: { type: ["crafting"], material: ["wood"], set: ["cozy"] } },
  ];
  const start = { ...parseState("", { facets: [], sorts: [{ key: "a" }], bar: undefined } as unknown as BrowseConfig) };

  it("sets the type at once, even with nothing filtered before", () => {
    expect(switchSide(start, "type", "crafting", pool).facets).toEqual({ type: ["crafting"] });
  });

  it("drops ingredients that make no sense on the other side and keeps the ones that do", () => {
    const filtered = { ...start, facets: { type: ["cooking"], material: ["wheat", "wood"] } };
    expect(switchSide(filtered, "type", "crafting", pool).facets).toEqual({
      type: ["crafting"],
      material: ["wood"],
    });
    expect(switchSide({ ...start, facets: { material: ["wheat"] } }, "type", "crafting", pool).facets).toEqual({
      type: ["crafting"],
    });
  });

  it("still sets the type while the full list is not loaded", () => {
    const filtered = { ...start, facets: { material: ["wheat"] } };
    expect(switchSide(filtered, "type", "crafting", null).facets).toEqual({
      type: ["crafting"],
      material: ["wheat"],
    });
  });
});
