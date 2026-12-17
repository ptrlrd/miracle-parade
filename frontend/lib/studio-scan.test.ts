import { describe, expect, it } from "vitest";
import { readManifest, type CharacterManifest } from "./character";
import { checkedRefs, piecesToWear, scanRows } from "./studio-scan";

function piece(slot: string) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null };
}

const manifest = readManifest({
  body: { file: "body.glb" },
  slots: [
    { id: "top", label: { eng: "Top" } },
    { id: "bottom", label: { eng: "Bottom" } },
    { id: "hat", label: { eng: "Hat" } },
  ],
  pieces: { "1": piece("top"), "2": piece("top"), "3": piece("bottom"), "4": piece("hat") },
  sets: [],
}) as CharacterManifest;

describe("scanRows", () => {
  it("maps clothing refs to manifest pieces and slots", () => {
    const rows = scanRows(manifest, [{ ref: "clothing.3", sure: true }]);
    expect(rows[0].piece?.id).toBe(3);
    expect(rows[0].slot).toBe("bottom");
  });

  it("marks pieces without a 3D model", () => {
    const rows = scanRows(manifest, [
      { ref: "clothing.999", sure: true },
      { ref: "furniture.1", sure: true },
    ]);
    expect(rows.map((row) => row.piece)).toEqual([null, null]);
    expect(rows.map((row) => row.slot)).toEqual([null, null]);
  });

  it("checks sure pieces with a model and leaves uncertain and model-less ones unchecked", () => {
    const rows = scanRows(manifest, [
      { ref: "clothing.1", sure: true },
      { ref: "clothing.3", sure: false },
      { ref: "clothing.999", sure: true },
    ]);
    expect(rows.map((row) => row.checked)).toEqual([true, false, false]);
    expect([...checkedRefs(rows)]).toEqual(["clothing.1"]);
  });

  it("lists a ref once", () => {
    const rows = scanRows(manifest, [
      { ref: "clothing.1", sure: false },
      { ref: "clothing.1", sure: true },
    ]);
    expect(rows).toHaveLength(1);
  });
});

describe("piecesToWear", () => {
  const rows = scanRows(manifest, [
    { ref: "clothing.1", sure: true },
    { ref: "clothing.3", sure: true },
    { ref: "clothing.2", sure: true },
    { ref: "clothing.999", sure: true },
  ]);

  it("keeps one piece per slot and lets the later pick replace the earlier", () => {
    const worn = piecesToWear(rows, new Set(["clothing.1", "clothing.2", "clothing.3"]));
    expect(worn.map((each) => each.id)).toEqual([3, 2]);
  });

  it("ignores unchecked rows and pieces with no model", () => {
    const worn = piecesToWear(rows, new Set(["clothing.1", "clothing.999"]));
    expect(worn.map((each) => each.id)).toEqual([1]);
  });

  it("wears nothing when nothing is checked", () => {
    expect(piecesToWear(rows, new Set())).toEqual([]);
  });
});
