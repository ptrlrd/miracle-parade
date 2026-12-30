import { describe, expect, it } from "vitest";
import { applyState, defaultState, parseState } from "@/app/components/browse/state";
import type {
  Banner,
  BannerStatus,
  Furniture,
  FurnitureSet,
  Galaxy,
  Entity,
  GalleryEntity,
  Islet,
  IsletType,
  Item,
  ItemCategory,
  Neighbor,
  SpawnRule,
} from "@/types/game-data";
import { FIXTURES } from "@/fixtures";
import { BROWSE_KINDS, entityHref, KIND_SEGMENT, listedIn } from "./entity-links";
import {
  buildBrowseData,
  DIRECTORIES,
  furnitureTypeOptions,
  furnitureTypeValue,
  galleryHours,
  type BrowseContext,
  type DirectoryDef,
} from "./browse-config";
import { toCard } from "./browse-listing";
import type { DataTable } from "./data-tables";
import { isletZones } from "./islets";
import { OMNIDEX_LEGACY_TYPES, OMNIDEX_TABS } from "./omnidex-tabs";

function critter(spawn: Partial<SpawnRule>[]): GalleryEntity {
  return {
    kind: "critter",
    spawn: spawn.map((rule) => ({ biomes: [], ...rule })),
  } as unknown as GalleryEntity;
}

describe("gallery hours", () => {
  it("lists the hours of a creature whose every spawn rule is timed", () => {
    expect(galleryHours(critter([{ hours: [[18, 6]] }]))).toEqual([[18, 6]]);
    expect(
      galleryHours(critter([{ hours: [[4, 7]] }, { hours: [[4, 7], [20, 23]] }])),
    ).toEqual([
      [4, 7],
      [20, 23],
    ]);
  });

  it("gives no hours when any spawn rule is open all day", () => {
    expect(galleryHours(critter([{ hours: [[18, 6]] }, {}]))).toBeNull();
    expect(galleryHours(critter([{ hours: [] }]))).toBeNull();
    expect(galleryHours(critter([]))).toBeNull();
  });

  it("gives no hours for crops and forage", () => {
    expect(galleryHours({ kind: "crop" } as unknown as GalleryEntity)).toBeNull();
    expect(galleryHours({ kind: "forage" } as unknown as GalleryEntity)).toBeNull();
  });
});

function banner(slug: string, catalogNo: number, status: BannerStatus): Banner {
  return {
    id: `banner.${slug}`,
    slug,
    kind: "banner",
    catalogNo,
    name: { eng: slug },
    description: { eng: "" },
    visibility: "public",
    currencies: [],
    tables: [],
    featured: [],
    status,
  };
}

describe("Starsea Call list", () => {
  const ctx: BrowseContext = { locale: "eng", t: (key) => key, get: () => undefined, all: [] };
  const { config, items } = buildBrowseData(
    DIRECTORIES["starsea-call"],
    [
      banner("first-past", 1, "past"),
      banner("standing", 2, "permanent"),
      banner("older-current", 3, "current"),
      banner("second-past", 4, "past"),
      banner("newer-current", 5, "current"),
    ],
    ctx,
  );

  it("shows current pools first, then permanent, then past, each in catalog order", () => {
    const listed = applyState(items, defaultState(config), config).items;
    expect(listed.map((item) => item.slug)).toEqual([
      "older-current",
      "newer-current",
      "standing",
      "first-past",
      "second-past",
    ]);
  });

  it("filters on status", () => {
    expect(config.facets.map((facet) => facet.key)).toEqual(["status"]);
    expect(config.facets[0].options.map((option) => option.value)).toEqual([
      "current",
      "permanent",
      "past",
    ]);
  });
});

function furnitureSet(slug: string, catalogNo: number, pieces: number): FurnitureSet {
  return {
    id: `furniture-set.${slug}`,
    slug,
    kind: "furniture-set",
    catalogNo,
    name: { eng: slug },
    description: { eng: "" },
    visibility: "public",
    pieces: Array.from({ length: pieces }, (_, at) => ({
      kind: "furniture",
      id: `furniture.${slug}-${at + 1}`,
    })),
  };
}

describe("set lists", () => {
  const ctx: BrowseContext = {
    locale: "eng",
    t: (key, values) => (values ? `${key}:${values.count}` : key),
    get: (ref) =>
      ({ id: ref.id, kind: ref.kind, slug: ref.id.split(".")[1], name: { eng: ref.id } }) as never,
    all: [],
  };
  const { config, items } = buildBrowseData(
    DIRECTORIES["furniture-sets"],
    [furnitureSet("small", 1, 2), furnitureSet("large", 2, 6), furnitureSet("middle", 3, 4)],
    ctx,
  );

  it("lists in catalog order by default and sorts by number of pieces", () => {
    const sorted = (sort: string) =>
      applyState(items, { ...defaultState(config), sort }, config).items.map((item) => item.slug);
    expect(sorted(defaultState(config).sort)).toEqual(["small", "large", "middle"]);
    expect(sorted("pieces")).toEqual(["large", "middle", "small"]);
    expect(sorted("pieces-asc")).toEqual(["small", "middle", "large"]);
    expect(config.facets).toEqual([]);
    expect(config.layout).toBe("scenes");
  });

  it("carries each set's scene picture and piece ids through to its card, and leaves the picture out when there is none", () => {
    const scene = { card: "https://pictures.test/a-640.webp", full: "https://pictures.test/a.webp" };
    const data = buildBrowseData(
      DIRECTORIES["furniture-sets"],
      [{ ...furnitureSet("pictured", 1, 2), scene }, furnitureSet("plain", 2, 1)],
      ctx,
    );
    const [pictured, plain] = data.items.map((entry) => toCard(entry));
    expect(pictured.scene).toEqual(scene);
    expect(pictured.pieceIds).toEqual(["furniture.pictured-1", "furniture.pictured-2"]);
    expect(plain).not.toHaveProperty("scene");
    expect(plain.pieceIds).toEqual(["furniture.plain-1"]);
  });

  it("shows the number of pieces and links every piece", () => {
    const large = items.find((item) => item.slug === "large");
    expect(large?.fields.count).toEqual({ type: "text", text: "browse.pieceCount:6" });
    const listed = large?.fields.pieces;
    expect(listed?.type === "links" && listed.links.map((link) => link.href)).toEqual([
      "/furniture/large-1",
      "/furniture/large-2",
      "/furniture/large-3",
      "/furniture/large-4",
      "/furniture/large-5",
      "/furniture/large-6",
    ]);
  });
});

function item(slug: string, category: ItemCategory, sell: number | null, buy: number | null): Item {
  return {
    id: `item.${slug}`,
    slug,
    kind: "item",
    catalogNo: 0,
    name: { eng: slug },
    description: { eng: "" },
    visibility: "public",
    category,
    sellPrice: { value: sell },
    buyPrice: { value: buy },
    contents: [],
    related: [],
  };
}

function islet(slug: string, type: IsletType, creatures: number, galaxy?: Galaxy): Islet {
  return {
    id: `islet.${slug}`,
    slug,
    kind: "islet",
    catalogNo: 0,
    name: { eng: slug },
    description: { eng: "" },
    visibility: "public",
    type,
    unlock: { value: galaxy ? { eng: "From the start" } : null },
    creatures: Array.from({ length: creatures }, (_, at) => ({
      kind: "critter" as const,
      id: `critter.${slug}-${at}`,
    })),
    specialties: [],
    ...(galaxy ? { galaxy } : {}),
  };
}

describe("islet list", () => {
  const ctx: BrowseContext = { locale: "eng", t: (key) => key, get: () => undefined, all: [] };
  const { config, items } = buildBrowseData(
    DIRECTORIES.islets,
    [
      islet("mine", "ore", 2, "hexia"),
      islet("reef", "saltwater-fish", 5, "taffeh"),
      islet("pier", "encounter", 0),
    ],
    ctx,
  );

  it("filters by type and galaxy and sorts by the number of creatures", () => {
    expect(config.facets.map((facet) => facet.key)).toEqual(["type", "galaxy"]);
    expect(config.facets[0].options.map((option) => option.value)).toEqual([
      "ore",
      "saltwater-fish",
      "encounter",
    ]);
    const listed = applyState(items, { ...defaultState(config), sort: "critters" }, config).items;
    expect(listed.map((entry) => entry.slug)).toEqual(["reef", "mine", "pier"]);
    expect(config.layout).toBe("plates");
  });

  it("shows the type, the galaxy when one is set, the unlock text and the creature count", () => {
    const mine = items.find((entry) => entry.slug === "mine");
    expect(mine?.fields.type).toEqual({ type: "tags", tags: ["isletType.ore"] });
    expect(mine?.fields.galaxy).toEqual({ type: "tags", tags: ["galaxy.hexia"] });
    expect(mine?.fields.unlock).toEqual({ type: "text", text: "From the start" });
    expect(mine?.fields.critters).toEqual({ type: "text", text: "2" });
    const pier = items.find((entry) => entry.slug === "pier");
    expect(pier?.fields.galaxy).toEqual({ type: "none" });
    expect(pier?.fields.unlock).toEqual({ type: "none" });
  });

  it("offers chest marks on every islet but the encounter ones, on the page and on numbered pages", () => {
    expect(config.chests).toBe(true);
    expect(items.map(({ slug, chests }) => [slug, chests])).toEqual([["mine", true], ["reef", true], ["pier", undefined]]);
    expect(items.map((item) => toCard(item).chests)).toEqual([true, true, undefined]);
  });

  it("puts what you find and when it opens on the card", () => {
    const known = new Map<string, Entity>(
      [
        { id: "forage.1", kind: "forage", catalogNo: 1, name: { eng: "Bamboo" }, extra: [{ label: { eng: "Type" }, value: { eng: "Tree" } }] },
        { id: "neighbor.1", kind: "neighbor", catalogNo: 1, name: { eng: "Msafiri" } },
        ...["critter.lake-0", "critter.lake-1"].map((id) => ({ id, kind: "critter", category: "fish", catalogNo: 1, name: { eng: id } })),
      ].map((entity) => [entity.id, entity as unknown as Entity]),
    );
    const cards = buildBrowseData(
      DIRECTORIES.islets,
      [
        { ...islet("bamboo", "specialty", 0, "hexia"), specialties: [{ kind: "forage", id: "forage.1" }] },
        { ...islet("lake", "freshwater-fish", 2, "hexia"), unlock: { value: { eng: "After landing on 8 different Islets" } } },
        { ...islet("lodge", "encounter", 0), neighbor: { kind: "neighbor", id: "neighbor.1" } },
        islet("bare", "other", 0),
      ],
      {
        ...ctx,
        t: (key, values) => [key.split(".").pop(), ...Object.values(values ?? {})].join(" "),
        get: (ref) => known.get(ref.id),
      },
    );
    expect(cards.config.plate.map((line) => line.left)).toEqual([["highlight"], ["encounterZone"], ["opens"]]);
    const shown = cards.items.map(({ fields }) => ["highlight", "opens"].map((key) => (fields[key].type === "text" ? fields[key].text : null)));
    expect(shown).toEqual([
      ["Bamboo", "From the start"],
      ["fishCount 2", "openAfter 8"],
      ["meet Msafiri", null],
      [null, null],
    ]);
  });
});

describe("lists grouped by place", () => {
  const zoneTable = {
    sections: [
      { id: "h84", title: { eng: "Zone H84" }, columns: [], rows: [] },
      { id: "t31", title: { eng: "Zone T31" }, columns: [], rows: [] },
      { id: "encounters", title: { eng: "Encounter Islets" }, columns: [], rows: [{ islet: { eng: "Encounter: Lodge" }, zone: { eng: "Zone T31" } }] },
    ],
  } as unknown as DataTable;
  const at = (slug: string, section: string, type: Islet["type"] = "ore") => ({
    ...islet(slug, type, 0),
    name: { eng: slug === "lodge" ? "Encounter: Lodge" : slug },
    zone: { table: "islets", section },
  });
  const ctx: BrowseContext = { locale: "eng", t: (key) => key, get: () => undefined, all: [] };

  it("lists the islets zone by zone and says where an encounter islet appears", () => {
    const { config, items } = buildBrowseData(
      DIRECTORIES.islets,
      [at("lodge", "encounters", "encounter"), at("dune", "t31"), at("snow", "h84")],
      { ...ctx, isletZones: isletZones(zoneTable) },
    );
    expect(config.groups?.map(({ label }) => label)).toEqual(["Zone H84", "Zone T31", "Encounter Islets"]);
    const listed = applyState(items, defaultState(config), config).items;
    expect(listed.map(({ slug, tab }) => [slug, tab])).toEqual([["snow", "h84"], ["dune", "t31"], ["lodge", "encounters"]]);
    const zoneOf = (slug: string, key: string) => listed.find((each) => each.slug === slug)?.fields[key];
    expect(zoneOf("lodge", "encounterZone")).toEqual({ type: "text", text: "Zone T31" });
    expect(zoneOf("dune", "encounterZone")).toEqual({ type: "none" });
    expect(zoneOf("dune", "zone")).toEqual({ type: "text", text: "Zone T31" });
  });

  it("does not group when the zones are unknown", () => {
    expect(buildBrowseData(DIRECTORIES.islets, [at("dune", "t31")], ctx).config.groups).toBeUndefined();
  });

  it("gives every NPC a group and a role line", () => {
    const npc = (slug: string, no: number, description: string) =>
      ({ id: `neighbor.${no}`, slug, kind: "neighbor", role: "npc", catalogNo: no, name: { eng: slug }, description: { eng: description }, visibility: "public", birthday: { value: null }, unlock: { value: null }, lovedGifts: [], likedGifts: [] }) as unknown as Neighbor;
    const { config, items } = buildBrowseData(
      DIRECTORIES.npcs,
      [npc("kate", 1, "You meet her in a story."), npc("fella", 2, "He works at the Galactic Bazaar."), npc("kookoo", 3, "A robot.")],
      { ...ctx, npcRole: ({ slug }) => `${slug} does things` },
    );
    const listed = applyState(items, defaultState(config), config).items;
    expect(listed.map(({ slug, tab }) => [slug, tab])).toEqual([["kookoo", "planet"], ["fella", "bazaar"], ["kate", "stories"]]);
    expect(listed[0].fields.role).toEqual({ type: "text", text: "kookoo does things" });
    expect(config.plate).toEqual([{ left: ["role"], wrap: true }]);
  });
});

describe("item list", () => {
  const ctx: BrowseContext = {
    locale: "eng",
    t: (key) => key,
    get: () => undefined,
    all: [],
    shopPrices: new Map([["item.spade", 450]]),
  };
  const { config, items } = buildBrowseData(
    DIRECTORIES.items,
    [
      item("spade", "tool", 150, 600),
      item("crate", "gift-box", null, null),
      item("plan", "blueprint", 40, null),
    ],
    ctx,
  );

  it("filters by category and sorts by sell price", () => {
    expect(config.facets.map((facet) => facet.key)).toEqual(["category"]);
    expect(config.facets[0].options.map((option) => option.value)).toEqual([
      "tool",
      "gift-box",
      "blueprint",
    ]);
    const sorted = (sort: string) =>
      applyState(items, { ...defaultState(config), sort }, config).items.map((entry) => entry.slug);
    expect(sorted("price-desc").slice(0, 2)).toEqual(["spade", "plan"]);
    expect(sorted("price-asc").slice(0, 2)).toEqual(["plan", "spade"]);
    expect(config.layout).toBe("plates");
  });

  it("shows the category, the sell price and a shop price only when one is known", () => {
    const seeds = buildBrowseData(DIRECTORIES.items, [item("seeds", "farming", null, null)], ctx).items[0];
    expect(seeds.fields.price).toEqual({ type: "none" });
    const spade = items.find((entry) => entry.slug === "spade");
    expect(spade?.fields.category).toEqual({ type: "tags", tags: ["itemCategory.tool"] });
    expect(spade?.fields.price).toEqual({ type: "text", text: "150", glyph: "price" });
    expect(spade?.fields.buy).toEqual({ type: "text", text: "450", glyph: "price" });
    const crate = items.find((entry) => entry.slug === "crate");
    expect(crate?.fields.price).toEqual({ type: "none" });
    expect(crate?.fields.buy).toEqual({ type: "none" });
  });

  it("ignores the generic list price when no shop sells the item", () => {
    const plan = items.find((entry) => entry.slug === "plan");
    const listed = buildBrowseData(DIRECTORIES.items, [item("plan", "blueprint", 40, 900)], ctx).items[0];
    expect(plan?.fields.buy).toEqual({ type: "none" });
    expect(listed.fields.buy).toEqual({ type: "none" });
  });
});

describe("tool skins in the item list", () => {
  const named = (slug: string, name: string, category: ItemCategory = "tool"): Item => ({
    ...item(slug, category, null, null),
    name: { eng: name },
  });
  const catalog = [
    named("shovel", "Shovel"),
    named("net", "Insect Net"),
    named("mattock", "Mattock"),
    named("foligree-shovel", "Foligree Shovel"),
    named("starry-shovel", "Starry Night Shovel"),
    named("starry-net", "Starry Night Insect Net"),
    named("seeds", "Seeds", "farming"),
  ];
  const byId = new Map(catalog.map((entry) => [entry.id, entry]));
  const ctx: BrowseContext = {
    locale: "eng",
    t: (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key),
    get: (ref) => byId.get(ref.id),
    all: catalog,
    toolSkins: {
      baseOf: new Map([
        ["item.foligree-shovel", "item.shovel"],
        ["item.starry-shovel", "item.shovel"],
        ["item.starry-net", "item.net"],
      ]),
      skinsOf: new Map([
        ["item.shovel", ["item.foligree-shovel", "item.starry-shovel"]],
        ["item.net", ["item.starry-net"]],
      ]),
    },
  };
  const { config, items } = buildBrowseData(DIRECTORIES.items, catalog, ctx);
  const inCategory = (category: string) =>
    applyState(items, { ...defaultState(config), facets: { category: [category] } }, config).items.map(
      (entry) => entry.slug,
    );

  it("lists base tools only under the Tool category and counts just those", () => {
    expect(inCategory("tool")).toEqual(["shovel", "net", "mattock"]);
    const counts = applyState(items, defaultState(config), config).counts;
    expect(counts.category.tool).toBe(3);
  });

  it("never lists a skin as its own entry, however the list is sorted, and counts base items only", () => {
    for (const sort of config.sorts.map((entry) => entry.key)) {
      const listed = applyState(items, { ...defaultState(config), sort }, config).items.map((entry) => entry.slug);
      expect(listed.sort()).toEqual(["mattock", "net", "seeds", "shovel"]);
    }
    expect(applyState(items, defaultState(config), config).items).toHaveLength(4);
    expect(inCategory("farming")).toEqual(["seeds"]);
  });

  it("still finds a skin by name, labeled with its tool", () => {
    const found = applyState(items, { ...defaultState(config), q: "foligree" }, config).items;
    expect(found.map((entry) => entry.slug)).toEqual(["foligree-shovel"]);
    expect(found[0].fields.skinOf).toEqual({ type: "text", text: 'browse.skinOf:{"name":"Shovel"}' });
    const inTools = applyState(items, { ...defaultState(config), q: "shovel", facets: { category: ["tool"] } }, config);
    expect(inTools.items.map((entry) => entry.slug).sort()).toEqual(["foligree-shovel", "shovel", "starry-shovel"]);
  });

  it("notes the skin count on a tool and the tool on a skin", () => {
    const field = (slug: string, key: string) => items.find((entry) => entry.slug === slug)?.fields[key];
    expect(field("shovel", "skins")).toEqual({ type: "text", text: 'browse.skinCount:{"count":2}' });
    expect(field("net", "skins")).toEqual({ type: "text", text: 'browse.skinCount:{"count":1}' });
    expect(field("mattock", "skins")).toEqual({ type: "none" });
    expect(field("foligree-shovel", "skinOf")).toEqual({ type: "text", text: 'browse.skinOf:{"name":"Shovel"}' });
    expect(field("shovel", "skinOf")).toEqual({ type: "none" });
  });
});

describe("furniture types", () => {
  const typed = (category: string, subCategory?: string, deu?: string) =>
    ({
      kind: "furniture",
      category,
      subCategory,
      extra: subCategory
        ? [{ label: { eng: "Type" }, value: { eng: subCategory, ...(deu ? { deu } : {}) } }]
        : [],
    }) as unknown as Furniture;

  it("turns a subcategory into a stable filter value", () => {
    expect(furnitureTypeValue({ subCategory: "Paths & Bridges" })).toBe("paths-bridges");
    expect(furnitureTypeValue({ subCategory: "Racks & Shelves" })).toBe("racks-shelves");
    expect(furnitureTypeValue({})).toBeNull();
  });

  it("offers each subcategory once, in category order, named in the visitor's language", () => {
    const options = furnitureTypeOptions(
      [
        typed("other", "Paths & Bridges", "Wege & Brücken"),
        typed("basic", "Seating"),
        typed("other", "Paths & Bridges", "Wege & Brücken"),
        typed("other", "Crafting Tables"),
        typed("other"),
      ],
      "deu",
    );
    expect(options).toEqual([
      { value: "seating", label: "Seating" },
      { value: "crafting-tables", label: "Crafting Tables" },
      { value: "paths-bridges", label: "Wege & Brücken" },
    ]);
  });
});

describe("Omnidex list", () => {
  const ctx: BrowseContext = { locale: "eng", t: (key) => key, get: () => undefined, all: [] };
  const bare: Entity = {
    id: "recipe.2019999",
    slug: "plain-porridge",
    kind: "recipe",
    catalogNo: 999,
    name: { eng: "Plain Porridge" },
    description: { eng: "" },
    visibility: "public",
    outputQty: 1,
    materials: [],
    unlock: { value: null },
  } as Entity;
  const listed = [
    ...BROWSE_KINDS.gallery.flatMap((kind) =>
      ((FIXTURES[kind] ?? []) as Entity[]).filter((entity) => listedIn("gallery", entity)),
    ),
    bare,
  ];
  const { config, items } = buildBrowseData(DIRECTORIES.gallery as DirectoryDef<Entity>, listed, ctx);
  const dishes = listed.filter((entity) => entity.kind === "recipe");

  it("lists dishes next to creatures, crops and forage but not crafting recipes", () => {
    expect(new Set(items.map((item) => item.kind))).toEqual(
      new Set(["critter", "crop", "forage", "recipe"]),
    );
    expect(dishes.length).toBeGreaterThan(2);
    expect(items.some((item) => item.name.endsWith("Recipe"))).toBe(false);
  });

  it("links every entry to its own section, never to the gallery", () => {
    for (const item of items) {
      const entity = listed.find((each) => each.id === item.id) as Entity;
      expect(item.href).toBe(entityHref(entity));
      expect(item.href.startsWith(`/${KIND_SEGMENT[entity.kind]}/`)).toBe(true);
    }
    expect(items.filter((item) => item.kind === "recipe").every((item) => item.href.startsWith("/recipes/"))).toBe(true);
  });

  it("returns every dish from the Dish type, with or without a dish type row", () => {
    const state = { ...defaultState(config), facets: { type: ["dishes"] } };
    const shown = applyState(items, state, config).items;
    expect(shown.map((item) => item.id).sort()).toEqual(dishes.map((dish) => dish.id).sort());
  });

  it("keeps dish types out of the Type options", () => {
    const type = config.facets.find((facet) => facet.key === "type");
    const values = type?.options.map((option) => option.value) ?? [];
    expect(values).toContain("dishes");
    expect(values).toEqual(OMNIDEX_TABS.filter((tab) => values.includes(tab)));
  });

  it("finds a dish by its dish type", () => {
    const state = { ...defaultState(config), q: "main dish" };
    expect(applyState(items, state, config).items.map((item) => item.slug)).toContain("seared-sunfish");
  });

  it("starts in game order and leads with the default sort", () => {
    expect(config.sorts[0]).toMatchObject({ key: "game", field: "game", dir: "asc" });
    const order = applyState(items, defaultState(config), config).items;
    const tabs = order.map((item) => item.facets.type[0]);
    const seen = [...new Set(tabs)];
    expect(tabs).toEqual([...tabs].sort((a, b) => seen.indexOf(a) - seen.indexOf(b)));
    expect(seen.indexOf("aquatic")).toBeLessThan(seen.indexOf("land"));
    expect(seen.indexOf("land")).toBeLessThan(seen.indexOf("shore"));
    expect(seen.at(-1)).toBe("dishes");
  });

  it("puts every entry in exactly one tab and one category", () => {
    for (const item of items) {
      expect(item.facets.type).toHaveLength(1);
      expect(item.facets.cat).toHaveLength(1);
    }
    const counts = applyState(items, defaultState(config), config).counts;
    expect(Object.values(counts.type).reduce((a, b) => a + b, 0)).toBe(items.length);
    expect(Object.values(counts.cat).reduce((a, b) => a + b, 0)).toBe(items.length);
  });

  it("numbers cards and carries the bar", () => {
    expect(config.numbered).toBe(true);
    expect(config.bar?.categories.map((category) => category.value)).toEqual(["fauna", "plants", "food"]);
    expect(config.bar?.links.map((link) => link.href)).toEqual(["/furniture", "/clothing"]);
    expect(config.facets.filter((facet) => facet.bar).map((facet) => facet.key)).toEqual(["cat", "type"]);
  });

  it("opens every old type link on the right tabs", () => {
    const tabsFor = (type: string) => applyState(items, parseState(`type=${type}`, config), config).items;
    for (const [type, tabs] of Object.entries(OMNIDEX_LEGACY_TYPES)) {
      const shown = tabsFor(type);
      expect(shown.length).toBeGreaterThan(0);
      expect(shown.every((item) => (tabs as readonly string[]).includes(item.facets.type[0]))).toBe(true);
    }
    expect(tabsFor("nope")).toHaveLength(items.length);
  });

  it("sorts Common creatures as the lowest rarity in both directions", () => {
    const make = (slug: string, rarity: number | null, no: number) =>
      ({
        id: `critter.${no}`,
        slug,
        kind: "critter",
        catalogNo: no,
        category: "fish",
        name: { eng: slug },
        description: { eng: "" },
        visibility: "public",
        rarity: { value: rarity },
        sellPrice: { value: 10 },
        spawn: [],
      }) as unknown as Entity;
    const rows = [make("rare", 2, 1), make("common", null, 2), make("stellar", 3, 3)];
    const built = buildBrowseData(DIRECTORIES.gallery as DirectoryDef<Entity>, rows, ctx);
    const order = (sort: string) =>
      applyState(built.items, { ...defaultState(built.config), sort }, built.config).items.map((item) => item.slug);
    expect(order("rarity-asc")).toEqual(["common", "rare", "stellar"]);
    expect(order("rarity-desc")).toEqual(["stellar", "rare", "common"]);
  });

  it("recognizes cooking recipes only", () => {
    expect(listedIn("gallery", { kind: "recipe", id: "recipe.furniture-card" })).toBe(false);
    expect(listedIn("recipes", { kind: "recipe", id: "recipe.furniture-card" })).toBe(true);
  });
});

describe("tag filters on clothing and furniture lists", () => {
  const piece = (id: string, colors: string[], styles: string[]) =>
    ({
      id: `clothing.${id}`,
      kind: "clothing",
      slug: id,
      catalogNo: Number(id),
      name: { eng: `Piece ${id}` },
      description: {},
      visibility: "public",
      category: "top",
      sellPrice: { value: null },
      slot: { value: "clothing:top" },
      subType: { value: id === "1" ? "clothing:outerwear" : "clothing:shirt" },
      colors: { value: colors },
      styles: { value: styles },
    }) as unknown as import("@/types/game-data").Clothing;
  const ctx: BrowseContext = {
    locale: "eng",
    t: (key) => key,
    get: () => undefined,
    all: [],
    tags: new Map([
      ["color:gray", { id: "color:gray", family: "color", name: { eng: "Gray" } }],
      ["color:white", { id: "color:white", family: "color", name: { eng: "White" } }],
      ["style:cool", { id: "style:cool", family: "style", name: { eng: "Cool" } }],
      ["style:romantic", { id: "style:romantic", family: "style", name: { eng: "Romantic" } }],
    ]),
  };
  const data = buildBrowseData(DIRECTORIES.clothing as DirectoryDef<Entity>, [
    piece("1", ["color:gray"], ["style:cool"]),
    piece("2", ["color:white", "color:gray"], ["style:romantic"]),
  ], ctx);

  it("offers each color, style and type the pieces carry, named from the dictionary", () => {
    const option = (key: string) => data.config.facets.find((f) => f.key === key)?.options;
    expect(option("color")).toEqual([
      { value: "gray", label: "Gray" },
      { value: "white", label: "White" },
    ]);
    expect(option("style")).toEqual([
      { value: "cool", label: "Cool" },
      { value: "romantic", label: "Romantic" },
    ]);
    expect(option("type")?.map((o) => o.value)).toEqual(["outerwear", "shirt", "top"]);
  });

  it("filters the list by a color from the address", () => {
    const state = parseState("color=white", data.config);
    const { items } = applyState(data.items, state, data.config, "eng");
    expect(items.map((item) => item.id)).toEqual(["clothing.2"]);
    const both = parseState("color=gray&style=cool", data.config);
    expect(applyState(data.items, both, data.config, "eng").items.map((item) => item.id)).toEqual(["clothing.1"]);
  });
});

describe("the house request filter on furniture", () => {
  const stool = (id: string) =>
    ({ id: `furniture.${id}`, slug: id, kind: "furniture", catalogNo: Number(id), name: { eng: id }, description: { eng: "" }, visibility: "public", category: "basic", setTheme: { value: null }, size: { value: null }, sellPrice: { value: 1 } }) as unknown as Furniture;
  const neighbor = (id: string, kind: "potted" | "table", pieces: string[]) =>
    ({ id: `neighbor.${id}`, kind: "neighbor", houseRequest: { value: { category: { kind, qualifying: pieces.map((piece) => ({ kind: "furniture", id: `furniture.${piece}` })) } } } }) as unknown as Entity;
  const build = (all: Entity[]) =>
    buildBrowseData(
      DIRECTORIES.furniture,
      [stool("1"), stool("2"), stool("3")],
      { locale: "eng", t: (key) => key, get: () => undefined, all },
    );

  it("offers only the request kinds some Neighbor asks for and tags the qualifying pieces", () => {
    const { config, items } = build([neighbor("1", "potted", ["1", "2"]), neighbor("2", "table", ["2"])] as Entity[]);
    const facet = config.facets.find((each) => each.key === "request");
    expect(facet?.options.map((option) => option.value)).toEqual(["potted", "table"]);
    const kinds = Object.fromEntries(items.map((item) => [item.id, item.facets.request ?? []]));
    expect(kinds).toEqual({ "furniture.1": ["potted"], "furniture.2": ["potted", "table"], "furniture.3": [] });
  });

  it("offers nothing when no Neighbor has a request yet", () => {
    const { config } = build([]);
    expect(config.facets.find((each) => each.key === "request")?.options ?? []).toEqual([]);
  });
});

describe("Inspo Card tiles", () => {
  const ctx: BrowseContext = { locale: "eng", t: (key) => key, get: () => undefined, all: [] };
  const card = {
    id: "recipe.1",
    kind: "recipe",
    slug: "inspo-card-diy-bench",
    name: { eng: "Inspo Card: DIY Bench" },
    description: {},
    catalogNo: 1,
    visibility: "public",
    output: { kind: "furniture", id: "furniture.1" },
    outputQty: 1,
    materials: [],
    unlock: { value: null },
    sellPrice: { value: null },
  } as unknown as Entity;
  const href = (owned: string[]) =>
    buildBrowseData(DIRECTORIES.recipes as DirectoryDef<Entity>, [card], {
      ...ctx,
      hasFurniture: (slug) => owned.includes(slug),
    }).items[0].href;

  it("open the furniture page only when there is one", () => {
    expect(href(["diy-bench"])).toBe("/furniture/diy-bench#craft");
    expect(href(["other-bench"])).toBe("/recipes/inspo-card-diy-bench");
  });
});
