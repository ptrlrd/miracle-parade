import { describe, expect, it } from "vitest";
import { readManifest, sameLook, type CharacterManifest } from "./character";
import { memoryKey, recall, remember, type StudioMemory } from "./studio-memory";
import { createStudioState, reduceStudio, revertTo, type StudioEvent, type StudioState } from "./studio-state";

function raw(slot: string) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null };
}

const MANIFEST = readManifest({
  body: { file: "b.glb" },
  slots: ["top", "bottom", "shoes"].map((id) => ({ id, label: { eng: id } })),
  pieces: {
    "900001": { ...raw("top"), starter: true },
    "101": raw("top"),
    "102": raw("top"),
    "103": raw("top"),
    "110": raw("bottom"),
    "120": raw("shoes"),
  },
  defaults: { top: 900001 },
}) as CharacterManifest;

function run(state: StudioState, ...events: StudioEvent[]): StudioState {
  return events.reduce((current, event) => reduceStudio(MANIFEST, current, event), state);
}

const fresh = () => createStudioState(MANIFEST, null, null);

describe("reverting to the last look that was shown", () => {
  it("returns to the shown look and drops the refused change from the history", () => {
    const shown = run(fresh(), { type: "wear", id: 101 });
    const refused = run(shown, { type: "wear", id: 120 });
    expect(refused.past).toHaveLength(2);
    const back = revertTo(MANIFEST, refused, shown.look);
    expect(back.look.pieces).toEqual({ top: 101 });
    expect(back.past).toHaveLength(1);
    expect(back.future).toEqual([]);
    expect(sameLook(MANIFEST, back.look, shown.look)).toBe(true);
  });

  it("drops every change made after the shown look, not only the last", () => {
    const shown = run(fresh(), { type: "wear", id: 101 });
    const many = run(shown, { type: "wear", id: 102 }, { type: "wear", id: 110 }, { type: "wear", id: 120 });
    const back = revertTo(MANIFEST, many, shown.look);
    expect(back.look.pieces).toEqual({ top: 101 });
    expect(back.past).toHaveLength(shown.past.length);
  });

  it("reverts to the starting look when nothing else was shown", () => {
    const start = fresh();
    const refused = run(start, { type: "wear", id: 101 });
    const back = revertTo(MANIFEST, refused, start.look);
    expect(back.look).toEqual(start.look);
    expect(back.past).toEqual([]);
  });

  it("clears redo, since the refused look is no longer ahead of anything", () => {
    const shown = run(fresh(), { type: "wear", id: 101 });
    const undone = run(shown, { type: "wear", id: 102 }, { type: "wear", id: 110 }, { type: "undo" });
    expect(undone.future).toHaveLength(1);
    expect(revertTo(MANIFEST, undone, shown.look).future).toEqual([]);
  });

  it("does nothing when the look on screen is already the shown one", () => {
    const state = run(fresh(), { type: "wear", id: 101 });
    expect(revertTo(MANIFEST, state, state.look)).toBe(state);
  });

  it("falls back to the shown look itself when it is not in the history", () => {
    const state = run(fresh(), { type: "wear", id: 101 });
    const elsewhere = { pieces: { top: 103 } };
    const back = reduceStudio(MANIFEST, state, { type: "revert", look: elsewhere });
    expect(back.look.pieces).toEqual({ top: 103 });
    expect(back.past).toEqual(state.past);
  });
});

describe("keeping each look for the visit", () => {
  it("keys the player and each character apart", () => {
    expect(memoryKey(null)).toBe("you");
    expect(memoryKey("manna")).toBe("manna");
  });

  it("restores an unsaved look, its history and its action on the way back", () => {
    const memory: StudioMemory = new Map();
    const worked = run(fresh(), { type: "wear", id: 101 }, { type: "wear", id: 110 }, { type: "action", id: "wave" });
    remember(memory, "manna", MANIFEST, worked);
    const back = recall(memory, "manna", fresh());
    expect(back.look.pieces).toEqual({ top: 101, bottom: 110 });
    expect(back.past).toHaveLength(2);
    expect(back.action).toBe("wave");
    expect(back.base).toEqual(fresh().base);
  });

  it("keeps one look per key", () => {
    const memory: StudioMemory = new Map();
    remember(memory, "you", MANIFEST, run(fresh(), { type: "wear", id: 101 }));
    remember(memory, "mors", MANIFEST, run(fresh(), { type: "wear", id: 102 }));
    expect(recall(memory, "you", fresh()).look.pieces).toEqual({ top: 101 });
    expect(recall(memory, "mors", fresh()).look.pieces).toEqual({ top: 102 });
    expect(recall(memory, "tika", fresh())).toEqual(fresh());
  });

  it("forgets a look that went back to the start, so nothing stale returns", () => {
    const memory: StudioMemory = new Map();
    remember(memory, "you", MANIFEST, run(fresh(), { type: "wear", id: 101 }));
    remember(memory, "you", MANIFEST, fresh());
    expect(memory.has("you")).toBe(false);
  });
});
