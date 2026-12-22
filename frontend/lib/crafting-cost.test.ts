import { describe, expect, it } from "vitest";
import { FIXTURES } from "@/fixtures";
import { materialsWorth } from "@/lib/crafting-cost";
import type { Entity } from "@/types/game-data";

const priced = (price: number | null): Entity =>
  ({ ...FIXTURES.forage[0], sellPrice: { value: price } }) as Entity;

describe("what the materials of a craft sell for", () => {
  it("adds every material's sell price times its quantity", () => {
    expect(materialsWorth([{ qty: 5 }, { qty: 2 }], [priced(12), priced(30)])).toBe(120);
  });

  it("leaves the total out when any material has no price", () => {
    expect(materialsWorth([{ qty: 5 }, { qty: 2 }], [priced(12), priced(null)])).toBeNull();
    expect(materialsWorth([{ qty: 1 }], [FIXTURES.neighbor[0]])).toBeNull();
  });

  it("leaves the total out when a material could not be found", () => {
    expect(materialsWorth([{ qty: 5 }, { qty: 2 }], [priced(12), null])).toBeNull();
    expect(materialsWorth([{ qty: 5 }, { qty: 2 }], [priced(12)])).toBeNull();
  });

  it("leaves the total out for an empty list or a bad quantity", () => {
    expect(materialsWorth([], [])).toBeNull();
    expect(materialsWorth([{ qty: 0 }], [priced(12)])).toBeNull();
    expect(materialsWorth([{ qty: Number.NaN }], [priced(12)])).toBeNull();
  });

  it("counts a free material as zero", () => {
    expect(materialsWorth([{ qty: 3 }, { qty: 1 }], [priced(0), priced(7)])).toBe(7);
  });
});
