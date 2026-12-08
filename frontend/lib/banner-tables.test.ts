import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { bannerParts } from "./banner-tables";

const section = (id: string) => ({ id, title: { eng: id }, columns: [], rows: [] });
const pools: DataTable = {
  title: { eng: "Pools" },
  sections: [section("pool-1"), section("pool-2"), section("exchange-1")],
};
const tables = new Map<string, DataTable | null>([
  ["pools", pools],
  ["gone", null],
]);

describe("bannerParts", () => {
  it("keeps the named sections in the banner's own order", () => {
    const parts = bannerParts(
      [
        { table: "pools", section: "exchange-1" },
        { table: "pools", section: "pool-1" },
      ],
      tables,
    );
    expect(parts.map((part) => part.section.id)).toEqual(["exchange-1", "pool-1"]);
    expect(parts.map((part) => part.table)).toEqual(["pools", "pools"]);
  });

  it("skips a table that did not load and a section the table does not have", () => {
    const parts = bannerParts(
      [
        { table: "gone", section: "pool-1" },
        { table: "never-asked", section: "pool-1" },
        { table: "pools", section: "pool-9" },
        { table: "pools", section: "pool-2" },
      ],
      tables,
    );
    expect(parts.map((part) => part.section.id)).toEqual(["pool-2"]);
  });

  it("has nothing to show for a banner with no tables", () => {
    expect(bannerParts([], tables)).toEqual([]);
  });
});
