import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/components/data/StackedTable", () => ({ StackedTable: () => null }));

import type { LoadedSection } from "@/lib/data-blocks";
import { asPayment } from "./currency-tables";

const words = { get: "You get", pay: "You pay" };
const section = (id: string): LoadedSection => ({
  id,
  title: "Exchange rates",
  columns: [
    { key: "from", label: "From", type: "items" },
    { key: "to", label: "To", type: "items" },
    { key: "rate", label: "Rate", type: "number" },
  ],
  rows: [[[{ name: "Sea Whistle" }], [{ name: "Lucasprout" }], 60]],
  source: { id, title: {}, columns: [], rows: [] },
});

describe("exchange rates", () => {
  it("says one whistle costs sixty Lucasprouts, not the other way round", () => {
    const shown = asPayment(section("exchange"), words);
    expect(shown.columns.map((column) => column.label)).toEqual(["You get", "You pay"]);
    expect(shown.rows).toEqual([[[{ name: "Sea Whistle" }], [{ name: "Lucasprout", qty: 60 }]]]);
  });

  it("leaves other currency tables as they are", () => {
    expect(asPayment(section("packs"), words)).toEqual(section("packs"));
  });
});
