import { describe, expect, it } from "vitest";
import type { Critter, SpawnRule } from "@/types/game-data";
import { isCut } from "./cutoff";
import { creatureGroups, creatureRow } from "./islet-creatures";

const starsea = [{ kind: "planetoid" as const, id: "planetoid.starsea" }];
const creature = (slug: string, price: number, rule: Partial<SpawnRule> = {}, category: Critter["category"] = "fish") =>
  ({ id: `critter.${slug}`, slug, kind: "critter", catalogNo: 1, category, sellPrice: { value: price }, spawn: [{ biomes: starsea, ...rule }] }) as unknown as Critter;

describe("creatures of an islet", () => {
  it("lists what is only out at times first, then the best price, fish before insects before shore-dwellers", () => {
    const groups = creatureGroups([
      creature("crab", 5, {}, "critter"),
      creature("beetle", 5, {}, "bug"),
      creature("pacu", 183),
      creature("bluegill", 36, { hours: [[6, 18]] }),
      creature("salmon", 130, { hours: [[6, 18]] }),
      creature("winter-fish", 40, { seasons: ["winter"] }),
      creature("tetra", 161),
    ]);
    expect(groups.map((group) => [group.category, group.rows.map((row) => row.creature.slug)])).toEqual([
      ["fish", ["salmon", "winter-fish", "bluegill", "pacu", "tetra"]],
      ["bug", ["beetle"]],
      ["critter", ["crab"]],
    ]);
  });

  it("does not call every season or every weather a limit", () => {
    const row = creatureRow(
      creature("carp", 1, { seasons: ["spring", "summer", "autumn", "winter"], weather: ["clear", "rain", "snow"] }),
    );
    expect(row).toMatchObject({ seasons: [], weather: [], hours: [] });
  });

  it("uses the islet hours when the planets have others", () => {
    const fish = creature("koi", 1, { hours: [[0, 6]] });
    fish.spawn.unshift({ biomes: [{ kind: "planetoid", id: "planetoid.hexia" }], hours: [[12, 14]] });
    expect(creatureRow(fish).hours).toEqual([[0, 6]]);
  });
});

describe("list cutoff", () => {
  it("shows a list whole when only one or two would be hidden", () => {
    expect([8, 10, 11].map((total) => isCut(total, 8))).toEqual([false, false, true]);
  });
});
