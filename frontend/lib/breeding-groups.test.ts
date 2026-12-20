import { describe, expect, it } from "vitest";
import { groupPairings, shownGroupCount } from "./breeding-groups";

const icon = (ref: string) => `/${ref}.webp`;
const flower = (name: string) => [{ name: { eng: name, fra: `${name} fr` }, ref: name.toLowerCase() }];

const pair = (species: string | null, a: string, b: string, result: string) => ({
  ...(species ? { species: { eng: species, fra: `${species} fr` } } : {}),
  parentA: flower(a),
  parentB: flower(b),
  result: flower(result),
});

describe("breeding groups", () => {
  it("groups pairings by species in first-seen order with localized labels", () => {
    const groups = groupPairings(
      [pair("Rose", "Red", "White", "Pink"), pair("Lily", "A", "B", "C"), pair("Rose", "Pink", "Pink", "Blue")],
      "fra",
      icon,
      "Other",
    );
    expect(groups.map((group) => [group.label, group.rows.length])).toEqual([
      ["Rose fr", 2],
      ["Lily fr", 1],
    ]);
    expect(groups[0].rows[0].a).toEqual({ key: "Red", label: "Red fr", icon: "/red.webp" });
  });

  it("puts pairings with no species under a last Other group", () => {
    const groups = groupPairings(
      [pair(null, "A", "B", "C"), pair("Rose", "Red", "White", "Pink"), pair(null, "D", "E", "F")],
      "eng",
      icon,
      "Other",
    );
    expect(groups.map((group) => [group.label, group.rows.length])).toEqual([
      ["Rose", 1],
      ["Other", 2],
    ]);
  });

  it("adds no Other group when every pairing has a species", () => {
    const groups = groupPairings([pair("Rose", "Red", "White", "Pink")], "eng", icon, "Other");
    expect(groups.map((group) => group.label)).toEqual(["Rose"]);
  });

  it("keeps ids and row keys unique", () => {
    const groups = groupPairings(
      [pair("Rose", "Red", "White", "Pink"), pair("Rose", "Red", "White", "Pink"), pair(null, "A", "B", "C")],
      "eng",
      icon,
      "Other",
    );
    expect(new Set(groups.map((group) => group.id)).size).toBe(groups.length);
    expect(new Set(groups[0].rows.map((row) => row.key)).size).toBe(2);
  });

  it("shows whole groups until enough pairings are on screen", () => {
    const groups = groupPairings(
      [
        pair("Rose", "A", "B", "C"),
        pair("Rose", "A", "B", "D"),
        pair("Lily", "A", "B", "C"),
        pair("Lily", "A", "B", "D"),
        pair("Daisy", "A", "B", "C"),
      ],
      "eng",
      icon,
      "Other",
    );
    expect(shownGroupCount(groups, 1)).toBe(1);
    expect(shownGroupCount(groups, 3)).toBe(2);
    expect(shownGroupCount(groups, 99)).toBe(3);
    expect(shownGroupCount([], 12)).toBe(0);
  });
});

describe("malformed and colliding rows", () => {
  it("gives species whose names slug alike different ids", () => {
    const groups = groupPairings(
      [pair("Rose Red", "A", "B", "C"), pair("Rose-Red", "A", "B", "D"), pair("Rose!Red", "A", "B", "E")],
      "eng",
      icon,
      "Other",
    );
    expect(groups).toHaveLength(3);
    expect(new Set(groups.map((group) => group.id)).size).toBe(3);
  });

  it("keeps a species named like the fallback group apart from it", () => {
    const groups = groupPairings([pair("Other Species", "A", "B", "C"), pair(null, "A", "B", "D")], "eng", icon, "Other");
    expect(new Set(groups.map((group) => group.id)).size).toBe(2);
  });

  it("survives names that are numbers, arrays or objects", () => {
    const rows = [
      { species: { eng: 7 }, parentA: [{ name: { eng: ["x"] }, ref: 3 }], parentB: [null], result: [{ name: 4 }] },
      { species: { eng: ["Rose"], fra: { a: 1 } }, parentA: "x", parentB: 9, result: null },
    ] as never;
    const groups = groupPairings(rows, "eng", icon, "Other");
    expect(groups).toHaveLength(1);
    expect(groups[0].rows).toHaveLength(2);
    expect(typeof groups[0].label).toBe("string");
    for (const row of groups[0].rows) {
      for (const flower of [row.a, row.b, row.result]) {
        expect(typeof flower.label).toBe("string");
        expect(flower.icon).toBeNull();
      }
    }
  });
});
