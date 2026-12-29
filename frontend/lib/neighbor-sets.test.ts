import { describe, expect, it } from "vitest";
import { knownPicks, readManifest, resolveOutfit, type CharacterManifest, type Look } from "./character";
import { neighborSets, withNeighborSets } from "./neighbor-sets";
import {
  baseOf,
  cameOff,
  createStudioState,
  matchingSet,
  reduceStudio,
  toggleEvent,
  type StudioState,
  type ToggleTarget,
} from "./studio-state";

const piece = (slot: string, extra: Record<string, unknown> = {}) => ({
  file: `p/${slot}.glb`,
  name: { eng: slot },
  slot,
  hides: [],
  attach: null,
  ...extra,
});

const published = readManifest({
  body: { file: "b/11.glb" },
  slots: ["dress", "top", "bottom", "shoes", "hat"].map((id) => ({ id, label: { eng: id } })),
  pieces: {
    "900001": piece("top", { starter: true }),
    "900002": piece("bottom", { starter: true }),
    "900003": piece("shoes", { starter: true }),
    "100": piece("dress", { blocks: ["top", "bottom"] }),
    "101": piece("top"),
    "102": piece("bottom"),
    "103": piece("shoes"),
    "104": piece("hat"),
    "105": piece("hat"),
  },
  defaults: { top: 900001, bottom: 900002, shoes: 900003 },
}) as CharacterManifest;

const entry = (name: string, pieces: number[]) => ({ name, pieces });
const WIKI = {
  stars: entry("Realm of Stars", [100, 103, 104, 777, 778]),
  lonely: entry("One hat", [105, 779]),
  sporty: entry("Sporty", [101, 102]),
  sneaky: entry("Own clothes", [900001, 900002, 101]),
};
const manna = withNeighborSets(published, WIKI);
const OWN = [900001, 900002, 900003];

const wornIds = (look: Look) => resolveOutfit(manna, look).worn.map((worn) => worn.piece.id);
const arrive = () => createStudioState(manna, null, null);
const tap = (state: StudioState, target: ToggleTarget) =>
  reduceStudio(manna, state, toggleEvent(manna, state.look, target, true)!);
const tapPiece = (state: StudioState, id: number) => tap(state, { kind: "piece", id });
const tapSet = (state: StudioState, slug: string) => tap(state, { kind: "set", slug });

describe("outfit sets for a Neighbor", () => {
  it("keeps sets with two or more wearable pieces, the most complete first", () => {
    expect(neighborSets(published, WIKI).map((set) => [set.slug, set.pieces.length, set.total])).toEqual([
      ["sporty", 2, 2],
      ["stars", 3, 5],
    ]);
  });

  it("puts on only the pieces that fit", () => {
    const dressed = tapSet(arrive(), "stars");
    expect(dressed.look.pieces).toEqual({ dress: 100, shoes: 103, hat: 104 });
    expect(matchingSet(manna, dressed.look)?.slug).toBe("stars");
  });
});

describe("a Neighbor's own clothes", () => {
  it("stay the starting look even though there are sets to pick from", () => {
    expect(baseOf(manna, null)).toEqual({ look: { pieces: {} }, source: { kind: "custom" } });
    expect(wornIds(arrive().look)).toEqual(OWN);
  });

  it("would lose to the first set without the guard", () => {
    expect(baseOf({ ...manna, ownClothes: undefined }, null).look.pieces).not.toEqual({});
  });

  it("come back on reset, and one undo brings the outfit back", () => {
    const dressed = tapSet(arrive(), "stars");
    const reset = reduceStudio(manna, dressed, { type: "reset" });
    expect(wornIds(reset.look)).toEqual(OWN);
    expect(reduceStudio(manna, reset, { type: "undo" }).look).toEqual(dressed.look);
  });
});

describe("tapping again", () => {
  it.each([
    ["dress", 100],
    ["top", 101],
    ["bottom", 102],
    ["shoes", 103],
    ["hat", 104],
  ])("takes the %s off and leaves the Neighbor dressed", (slot, id) => {
    const on = tapPiece(arrive(), id);
    expect(knownPicks(manna, on.look.pieces)).toEqual({ [slot]: id });
    const off = tapPiece(on, id);
    expect(off.look.pieces).toEqual({});
    expect(wornIds(off.look)).toEqual(OWN);
  });

  it("takes a whole set off", () => {
    const off = tapSet(tapSet(arrive(), "stars"), "stars");
    expect(off.look.pieces).toEqual({});
    expect(off.past).toHaveLength(2);
  });

  it("does not add bottoms nobody chose when a top replaces a dress", () => {
    const top = tapPiece(tapPiece(arrive(), 100), 101);
    expect(top.look.pieces).toEqual({ top: 101 });
    expect(wornIds(top.look)).toEqual([101, 900002, 900003]);
  });
});

describe("what came off", () => {
  const off = (state: StudioState, target: ToggleTarget) =>
    cameOff(manna, state, toggleEvent(manna, state.look, target, true)!);

  it("names chosen pieces that another slot pushed out", () => {
    const separates = tapPiece(tapPiece(arrive(), 101), 102);
    expect(off(separates, { kind: "piece", id: 100 })).toEqual([101, 102]);
    expect(off(tapSet(arrive(), "stars"), { kind: "piece", id: 101 })).toEqual([100]);
  });

  it("stays quiet for a swap in the same slot, own clothes and set after set", () => {
    expect(off(tapPiece(arrive(), 104), { kind: "piece", id: 105 })).toEqual([]);
    expect(off(arrive(), { kind: "piece", id: 100 })).toEqual([]);
    expect(off(tapSet(arrive(), "stars"), { kind: "set", slug: "sporty" })).toEqual([]);
  });
});

describe("the player's sets", () => {
  const player = readManifest({
    body: { file: "body.glb" },
    slots: ["hair", "top", "bottom"].map((id) => ({ id, label: { eng: id } })),
    pieces: { "10": piece("hair"), "11": piece("hair"), "40": piece("top"), "50": piece("bottom") },
    defaults: { hair: 10 },
    sets: [{ slug: "full", name: { eng: "Full" }, pieces: [11, 40, 50] }],
  }) as CharacterManifest;

  it("take the clothes off and keep hair and colors", () => {
    const start = createStudioState(player, { pieces: {}, skin: "2" }, null);
    const on = reduceStudio(player, start, { type: "wearSet", slug: "full", keepFeatures: true });
    const event = toggleEvent(player, on.look, { kind: "set", slug: "full" }, true)!;
    expect(event).toEqual({ type: "takeOffSet", slug: "full" });
    expect(reduceStudio(player, on, event).look).toEqual({ pieces: { hair: 11 }, skin: "2" });
  });
});
