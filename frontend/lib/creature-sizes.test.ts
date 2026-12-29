import { describe, expect, it } from "vitest";
import { hasRecordedSize, readSizeRows, sizeBand, sizeRank, sizeScale } from "./creature-sizes";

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

  it("finds a creature by its English name when the row has no link", () => {
    const rows = readSizeRows(
      [{ creature: [{ name: { eng: "Red Egg Crab" } }], min: 41, max: 50 }],
      "eng",
      icon,
      (name) => (name === "Red Egg Crab" ? "known" : null),
    );
    expect(rows[0]).toMatchObject({ ref: "known", icon: "/known.webp" });
    expect(readSizeRows([{ creature: [{ name: { eng: "Other" } }], min: 1, max: 2 }], "eng", icon)[0].ref).toBeNull();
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

describe("size rank", () => {
  const rows = readSizeRows(
    [
      { creature: creature("Carp", "a"), min: 1, max: 40 },
      { creature: creature("Eel", "b"), min: 1, max: 90 },
      { creature: creature("Trout", "c"), min: 1, max: 40 },
      { creature: creature("Minnow", "d"), min: 1 },
    ],
    "eng",
    icon,
  );

  it("ranks by largest size and ties share a rank", () => {
    expect(sizeRank(rows, "b")).toEqual({ rank: 1, count: 3 });
    expect(sizeRank(rows, "a")).toEqual({ rank: 2, count: 3 });
    expect(sizeRank(rows, "c")).toEqual({ rank: 2, count: 3 });
  });

  it("gives no rank for a creature without a recorded size or a lone creature", () => {
    expect(sizeRank(rows, "d")).toBeNull();
    expect(sizeRank(rows, "missing")).toBeNull();
    expect(sizeRank(rows.slice(0, 1), "a")).toBeNull();
    expect(sizeRank([], "a")).toBeNull();
  });

  it("names only the ends of a group and leaves its middle average", () => {
    const rows = ["a", "b", "c", "d", "e", "f"].map((ref, at) => ({
      key: ref,
      ref,
      label: ref,
      icon: null,
      range: { min: 1, max: 60 - at * 10 },
    }));
    expect(["a", "b", "c", "d", "e", "f"].map((ref) => sizeBand(rows, ref))).toEqual([
      "largest",
      "largest",
      "average",
      "average",
      "smallest",
      "smallest",
    ]);
  });

  it("puts the middle of 140 creatures in the average band", () => {
    const rows = Array.from({ length: 140 }, (_, at) => ({
      key: `r${at}`,
      ref: `r${at}`,
      label: `r${at}`,
      icon: null,
      range: { min: 1, max: 200 - at },
    }));
    expect(sizeBand(rows, "r20")).toBe("largest");
    expect(sizeBand(rows, "r69")).toBe("average");
    expect(sizeBand(rows, "r139")).toBe("smallest");
  });

  it("bands ties by how many are strictly larger or smaller, and a group of all ties is average", () => {
    const same = ["a", "b", "c"].map((ref) => ({ key: ref, ref, label: ref, icon: null, range: { min: 1, max: 10 } }));
    expect(sizeBand(same, "a")).toBe("average");
    const rows = [
      { key: "x", ref: "x", label: "x", icon: null, range: { min: 1, max: 30 } },
      { key: "y", ref: "y", label: "y", icon: null, range: { min: 1, max: 20 } },
      { key: "z", ref: "z", label: "z", icon: null, range: { min: 1, max: 20 } },
    ];
    expect(sizeBand(rows, "x")).toBe("largest");
    expect(sizeBand(rows, "y")).toBe("smallest");
    expect(sizeBand(rows, "z")).toBe("smallest");
  });

  describe("with the ties that creature sizes really have", () => {
    const group = (steps: readonly (readonly [max: number, creatures: number])[]) =>
      steps.flatMap(([max, creatures]) =>
        Array.from({ length: creatures }, (_, at) => ({
          key: `${max}-${at}`,
          ref: `${max}-${at}`,
          label: `${max}-${at}`,
          icon: null,
          range: { min: 1, max },
        })),
      );
    const insects = group([[70, 8], [60, 17], [50, 3], [48, 6], [42, 1], [38, 10], [36, 1], [34, 9], [33, 1], [30, 18], [26, 2], [24, 21]]);
    const fish = group([[300, 5], [190, 14], [180, 1], [120, 34], [80, 48], [74, 1], [50, 37]]);

    it.each([
      ["Kabuto Beetle", insects, "30-0", 57, 97],
      ["Red-Spotted Loach", fish, "80-0", 55, 140],
    ])("calls %s average, since many creatures are larger and many are smaller", (_, rows, ref, rank, count) => {
      expect(sizeRank(rows, ref)).toEqual({ rank, count });
      expect(sizeBand(rows, ref)).toBe("average");
    });

    it("still names both ends of each group", () => {
      expect([sizeBand(fish, "300-0"), sizeBand(fish, "50-36")]).toEqual(["largest", "smallest"]);
      expect([sizeBand(insects, "70-0"), sizeBand(insects, "24-20")]).toEqual(["largest", "smallest"]);
    });

    it("does not call a rank in the larger half small, however many share the smallest size", () => {
      expect(sizeBand(group([[90, 40], [20, 60]]), "20-0")).toBe("average");
    });
  });

  it("gives no band without a range, a lone creature or an unknown ref", () => {
    const rows = [
      { key: "a", ref: "a", label: "a", icon: null, range: { min: 1, max: 5 } },
      { key: "b", ref: "b", label: "b", icon: null, range: null },
    ];
    expect(sizeBand(rows, "a")).toBeNull();
    expect(sizeBand(rows, "b")).toBeNull();
    expect(sizeBand(rows, "missing")).toBeNull();
  });
});
