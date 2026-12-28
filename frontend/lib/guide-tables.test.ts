import { describe, expect, it } from "vitest";
import type { ShownColumn } from "@/lib/data-view";
import { writtenInText } from "@/lib/guide-tables";

const column = (key: string, type: ShownColumn["type"] = "text"): ShownColumn => ({ key, label: key, type });
const HOUSES = `Text

| Level | House | Storage |
|---|---|---|
| 1 | Grasstop Grotto | 50 |
| 2 | [Small Cottage](/x) | 100 |

More text`;
const houses = { columns: [column("level", "number"), column("house"), column("storage", "number")], rows: [[1, "Grasstop Grotto", 50], [2, "Small Cottage", 100]] };

describe("tables a guide already has in its text", () => {
  it("finds the same table by its row names", () => {
    expect(writtenInText(houses, HOUSES)).toBe(true);
  });

  it("finds rows the text groups together", () => {
    const text = "| Weather | Group |\n|---|---|\n| Sunny, Mostly Sunny | Fair |";
    expect(writtenInText({ columns: [column("weather"), column("group")], rows: [["Sunny", "Fair"], ["Mostly Sunny", "Fair"]] }, text)).toBe(true);
  });

  it("keeps a table that has a column the text leaves out", () => {
    const wider = { columns: [...houses.columns, column("cost", "number")], rows: houses.rows.map((row) => [...row, 5]) };
    expect(writtenInText(wider, HOUSES)).toBe(false);
  });

  it("keeps a table with a row the text leaves out", () => {
    expect(writtenInText({ ...houses, rows: [...houses.rows, [3, "Charming Cottage", 150]] }, HOUSES)).toBe(false);
  });

  it("keeps a table the text only mentions in prose", () => {
    expect(writtenInText(houses, "Grasstop Grotto comes before Small Cottage.")).toBe(false);
  });
});
