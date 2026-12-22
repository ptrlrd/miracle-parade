import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DataCell } from "@/lib/data-tables";
import type { Item } from "@/types/game-data";

const listEntities = vi.fn();
const getDataTable = vi.fn();
vi.mock("@/lib/api", () => ({ listEntities: (...args: unknown[]) => listEntities(...args) }));
vi.mock("@/i18n/messages", () => ({ messagesFor: async () => ({ browse: { skinOf: "Skin of {name}" } }) }));
vi.mock("@/lib/data-tables", () => ({ getDataTable: (...args: unknown[]) => getDataTable(...args) }));

import { baseToolOf, groupToolSkins, labelSkinResults, loadToolSkinGroups, skinRewards } from "./tool-skins";

const tool = (id: string, name: string, category: Item["category"] = "tool") => ({
  id: `item.${id}`,
  kind: "item" as const,
  name: { eng: name },
  category,
});
const items = [
  tool("1", "Shovel"),
  tool("2", "Insect Net"),
  tool("3", "Foligree Shovel"),
  tool("4", "Starry Night Shovel"),
  tool("5", "Starry Night Insect Net"),
  tool("6", "Flowerfield Mattock"),
  tool("7", "Mattock"),
  tool("8", "Seeds", "farming"),
];
const row = (skin: string, base: string): Record<string, DataCell> => ({ skin: { eng: skin }, tool: { eng: base } });

describe("grouping tool skins under their tools", () => {
  const rows = [
    row("Foligree Shovel", "Shovel"),
    row("starry night shovel", " Shovel "),
    row("Starry Night Insect Net", "Insect Net"),
  ];
  const groups = groupToolSkins(rows, items as never);

  it("maps each skin to its tool and each tool to its skins in table order", () => {
    expect(groups.baseOf.get("item.3")).toBe("item.1");
    expect(groups.baseOf.get("item.4")).toBe("item.1");
    expect(groups.baseOf.get("item.5")).toBe("item.2");
    expect(groups.skinsOf.get("item.1")).toEqual(["item.3", "item.4"]);
    expect(groups.skinsOf.get("item.2")).toEqual(["item.5"]);
  });

  it("leaves a tool the table does not call a skin as a plain tool", () => {
    expect(groups.baseOf.has("item.6")).toBe(false);
    expect(groups.baseOf.has("item.7")).toBe(false);
    expect(groups.skinsOf.has("item.7")).toBe(false);
  });

  it("ignores rows that name unknown items, a non-tool base, or the same item twice", () => {
    const odd = groupToolSkins(
      [row("Nope", "Shovel"), row("Foligree Shovel", "Seeds"), row("Shovel", "Shovel"), row("Foligree Shovel", "Shovel"), row("Foligree Shovel", "Insect Net")],
      items as never,
    );
    expect([...odd.baseOf]).toEqual([["item.3", "item.1"]]);
  });
});

describe("how a skin is obtained", () => {
  it("finds the Omnidex milestone that rewards a skin and skips other rewards", () => {
    const found = skinRewards([
      { category: { eng: "Crops" }, count: 40, reward: [{ name: { eng: "Omni-Voucher" } }] },
      { category: { eng: "Crops" }, count: 60, reward: [{ name: { eng: "Foligree Shovel" } }] },
      { category: { eng: "Fish" }, count: 100, reward: [{ name: { eng: "Foligree Fishing Rod" } }] },
    ]);
    expect(found.get("foligree shovel")).toEqual({ count: 60, category: { eng: "Crops" } });
    expect(found.get("foligree fishing rod")?.count).toBe(100);
    expect(found.has("omni-voucher")).toBe(true);
  });
});

describe("loading the groups", () => {
  beforeEach(() => {
    listEntities.mockReset().mockResolvedValue(items);
    getDataTable.mockReset();
  });

  it("reads the tool skin section and finds the tool a skin belongs to", async () => {
    getDataTable.mockResolvedValue({ sections: [{ id: "tool-skins", rows: [row("Foligree Shovel", "Shovel")] }] });
    const groups = await loadToolSkinGroups();
    expect(groups.skinsOf.get("item.1")).toEqual(["item.3"]);
    expect((await baseToolOf({ id: "item.3", kind: "item" }))?.id).toBe("item.1");
    expect(await baseToolOf({ id: "item.1", kind: "item" })).toBeNull();
    expect(await baseToolOf({ id: "furniture.1", kind: "furniture" })).toBeNull();
  });

  it("gives no groups when the table is missing", async () => {
    getDataTable.mockResolvedValue(null);
    const groups = await loadToolSkinGroups();
    expect(groups.baseOf.size).toBe(0);
  });
});

describe("search results for skins", () => {
  beforeEach(() => {
    listEntities.mockReset().mockResolvedValue(items);
    getDataTable.mockReset().mockResolvedValue({
      sections: [{ id: "tool-skins", rows: [row("Foligree Shovel", "Shovel")] }],
    });
  });

  const result = (id: string, kind = "item") => ({ id, kind, name: id, description: "old" });

  it("labels a skin with the tool it is for and leaves other results alone", async () => {
    const groups = [{ kind: "item", results: [result("item.3"), result("item.1")] }];
    const [group] = await labelSkinResults(groups as never, "eng");
    expect(group.results.map((entry) => entry.description)).toEqual(["Skin of Shovel", "old"]);
  });

  it("does no lookups when no item is in the results", async () => {
    const groups = [{ kind: "critter", results: [result("critter.1", "critter")] }];
    expect(await labelSkinResults(groups as never, "eng")).toBe(groups);
    expect(listEntities).not.toHaveBeenCalled();
  });
});
