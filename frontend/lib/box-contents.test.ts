import { describe, expect, it } from "vitest";
import { boxContents } from "@/lib/box-contents";
import type { DataTable } from "@/lib/data-tables";

const row = (box: string, item: string, chance: number) => ({ box: [{ ref: box, name: {} }], item: [{ ref: item, name: {} }], chance });

describe("what a box holds", () => {
  it("lists only that box, likeliest first", () => {
    const table: DataTable = {
      title: {},
      sections: [{ id: "box-contents", title: {}, columns: [], rows: [row("item.1", "clothing.1", 2.63), row("item.1", "clothing.2", 10.53), row("item.2", "clothing.3", 50)] }],
    };
    expect(boxContents(table, "item.1")).toEqual([
      { id: "clothing.2", chance: 10.53 },
      { id: "clothing.1", chance: 2.63 },
    ]);
    expect(boxContents(null, "item.1")).toEqual([]);
  });
});
