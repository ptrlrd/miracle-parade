import { describe, expect, it } from "vitest";
import { hasRecordedSize, readSizeRows, sizeScale } from "./creature-sizes";

const icon = (ref: string) => (ref === "known" ? "/known.webp" : null);

const creature = (name: string, ref = "known") => [{ name: { eng: name, fra: `${name} fr` }, ref }];

describe("creature sizes", () => {
  it("reads a recorded range with the localized name and icon", () => {
    const [row] = readSizeRows([{ creature: creature("Carp"), min: 10, max: 40 }], "fra", icon);
    expect(row).toMatchObject({ label: "Carp fr", icon: "/known.webp", range: { min: 10, max: 40 } });
  });

  it("keeps a creature whose max is null or min is missing, without a range", () => {
    const rows = readSizeRows(
      [
        { creature: creature("Carp"), min: 10, max: null },
        { creature: creature("Eel"), max: 30 },
        { creature: creature("Trout"), min: 5, max: 9 },
      ],
      "eng",
      icon,
    );
    expect(rows.map((row) => [row.label, row.range])).toEqual([
      ["Carp", null],
      ["Eel", null],
      ["Trout", { min: 5, max: 9 }],
    ]);
  });

  it("treats a max below the min as not recorded", () => {
    const [row] = readSizeRows([{ creature: creature("Carp"), min: 20, max: 10 }], "eng", icon);
    expect(row.range).toBeNull();
  });

  it("drops only rows with no creature at all and keeps keys unique", () => {
    const rows = readSizeRows(
      [
        { min: 1, max: 2 },
        { creature: creature("Carp"), min: 1, max: 2 },
        { creature: creature("Carp"), min: 1, max: 2 },
      ],
      "eng",
      icon,
    );
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.key)).size).toBe(2);
  });

  it("scales to the largest recorded max and never below 1", () => {
    const rows = readSizeRows(
      [
        { creature: creature("A"), min: 1, max: 80 },
        { creature: creature("B"), min: 1 },
      ],
      "eng",
      icon,
    );
    expect(sizeScale(rows)).toBe(80);
    expect(sizeScale([])).toBe(1);
  });

  it("reports whether any size is recorded", () => {
    expect(hasRecordedSize([])).toBe(false);
    expect(hasRecordedSize(readSizeRows([{ creature: creature("A") }], "eng", icon))).toBe(false);
    expect(hasRecordedSize(readSizeRows([{ creature: creature("A"), min: 1, max: 2 }], "eng", icon))).toBe(true);
  });
});

describe("malformed rows", () => {
  it("reads creatures whose names or refs are not text", () => {
    const rows = [
      { creature: [{ name: { eng: 5, fra: ["x"] }, ref: 8 }], min: 1, max: 2 },
      { creature: [{ name: 4 }], min: "1", max: null },
      { creature: "x" },
    ] as never;
    const sizes = readSizeRows(rows, "eng", icon);
    expect(sizes).toHaveLength(2);
    for (const row of sizes) {
      expect(typeof row.label).toBe("string");
      expect(row.icon).toBeNull();
    }
    expect(sizes[1].range).toBeNull();
  });
});
