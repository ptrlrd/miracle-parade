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
  withPicks,
  swatchesToSet,
  toggledRows,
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
    layer: "base",
    alternatives: [],
    setPieces: null,
    ...over,
  };
}

function found(over: Partial<LookScan>): LookScan {
  return { id: "x", pictures: [], items: [], skin: null, colors: [], unmatched: [], skipped: [], ...over };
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
    expect(skinSwatch(manifest, 2)).toBeNull();
    expect(skinSwatch(manifest, 8)).toBeNull();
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

describe("alternatives and outer layers", () => {
  const guess = item({
    how: "visual",
    sure: false,
    refs: ["clothing.1"],
    alternatives: [{ ref: "clothing.2", label: "Other top" }, { ref: "clothing.999", label: "No model" }, { ref: "clothing.3", label: "Wrong slot" }],
  });

  it("keeps the first guess and offers the alternatives that fit the slot", () => {
    const [row] = scanRows(manifest, found({ items: [guess] }));
    expect(row.pieces[0].id).toBe(1);
    expect(row.choices.map((one) => one.id)).toEqual([1, 2]);
  });

  it("wears the alternative the player picked and counts it as a change", () => {
    const rows = scanRows(manifest, found({ items: [guess] }));
    const picks = { [rows[0].key]: 1 };
    const wear = piecesToWear(withPicks(rows, picks), new Set([rows[0].key]));
    expect(wear.map((one) => one.id)).toEqual([2]);
    expect(changedCount(rows, new Set([rows[0].key]), picks)).toBe(1);
    expect(changedCount(rows, new Set(), picks)).toBe(0);
  });

  it("offers a jacket over the shirt as an extra that is not worn unless chosen", () => {
    const rows = scanRows(
      manifest,
      found({ items: [item({ refs: ["clothing.1"] }), item({ layer: "outer", how: "visual", sure: true, refs: ["clothing.2"] })] }),
    );
    expect(rows.map((row) => [row.outer, row.checked])).toEqual([
      [false, true],
      [true, false],
    ]);
    expect(piecesToWear(rows, defaultChecked(rows)).map((one) => one.id)).toEqual([1]);
  });

  it("keys the shirt and the jacket apart and lets only one of them be ticked", () => {
    const rows = scanRows(
      manifest,
      found({ items: [item({ refs: ["clothing.1"] }), item({ layer: "outer", how: "visual", refs: ["clothing.2"] })] }),
    );
    expect(new Set(rows.map((row) => row.key)).size).toBe(2);
    const jacket = toggledRows(rows, defaultChecked(rows), rows[1].key);
    expect([...jacket]).toEqual([rows[1].key]);
    expect(piecesToWear(rows, jacket).map((one) => one.id)).toEqual([2]);
    const shirt = toggledRows(rows, jacket, rows[0].key);
    expect([...shirt]).toEqual([rows[0].key]);
    expect([...toggledRows(rows, shirt, rows[0].key)]).toEqual([]);
  });

  it("leaves rows in other slots ticked when one is toggled", () => {
    const rows = scanRows(
      manifest,
      found({ items: [item({ refs: ["clothing.1"] }), item({ slot: "hat", tab: "hat", refs: ["clothing.4"] })] }),
    );
    const next = toggledRows(rows, new Set([rows[1].key]), rows[0].key);
    expect([...next].sort()).toEqual(rows.map((row) => row.key).sort());
  });
});

describe("sets and colors", () => {
  it("does not auto-apply a set the dresser has only partly", () => {
    const [row] = scanRows(manifest, found({ items: [item({ slot: "sets", tab: "sets", setPieces: ["clothing.4", "clothing.999", "clothing.998"], refs: ["outfit-set.s"] })] }));
    expect(row.partial).toEqual({ found: 1, total: 3 });
    expect([row.checked, row.sure]).toEqual([false, false]);
  });

  it("gives every color row its own key", () => {
    const rows = scanRows(manifest, found({ colors: [{ target: "hair", hex: "#c03020" }, { target: "hair", hex: "#2030c0" }] }));
    expect(new Set(rows.map((row) => row.key)).size).toBe(2);
  });

  it("counts ticked rows the scan had left unchecked as changes too", () => {
    const rows = scanRows(manifest, found({ items: [item({ how: "visual", sure: false })] }));
    expect(changedCount(rows, new Set([rows[0].key]))).toBe(1);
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
