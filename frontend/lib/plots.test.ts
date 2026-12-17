import { describe, expect, it } from "vitest";
import { parsePlots } from "./plots";

const TOMATO = "T /gallery/tomato 30220_tomato.webp Tomato";
const MELON = "M /gallery/melon 120008_melon.webp Melon";

describe("parsePlots", () => {
  it("reads the kinds, then one row of plots per line", () => {
    const plots = parsePlots(`${TOMATO}\n${MELON}\n---\nT M\nM T`);
    expect(plots?.kinds.map((kind) => kind.label)).toEqual(["Tomato", "Melon"]);
    expect(plots?.rows.map((row) => row.map((kind) => kind.key))).toEqual([
      ["T", "M"],
      ["M", "T"],
    ]);
    expect(plots?.kinds[0].icon).toBe(
      "https://cdn.miracleparade.com/icons/30220_tomato.webp",
    );
  });

  it("keeps labels with spaces", () => {
    const plots = parsePlots(
      "P /gallery/plump-tomato 30222_plump.webp Plump Tomato\n---\nP",
    );
    expect(plots?.kinds[0].label).toBe("Plump Tomato");
  });

  it("refuses icons and links that leave the site", () => {
    expect(
      parsePlots("T /gallery/tomato https://example.com/a.webp Tomato\n---\nT"),
    ).toBeNull();
    expect(
      parsePlots("T //example.com 30220_tomato.webp Tomato\n---\nT"),
    ).toBeNull();
    expect(
      parsePlots("T https://example.com 30220_tomato.webp Tomato\n---\nT"),
    ).toBeNull();
  });

  it("refuses a grid with an unknown plot or no rows", () => {
    expect(parsePlots(`${TOMATO}\n---\nT X`)).toBeNull();
    expect(parsePlots(`${TOMATO}\n---`)).toBeNull();
    expect(parsePlots("T T\nT T")).toBeNull();
  });
});
