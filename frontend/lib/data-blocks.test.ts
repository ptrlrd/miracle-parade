import { describe, expect, it } from "vitest";
import { leadWith, type LoadedSection } from "./data-blocks";

const SECTION: Pick<LoadedSection, "columns" | "rows"> = {
  columns: [
    { key: "number", label: "No.", type: "number" },
    { key: "name", label: "Name", type: "text" },
    { key: "size", label: "Size", type: "text" },
  ],
  rows: [[6, "Thicket", "4 x 4"]],
};

describe("leading column", () => {
  it("moves the chosen column to the front in every row", () => {
    const led = leadWith(SECTION, "name");
    expect(led.columns.map((column) => column.key)).toEqual(["name", "number", "size"]);
    expect(led.rows).toEqual([["Thicket", 6, "4 x 4"]]);
  });

  it("leaves the table alone when it already leads or the column is missing", () => {
    expect(leadWith(SECTION, "number").columns).toBe(SECTION.columns);
    expect(leadWith(SECTION, "nope").columns).toBe(SECTION.columns);
  });
});
