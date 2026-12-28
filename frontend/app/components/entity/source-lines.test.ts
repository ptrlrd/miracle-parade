import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Voice, Voices } from "@/i18n/voices";
import eng from "@/messages/eng.json";

const world = vi.hoisted(() => ({
  entities: [] as { id: string; kind: string }[],
  tables: {} as Record<string, unknown>,
  islets: {} as Record<string, unknown[]>,
}));

vi.mock("@/lib/api", () => ({
  refOf: ({ kind, id }: { kind: string; id: string }) => ({ kind, id }),
  listEntities: async (kind: string) => world.entities.filter((each) => each.kind === kind),
  resolveRef: async (ref: { id: string }) => world.entities.find((each) => each.id === ref.id) ?? null,
  resolveRefs: async (refs: { id: string }[]) => refs.flatMap((ref) => world.entities.filter((each) => each.id === ref.id)),
  getBacklinks: async (ref: { id: string }) => [{ relation: "onIslets", entities: world.islets[ref.id] ?? [] }],
}));
vi.mock("@/lib/data-tables", () => ({ getDataTable: async (key: string) => world.tables[key] ?? null }));
vi.mock("@/lib/where", () => ({ getWhere: async () => null }));

import { ingredientLines } from "./source-lines";
import { writeLine } from "./write-line";

const n = (text: string) => ({ eng: text });
const row = (label: string, value: string) => ({ label: n(label), value: n(value) });
const make = (kind: string, name: string, extra: object[] = []) => ({
  id: `${kind}.${name}`,
  slug: name.toLowerCase().replace(/ /g, "-"),
  kind,
  name: n(name),
  extra,
});
const t = createTranslator({ locale: "eng", messages: eng }) as unknown as Voice["t"];
const voice = { t, locale: "eng", format: { number: String }, list: (names: readonly string[]) => names.join(", ") } as unknown as Voice;
const voices: Voices = { say: () => voice, owns: () => true };
const say = async (name: string) => (await ingredientLines(name)).map((line) => writeLine(line, voices, "eng")).join(" ");
const shelf = (id: string, title: string, items: { name: string; ref?: string; price: number }[]) => ({
  id,
  title: n(title),
  columns: [],
  rows: items.map(({ name, ref, price }) => ({ item: [{ name: n(name), ...(ref ? { ref } : {}) }], price, currency: n("Dough") })),
});

beforeEach(() => {
  world.islets = {};
  world.entities = [
    make("forage", "Milk"),
    make("forage", "Garlic", [row("Grown from", "Garlic Seeds")]),
    make("crop", "Rice", [row("Grown from", "Rice Seeds")]),
    make("item", "Rice Seeds", [row("Unlocked at", "Farming Skill Lv. 3")]),
    make("item", "Garlic Seeds"),
  ];
  world.tables = {
    shops: {
      title: n("Shops"),
      sections: [
        shelf("glenn-supplies", "Glenn's Goods: Supplies", [{ name: "Milk", ref: "forage.Milk", price: 10 }]),
        shelf("glenn-crop-seeds", "Glenn's Goods: Crop seeds", [{ name: "Rice Seeds", price: 2 }]),
      ],
    },
  };
});

describe("where a fixed ingredient comes from", () => {
  it("names the shop and price of a bought one", async () => {
    expect(await say("Milk")).toBe("Sold at Glenn's Goods for 10 Dough.");
  });

  it("names the seeds of a crop, their shop and their unlock", async () => {
    expect(await say("Rice")).toBe("Grow it from Rice Seeds, sold at Glenn's Goods for 2 Dough. They unlock at Farming Skill Lv. 3.");
  });

  it("says when no shop sells the seeds and where the crop grows instead", async () => {
    world.islets = { "forage.Garlic": [make("islet", "Garlic Garden Islet")] };
    expect(await say("Garlic")).toBe("No shop sells Garlic Seeds. Garlic grows on Garlic Garden Islet.");
  });

  it("falls back to the label on the seeds, and claims nothing without the shop table", async () => {
    world.entities = world.entities.map((each) =>
      each.id === "item.Garlic Seeds" ? make("item", "Garlic Seeds", [row("Obtained from", "Islet Exploration")]) : each,
    );
    expect(await say("Garlic")).toBe("No shop sells Garlic Seeds. Where the seeds come from: Islet Exploration.");
    world.tables = {};
    expect(await say("Garlic")).toBe("");
  });

  it("stays silent about a class of ingredients and about one with no public page", async () => {
    expect(await say("Vegetables")).toBe("");
    world.entities = world.entities.filter((each) => each.id !== "forage.Milk");
    expect(await say("Milk")).toBe("");
  });
});
