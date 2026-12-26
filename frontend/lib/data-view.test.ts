import { describe, expect, it } from "vitest";
import type { DataCell, DataColumn } from "@/lib/data-tables";
import { shownTable } from "@/lib/data-view";

const number = (key: string): DataColumn => ({ key, label: { eng: key }, type: "number" });
const items = (key: string): DataColumn => ({ key, label: { eng: key }, type: "items" });

function amountIn(columns: DataColumn[], row: Record<string, DataCell>, key: string): number | undefined {
  const at = columns.findIndex((column) => column.key === key);
  const cell = shownTable(columns, [row], "eng", () => undefined).rows[0][at];
  return Array.isArray(cell) ? cell[0].qty : undefined;
}

describe("amounts in tables", () => {
  it.each([4, 7, 10])("keeps 10 Lucasprout on Keepsake stage %i", (stage) => {
    const row = { stage, cost: stage === 4 || stage === 7 ? 10 : 20, reward: [{ name: { eng: "Lucasprout" }, qty: 10 }] };
    expect(amountIn([number("stage"), number("cost"), items("reward")], row, "reward")).toBe(10);
  });

  it("keeps the reward for 5 Omnidex entries", () => {
    const row = { entries: 5, reward: [{ name: { eng: "Omni-Voucher" }, qty: 5 }] };
    expect(amountIn([number("entries"), items("reward")], row, "reward")).toBe(5);
  });

  it("keeps the cost of Starboat step 5", () => {
    const row = { step: 5, cost: [{ name: { eng: "Wandering Star" }, qty: 5 }] };
    expect(amountIn([number("step"), items("cost")], row, "cost")).toBe(5);
  });

  it.each([["qty", "item"], ["amount", "pack"]])("doesn't repeat an amount its own %s column shows", (key, item) => {
    const row = { [key]: 60, [item]: [{ name: { eng: "Starberry" }, qty: 60 }] };
    expect(amountIn([items(item), number(key)], row, item)).toBeUndefined();
  });
});
