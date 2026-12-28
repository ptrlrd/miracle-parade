import { describe, expect, it } from "vitest";
import type { DataMention } from "./data-tables";
import { exactSource } from "./exact-source";

const n = (eng: string) => ({ eng });
const mention = (key: string, id: string, rows: DataMention["rows"], cost = "Archiboos"): DataMention => ({
  key,
  title: n(key === "season-of-snowfall" ? "Season of Snowfall" : key),
  section: { id, title: n(id), columns: [{ key: "cost", label: n(cost), type: "number" }] },
  rows,
});
const harpeno = [{ name: n("Harpeno"), ref: "neighbor.1017" }];
const reward = (ref: string) => [{ name: n("Piece"), ref }];

describe("exactSource", () => {
  it("reads the neighbor, stage and prices of a Keepsake", () => {
    const rows = [
      { neighbor: harpeno, stage: 1, cost: 8, reward: reward("furniture.1") },
      { neighbor: harpeno, stage: 2, cost: 32, repeat: 16, reward: reward("furniture.2") },
    ];
    expect(exactSource([mention("neighbor-keepsakes", "keepsakes", rows)], "furniture.2")).toEqual({
      type: "keepsake",
      neighbor: "neighbor.1017",
      stage: 2,
      cost: 32,
      repeat: 16,
      currency: n("Archiboos"),
      season: null,
      pass: false,
    });
  });

  it("knows a season Keepsake that needs the pass and has no price of its own", () => {
    const rows = [{ neighbor: harpeno, stage: 4, track: n("Travel Pass"), repeat: 5, reward: reward("furniture.3") }];
    const found = exactSource([mention("season-of-snowfall", "neighbor-keepsakes", rows, "Snowspring Archiboos")], "furniture.3");
    expect(found).toMatchObject({ season: n("Season of Snowfall"), pass: true, cost: null, repeat: 5 });
  });

  it("reads the Giftarium price and its stand", () => {
    const row = (ref: string, stand: string) => ({ item: reward(ref), price: [{ name: n("Omni-Voucher"), qty: 25 }], stand: n(stand) });
    const table = mention("neighbor-services", "giftarium", [row("furniture.4", "Rotates daily"), row("furniture.5", "Always on display")]);
    expect(exactSource([table], "furniture.4")).toEqual({ type: "giftarium", price: 25, currency: n("Omni-Voucher"), stand: "daily" });
    expect(exactSource([table], "furniture.5")).toMatchObject({ stand: "fixed" });
  });

  it("reads how many sales a Trading Rack takes, zero included", () => {
    const table = mention("neighbor-services", "trading-racks", [
      { rack: reward("furniture.6"), sales: 0 },
      { rack: reward("furniture.7"), sales: 30 },
    ]);
    expect(exactSource([table], "furniture.6")).toEqual({ type: "rack", sales: 0 });
    expect(exactSource([table], "furniture.7")).toEqual({ type: "rack", sales: 30 });
  });

  it("says nothing for a row about another piece, another table or a nameless giver", () => {
    const rows = [{ neighbor: harpeno, stage: 2, cost: 32, reward: reward("furniture.2") }];
    expect(exactSource([mention("neighbor-keepsakes", "keepsakes", rows)], "furniture.9")).toBeNull();
    expect(exactSource([mention("shops", "keepsakes", rows)], "furniture.2")).toBeNull();
    const nameless = [{ neighbor: [{ name: n("Someone") }], stage: 2, cost: 32, reward: reward("furniture.2") }];
    expect(exactSource([mention("neighbor-keepsakes", "keepsakes", nameless)], "furniture.2")).toBeNull();
  });
});
