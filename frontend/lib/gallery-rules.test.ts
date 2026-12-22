import { describe, expect, it } from "vitest";
import type { SizeRow } from "@/lib/creature-sizes";
import { rankedSizes, withNamedRefs } from "./gallery-rules";

const size = (label: string, range: SizeRow["range"]): SizeRow => ({ key: label, ref: null, label, icon: null, range });

describe("rankedSizes", () => {
  it("puts the largest first, breaks ties by the smallest size and keeps unrecorded sizes last", () => {
    const ranked = rankedSizes([
      size("none", null),
      size("small", { min: 1, max: 5 }),
      size("tied low", { min: 2, max: 9 }),
      size("tied high", { min: 4, max: 9 }),
      size("big", { min: 3, max: 90 }),
    ]);
    expect(ranked.map((row) => row.label)).toEqual(["big", "tied high", "tied low", "small", "none"]);
  });

  it("keeps the given order for equal sizes", () => {
    const ranked = rankedSizes([size("a", { min: 1, max: 2 }), size("b", { min: 1, max: 2 })]);
    expect(ranked.map((row) => row.label)).toEqual(["a", "b"]);
  });
});

describe("withNamedRefs", () => {
  it("links an item by its item number when the name finds nothing", () => {
    const rows = withNamedRefs([{ fertilizer: [{ name: { eng: "Mix" }, itemId: 7 }] }], ["fertilizer"], (_, id) =>
      id === 7 ? "item.7" : undefined,
    );
    expect(rows[0].fertilizer).toEqual([{ name: { eng: "Mix" }, itemId: 7, ref: "item.7" }]);
  });

  it("links an unlinked item by its English name and leaves the rest alone", () => {
    const rows = withNamedRefs(
      [
        {
          reward: [
            { name: { eng: "Lucasprout" }, qty: 10 },
            { name: { eng: "Title: Fledgling" } },
            { name: { eng: "Moss" }, ref: "item.9" },
          ],
        },
      ],
      ["reward"],
      (name) => (name === "lucasprout" ? "item.1" : undefined),
    );
    expect(rows[0].reward).toEqual([
      { name: { eng: "Lucasprout" }, qty: 10, ref: "item.1" },
      { name: { eng: "Title: Fledgling" } },
      { name: { eng: "Moss" }, ref: "item.9" },
    ]);
  });
});
