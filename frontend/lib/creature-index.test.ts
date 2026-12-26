import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

import type { DataTable } from "@/lib/data-tables";
import type { Critter, SpawnRule } from "@/types/game-data";
import { sameShadow, sharesPlace, sketchCreatures, whileThere } from "./creature-index";

const HEXIA = "planetoid.hexia";
const TAFFEH = "planetoid.tafa";
const STARSEA = "planetoid.starsea";

let number = 0;
const creature = (
  slug: string,
  price: number,
  places: string[],
  rule: Partial<SpawnRule> = {},
  more: Partial<Critter> = {},
) =>
  ({
    id: `critter.${slug}`,
    kind: "critter",
    catalogNo: ++number,
    category: "bug",
    habitat: "Air",
    sellPrice: { value: price },
    spawn: [{ biomes: places.map((id) => ({ kind: "planetoid", id })), ...rule }],
    ...more,
  }) as unknown as Critter;
const islets = (rows: Record<string, string[]>) =>
  ({
    title: {},
    sections: [
      {
        id: "zone",
        title: {},
        columns: [],
        rows: Object.entries(rows).map(([name, slugs]) => ({
          islet: { eng: name },
          creatures: slugs.map((slug) => ({ ref: `critter.${slug}`, name: {} })),
        })),
      },
    ],
  }) as DataTable;
const slugs = (ids: string[]) => ids.map((id) => id.replace("critter.", ""));

describe("what else is out", () => {
  it("puts creatures that are always there with it first, then partial overlaps, each by price", () => {
    const list = sketchCreatures(
      [
        creature("stag", 169, [TAFFEH]),
        creature("tiger", 16, [HEXIA, TAFFEH]),
        creature("morpho", 185, [TAFFEH], { seasons: ["spring", "summer"] }),
        creature("hedge-blue", 37, [TAFFEH]),
        creature("rainy", 16, [TAFFEH], { weather: ["rain"] }),
        creature("firefly", 90, [TAFFEH], { hours: [[18, 6]] }),
        creature("hexian", 500, [HEXIA]),
        creature("grounded", 400, [TAFFEH], {}, { habitat: "Meadow" }),
        creature("fish", 300, [TAFFEH], {}, { category: "fish" }),
      ],
      null,
    );
    expect(slugs(whileThere(list, "critter.stag"))).toEqual(["hedge-blue", "tiger", "rainy", "morpho", "firefly"]);
  });

  it("stops at six", () => {
    const many = Array.from({ length: 9 }, (_, at) => creature(`bug-${at}`, at, [HEXIA]));
    expect(whileThere(sketchCreatures(many, null), many[0].id)).toHaveLength(6);
  });

  it("leaves out a creature that is never out at the same time", () => {
    const list = sketchCreatures(
      [
        creature("night", 1, [HEXIA], { hours: [[18, 6]] }),
        creature("day", 1, [HEXIA], { hours: [[6, 18]] }),
        creature("late", 1, [HEXIA], { hours: [[4, 7]] }),
      ],
      null,
    );
    expect(slugs(whileThere(list, "critter.night"))).toEqual(["late"]);
  });

  it("keeps fish of the same shadow group that overlap in place and season", () => {
    const fish = (slug: string, price: number, places: string[], rule: Partial<SpawnRule> = {}) =>
      creature(slug, price, places, rule, { category: "fish" });
    const list = sketchCreatures(
      [
        fish("danio", 37, [HEXIA], { seasons: ["spring", "summer"] }),
        fish("puffer", 37, [HEXIA, TAFFEH], { seasons: ["summer"] }),
        fish("barb", 43, [HEXIA]),
        fish("zebrafish", 43, [HEXIA], { seasons: ["winter"] }),
        fish("tetra", 37, [TAFFEH]),
        fish("giant", 200, [HEXIA]),
      ],
      null,
    );
    const group = ["danio", "puffer", "barb", "zebrafish", "tetra"].map((slug) => `critter.${slug}`);
    expect(slugs(sameShadow(list, "critter.danio", group))).toEqual(["barb", "puffer"]);
  });
});

describe("sharing a place in the Starsea", () => {
  const table = islets({ "Night Bamboo Islet": ["koi", "carp"], "Cactus Islet": ["tetra"] });
  const [koi, carp, tetra, everyday, unnamed] = sketchCreatures(
    [
      creature("koi", 1, [STARSEA]),
      creature("carp", 1, [STARSEA]),
      creature("tetra", 1, [STARSEA]),
      creature("everyday", 1, [HEXIA, STARSEA]),
      creature("unnamed", 1, [STARSEA]),
    ],
    table,
  );

  it("needs the same islet when both have named islets", () => {
    expect(sharesPlace(koi, carp)).toBe(true);
    expect(sharesPlace(koi, tetra)).toBe(false);
  });

  it("counts an everyday creature on any islet and does not guess for one whose islets are unknown", () => {
    expect(sharesPlace(koi, everyday)).toBe(true);
    expect(sharesPlace(koi, unnamed)).toBe(false);
  });
});
