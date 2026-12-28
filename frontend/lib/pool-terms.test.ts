import { describe, expect, it } from "vitest";
import type { DataSection, DataTable } from "@/lib/data-tables";
import { exactChances, exchangeRate, poolTerms, withExactChances } from "@/lib/pool-terms";

const section = (id: string, rows: object[]) => ({ id, title: {}, columns: [], rows }) as unknown as DataSection;
const bundle = (qty: number, chance: number) => ({ item: [{ qty, name: { eng: "Yarn" } }], qty, chance });
const pool = section("pool-1", [[100, 2], [24, 2.6], [22, 2.6], [20, 2.6], [8, 22.5], [7, 22.5], [6, 22.5], [5, 22.5]].map(([qty, chance]) => bundle(qty, chance)));
const sold = (ref: string, price: number) => ({ item: [{ ref, name: { eng: ref } }], price, currency: [{ name: { eng: "Yarn" } }] });
const exchange = section("exchange-1", [sold("clothing.1", 200), sold("clothing.2", 45), sold("clothing.3", 45), sold("recipe.1", 70)]);

describe("the terms of a pool that pays a currency", () => {
  it("restores the chance the table cuts to one decimal", () => {
    const [, cut] = exactChances(pool.rows);
    expect(cut).toBeCloseTo(8 / 3);
    expect(exactChances(pool.rows).reduce((sum, chance) => sum + chance, 0)).toBeCloseTo(100);
    expect(withExactChances(pool).rows.map((row) => row.chance)).toEqual([2, 2.67, 2.67, 2.67, 22.5, 22.5, 22.5, 22.5]);
  });

  it("leaves chances alone when the rest does not explain the cut", () => {
    expect(exactChances([bundle(1, 2.6), bundle(2, 50)])).toEqual([2.6, 50]);
  });

  it("groups bundles by chance and pieces by price, without the recipe cards", () => {
    const terms = poolTerms(pool, exchange)!;
    expect([terms.min, terms.max, terms.count, terms.total]).toEqual([5, 100, 3, 290]);
    expect(terms.bundles.map(({ amounts, total }) => [amounts, Math.round(total)])).toEqual([[[100], 2], [[24, 22, 20], 8], [[8, 7, 6, 5], 90]]);
    expect(terms.prices.map(({ price, items }) => [price, items.length])).toEqual([[200, 1], [45, 2]]);
  });

  it("has nothing to say about a pool that gives pieces", () => {
    expect(poolTerms(section("pool-2", [{ item: [{ ref: "clothing.1", name: { eng: "Dress" } }], qty: 1 }]), exchange)).toBeNull();
    expect(poolTerms(undefined, undefined)).toBeNull();
  });

  it("reads what one whistle costs", () => {
    const row = { from: [{ name: { eng: "Sea Whistle" } }], to: [{ name: { eng: "Lucasprout" } }], rate: 60 };
    const table = { sections: [section("exchange", [row])] } as unknown as DataTable;
    expect(exchangeRate(table, "Sea Whistle", "Lucasprout")).toBe(60);
    expect(exchangeRate(table, "Curio Sea Whistle", "Lucasprout")).toBeNull();
    expect(exchangeRate(null, "Sea Whistle", "Lucasprout")).toBeNull();
  });
});
