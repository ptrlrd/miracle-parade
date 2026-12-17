import { describe, expect, it } from "vitest";
import { readManifest, type CharacterManifest } from "./character";
import type { LookScan, LookScanItem } from "./editor-api";
import { LatestRequest } from "./latest-request";
import {
  changedCount,
  defaultChecked,
  nearestSwatch,
  piecesToWear,
  scanRows,
  skinSwatch,
  swatchesToSet,
} from "./studio-scan";

function piece(slot: string) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null };
}

const manifest = readManifest({
  body: { file: "body.glb" },
  slots: [
    { id: "top", label: { eng: "Top" } },
    { id: "bottom", label: { eng: "Bottom" } },
    { id: "hat", label: { eng: "Hat" } },
    { id: "hair", label: { eng: "Hair" } },
    { id: "eyes", label: { eng: "Eyes" } },
    { id: "eyebrows", label: { eng: "Brows" } },
  ],
  pieces: {
    "1": piece("top"),
    "2": piece("top"),
    "3": piece("bottom"),
    "4": piece("hat"),
    "5": piece("hair"),
    "6": piece("eyes"),
    "7": piece("eyebrows"),
  },
  sets: [],
  skins: [
    { id: "a", name: { eng: "#1" }, color: "#f0d0b0" },
    { id: "b", name: { eng: "#7" }, color: "#a06040" },
  ],
  hairColors: [
    { id: "red", name: { eng: "Red" }, color: "#c03020" },
    { id: "blue", name: { eng: "Blue" }, color: "#2030c0" },
  ],
  eyeColors: [{ id: "gray", name: { eng: "Gray" }, color: "#9090b0" }],
}) as CharacterManifest;

function item(over: Partial<LookScanItem>): LookScanItem {
  return {
    how: "name",
    tab: "top",
    slot: "top",
    name: "",
    label: "Label",
    sure: true,
    confidence: 0.95,
    refs: ["clothing.1"],
    setPieces: null,
    ...over,
  };
}

function found(over: Partial<LookScan>): LookScan {
  return { id: "x", pictures: [], items: [], skin: null, colors: [], unmatched: [], ...over };
}

describe("scanRows", () => {
  it("maps refs to manifest pieces and shows how each was found", () => {
    const rows = scanRows(manifest, found({ items: [item({ how: "icon" }), item({ how: "visual", sure: false, slot: "bottom", refs: ["clothing.3"] })] }));
    expect(rows.map((row) => [row.how, row.pieces[0]?.id, row.checked])).toEqual([
      ["icon", 1, true],
      ["visual", 3, false],
    ]);
  });

  it("picks the candidate whose slot fits the kind", () => {
    const rows = scanRows(manifest, found({ items: [item({ slot: "eyebrows", tab: "eyebrows", refs: ["clothing.6", "clothing.7"] })] }));
    expect(rows[0].pieces[0].id).toBe(7);
  });

  it("applies a whole set and lists a name with no model as unresolved text", () => {
    const rows = scanRows(
      manifest,
      found({
        items: [
          item({ slot: "sets", tab: "sets", setPieces: ["clothing.4", "clothing.1", "clothing.999"], refs: ["outfit-set.s"] }),
          item({ refs: ["clothing.999"] }),
        ],
      }),
    );
    expect(rows[0].kind).toBe("set");
    expect(rows[0].pieces.map((one) => one.id)).toEqual([4, 1]);
    expect(rows[1].pieces).toEqual([]);
    expect(rows[1].checked).toBe(false);
  });

  it("finds a skin tone by its number and a color by the nearest swatch", () => {
    expect(skinSwatch(manifest, 7)?.id).toBe("b");
    expect(skinSwatch(manifest, 1)?.id).toBe("a");
    expect(nearestSwatch(manifest.hairColors, "#d03828")?.id).toBe("red");
    expect(nearestSwatch(manifest.hairColors, "nonsense")).toBeNull();
    const rows = scanRows(manifest, found({ skin: 7, colors: [{ target: "hair", hex: "#2838b8" }] }));
    expect(rows.map((row) => [row.kind, row.swatch?.id, row.checked])).toEqual([
      ["skin", "b", true],
      ["color", "blue", false],
    ]);
  });
});

describe("applying", () => {
  const rows = scanRows(
    manifest,
    found({
      items: [item({ refs: ["clothing.1"] }), item({ refs: ["clothing.2"], how: "visual", sure: false }), item({ slot: "hat", tab: "hat", refs: ["clothing.4"] })],
      skin: 7,
    }),
  );

  it("wears one piece per slot and keeps what was not scanned", () => {
    const wear = piecesToWear(rows, new Set(rows.map((row) => row.key)));
    expect(wear.map((one) => one.id).sort()).toEqual([2, 4]);
    expect(swatchesToSet(rows, defaultChecked(rows)).map((swatch) => swatch.id)).toEqual(["b"]);
  });

  it("counts the rows the player unchecked", () => {
    const checked = defaultChecked(rows);
    const first = rows[0].key;
    checked.delete(first);
    expect(changedCount(rows, checked)).toBe(1);
  });
});

describe("LatestRequest", () => {
  it("only lets the newest request count and aborts the older one", () => {
    const requests = new LatestRequest();
    const first = requests.begin();
    const second = requests.begin();
    expect(first.signal.aborted).toBe(true);
    expect(requests.isCurrent(first.id)).toBe(false);
    expect(requests.isCurrent(second.id)).toBe(true);
    requests.cancel();
    expect(requests.isCurrent(second.id)).toBe(false);
  });
});
