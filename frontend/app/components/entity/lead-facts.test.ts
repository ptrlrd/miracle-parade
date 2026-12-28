import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/eng.json";
import type { Entity, Neighbor } from "@/types/game-data";

const site = vi.hoisted(() => ({
  entities: new Map<string, unknown>(),
  tables: {} as Record<string, unknown>,
  backlinks: [] as unknown[],
  where: null as unknown,
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: "eng", messages, namespace: namespace as never }),
}));
vi.mock("@/i18n/server-format", () => ({
  getSiteFormatter: async () => ({ number: (value: number) => value.toLocaleString("en-US") }),
}));
vi.mock("@/lib/api", () => ({
  refOf: (entity: { kind: string; id: string }) => ({ kind: entity.kind, id: entity.id }),
  resolveRef: async (ref: { id: string }) => site.entities.get(ref.id) ?? null,
  resolveRefs: async (refs: { id: string }[]) => refs.flatMap((ref) => site.entities.get(ref.id) ?? []),
  resolveRefsInOrder: async () => [],
  getBacklinks: async () => site.backlinks,
  listEntities: async (kind: string) => [...site.entities.values()].filter((each) => (each as { kind: string }).kind === kind),
}));
vi.mock("@/lib/data-tables", () => ({
  getDataTable: async (key: string) => site.tables[key] ?? null,
  getDataMentions: async () => [
    { key: "growth-stages", title: { eng: "Growth stages" }, section: { id: "chopping", title: { eng: "Chopping drops" } }, rows: [] },
    { key: "crop-grades", title: { eng: "Crop grades" }, section: { id: "eggplant", title: { eng: "Eggplant" } }, rows: [] },
  ],
}));
vi.mock("@/lib/where", async (original) => ({ ...(await original<object>()), getWhere: async () => site.where }));

import { dishDescription, entityDescription } from "./metadata";
import { meetsOnYourPlanet, notableSpecialties } from "./lead-facts";

const n = (eng: string) => ({ eng });
const row = (label: string, value: string) => ({ label: n(label), value: n(value) });
const make = (kind: string, name: string, more: Record<string, unknown> = {}) => {
  const entity = {
    id: `${kind}.${name}`,
    slug: name.toLowerCase(),
    kind,
    name: n(name),
    description: {},
    extra: [],
    materials: [],
    locations: [],
    sellPrice: { value: null },
    unlock: { value: null },
    ...more,
  };
  site.entities.set(entity.id, entity);
  return entity as unknown as Entity;
};
const refs = (entities: Entity[]) => entities.map(({ kind, id }) => ({ kind, id }));
const describeEntry = (entity: Entity) => entityDescription(entity, "eng");
const chop = (name: string) => ({ name: n(name), ref: null, chance: 27, method: "chop", places: [], planets: [] });
const nowhere = { places: [], planets: [], drops: [], droppedBy: [], status: "unknown", mapPath: null };

beforeEach(() => {
  site.entities.clear();
  site.tables = {};
  site.backlinks = [];
  site.where = null;
});

describe("islet descriptions", () => {
  const zone = { table: "islets", section: "season-of-snowfall-h84" };
  const islet = (more: Record<string, unknown>) =>
    make("islet", "Snowberry Islet", { type: "crop", zone, creatures: [], specialties: [], ...more });
  const table = (title: string) => ({
    title: n("Islets"),
    sections: [{ id: zone.section, title: n(title), columns: [], rows: [] }],
  });

  it("names the zone, its season, the crop before its grades, and when it opens", async () => {
    site.tables.islets = table("Season of Snowfall - Hexia Zone H84");
    const found = [
      make("forage", "White Winter Adonis"),
      make("crop", "Strange Blueberry", { cookingGrade: 2, countsAs: [{ key: "blueberry", name: n("Blueberry") }] }),
      make("forage", "Blueberry"),
    ];
    const entity = islet({ specialties: refs(found), unlock: { value: n("After landing on 8 different Islets") } });
    expect(await describeEntry(entity)).toBe(
      "Snowberry Islet is a crop islet in the Starsea's Hexia Zone H84 (Season of Snowfall). " +
        "It has Blueberry and White Winter Adonis. It opens after landing on 8 different Islets.",
    );
  });

  it("counts the creatures and names the first two", async () => {
    site.tables.islets = table("Hexia Zone H83");
    const creatures = ["Calico Koi", "Bluegill", "Rice Fish"].map((name) => make("critter", name));
    expect(await describeEntry(islet({ creatures: refs(creatures), unlock: { value: n("From the start") } }))).toBe(
      "Snowberry Islet is a crop islet in the Starsea's Hexia Zone H83. 3 creatures live there, including Calico Koi and Bluegill.",
    );
  });

  it("leaves out what is not known", async () => {
    expect(await describeEntry(islet({ zone: undefined }))).toBe("Snowberry Islet is a crop islet in the Starsea.");
  });

  it("puts the Neighbor first on an encounter islet", async () => {
    site.tables.islets = table("Hexia Zone H83");
    const neighbor = make("neighbor", "Tika");
    expect(await describeEntry(islet({ type: "encounter", neighbor: { kind: "neighbor", id: neighbor.id } }))).toBe(
      "Meet Tika on Snowberry Islet, an encounter islet in the Starsea. Find it in Hexia Zone H83.",
    );
  });

  it("keeps the given order when nothing is graded", () => {
    const flowers = [make("forage", "Pink Stock"), make("forage", "Teal Stock")];
    expect(notableSpecialties(flowers)).toEqual(flowers);
  });
});

describe("tree, wood and crop descriptions", () => {
  it("says which trees drop a wood instead of naming tables", async () => {
    site.where = { ...nowhere, droppedBy: ["Mango Tree", "Avocado Tree"].map(chop) };
    const text = await describeEntry(make("forage", "Flamewood", { sellPrice: { value: 5 } }));
    expect(text).toMatch(/^Chop a Mango Tree or an Avocado Tree to get Flamewood\. It sells for 5 /);
    expect(text).not.toMatch(/Growth stages|Crop grades/);
  });

  it("uses the page's own sentence for a single tree and a count for many", async () => {
    site.where = { ...nowhere, droppedBy: [chop("Ginkgo")] };
    expect(await describeEntry(make("forage", "Ginkgo Wood"))).toBe("Chop a Ginkgo to get Ginkgo Wood.");
    site.where = { ...nowhere, droppedBy: ["Fir", "Ginkgo", "Bamboo", "Cactus"].map(chop) };
    expect(await describeEntry(make("forage", "Broken Wood"))).toBe(
      "Chop any of 4 kinds of tree to get Broken Wood, including Fir, Ginkgo, and Bamboo.",
    );
  });

  it("says where a tree grows and what it gives, without the recipe cards it can drop", async () => {
    const taffeh = make("planetoid", "Taffeh");
    const drop = (kind: string, name: string) => ({ name: n(name), ref: { kind, id: name, slug: name }, chance: 1 });
    site.where = { ...nowhere, drops: [drop("forage", "Flamewood"), drop("recipe", "Inspo Card")] };
    const tree = make("forage", "Mango Tree", { locations: refs([taffeh]), extra: [row("Bears", "Mango")] });
    expect(await describeEntry(tree)).toBe("Gather Mango Tree on Taffeh. Chop it for Flamewood. It bears Mango.");
  });

  it("explains a crop grade and how to grow it", async () => {
    const extra = [
      row("Crop", "Eggplant"),
      row("Grade", "Dreamcrown"),
      row("Grown from", "Eggplant Seeds"),
      row("How to grow", "Plant it next to a Plump one"),
    ];
    expect(await describeEntry(make("forage", "Dreamcrown Eggplant", { extra }))).toBe(
      "Dreamcrown Eggplant is the Dreamcrown grade of Eggplant. How to grow: Plant it next to a Plump one. It grows from Eggplant Seeds.",
    );
  });

  it("does not call the regular crop a grade of itself", async () => {
    const extra = [row("Crop", "Corn"), row("Grade", "Regular"), row("Grown from", "Corn Seeds")];
    const text = await describeEntry(make("forage", "Corn", { extra, cooksInto: [{}, {}] }));
    expect(text).toBe("Corn is a crop you grow from Corn Seeds. It goes into 2 dishes.");
  });

  it("falls back to the plain sentence with nothing to go on", async () => {
    expect(await describeEntry(make("forage", "Pure Snowflake"))).toBe(
      "Pure Snowflake is a forageable for your Omni-Gallery.",
    );
  });
});

describe("Miracle Feast descriptions", () => {
  const feast = () => make("recipe", "Miracle Feast Stew", { id: "recipe.2040020" });
  const cooking = (facts: Record<string, unknown>) => ({
    title: n("Cooking"),
    sections: [
      { id: "miracle-feasts", title: n("f"), columns: [], rows: [{ type: n("Stew"), feast: [{ name: n("x"), ref: "recipe.2040020" }], ...facts }] },
    ],
  });
  const described = () => dishDescription(feast() as never, "Miracle Feast Stew", "eng");

  it("gives the dish type, Strength and fixed price", async () => {
    site.tables.cooking = cooking({ strength: 180, price: 200 });
    expect(await described()).toBe(
      `Miracle Feast Stew is the Miracle Feast of the Stew type. It has 180 base Strength and sells for a fixed 200 ${messages.profit.dough}. It's a rare result of cooking that type.`,
    );
  });

  it("does not make up a price", async () => {
    site.tables.cooking = cooking({ strength: 180 });
    expect(await described()).toBe(
      "Miracle Feast Stew is the Miracle Feast of the Stew type. It's a rare result of cooking that type.",
    );
  });
});

describe("planetoid descriptions", () => {
  it("gives the terrain, the fruit and what lives there", async () => {
    site.backlinks = [
      { relation: "spawnsHere", entities: [{ kind: "critter", category: "fish" }, { kind: "critter", category: "bug" }] },
    ];
    const extra = [row("Terrain", "Verdant Plains"), row("Signature fruit", "Plum"), row("Starting planet", "Yes")];
    expect(await describeEntry(make("planetoid", "Hexia", { biome: "unknown", extra }))).toBe(
      "Hexia is a planet of Verdant Plains, and its signature fruit is Plum. You can find 1 fish and 1 bug there. " +
        messages.detail.lead.planetoidStart,
    );
  });
});

describe("characters who are not Neighbors", () => {
  const npc = (unlock: string | null) =>
    make("neighbor", "Nimue", { role: "npc", birthday: { value: null }, unlock: { value: unlock ? n(unlock) : null } });

  it("says you meet them on your planet only when their own data does", async () => {
    expect(await describeEntry(npc(null))).toBe("Nimue is a character in Petit Planet.");
    expect(await describeEntry(npc("Part of your planet's staff: no Starsea encounter needed."))).toBe(
      "Nimue is a character you meet on your planet.",
    );
    expect(meetsOnYourPlanet(npc("Runs a stall at the Galactic Bazaar.") as Neighbor)).toBe(false);
  });
});
