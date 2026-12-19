import { describe, expect, it } from "vitest";
import { readManifest, type CharacterManifest, type Look } from "./character";
import {
  canApply,
  createStudioState,
  HISTORY_LIMIT,
  isDraft,
  isTypingTarget,
  pickRandomSet,
  reduceStudio,
  shortcutOf,
  titleSource,
  type StudioEvent,
  type StudioState,
} from "./studio-state";

function piece(slot: string, extra: Record<string, unknown> = {}) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null, ...extra };
}

const manifest = readManifest({
  body: { file: "body.glb" },
  slots: [
    { id: "hair", label: { eng: "Hair" } },
    { id: "eyes", label: { eng: "Eyes" } },
    { id: "dress", label: { eng: "Dress" } },
    { id: "top", label: { eng: "Top" } },
    { id: "bottom", label: { eng: "Bottom" } },
    { id: "hat", label: { eng: "Hat" } },
  ],
  pieces: {
    "10": piece("hair"),
    "11": piece("hair"),
    "20": piece("eyes"),
    "30": piece("dress", { blocks: ["top", "bottom"] }),
    "31": piece("dress", { blocks: ["top", "bottom"] }),
    "40": piece("top"),
    "41": piece("top"),
    "50": piece("bottom"),
    "60": piece("hat"),
  },
  sets: [
    { slug: "gown", name: { eng: "Gown" }, pieces: [30, 60] },
    { slug: "casual", name: { eng: "Casual" }, pieces: [41, 50] },
    { slug: "plain", name: { eng: "Plain" }, pieces: [31] },
  ],
  defaults: { hair: 10, eyes: 20 },
  hairColors: [{ id: "1", name: { eng: "Black" }, color: `#${"222222"}` }],
}) as CharacterManifest;

const run = (state: StudioState, ...events: StudioEvent[]) =>
  events.reduce((next, event) => reduceStudio(manifest, next, event), state);

const fresh = () => createStudioState(manifest, null, null);

describe("the starting look", () => {
  it("opens on the featured set when nothing is saved and no starter pieces exist", () => {
    const state = fresh();
    expect(state.look).toEqual({ pieces: { dress: 30, hat: 60 } });
    expect(state.source).toEqual({ kind: "set", slug: "gown" });
    expect(isDraft(manifest, state)).toBe(false);
  });

  it("opens on the saved character when there is one", () => {
    const saved: Look = { pieces: { hair: 11, top: 40 }, hair_color: "1" };
    const state = createStudioState(manifest, saved, null);
    expect(state.base).toEqual(saved);
    expect(state.look).toEqual(saved);
    expect(titleSource(manifest, state)).toEqual({ kind: "custom" });
  });

  it("layers a legacy link over the saved character and a full link over defaults", () => {
    const saved: Look = { pieces: { hair: 11 } };
    const legacy = createStudioState(manifest, saved, {
      ids: [40],
      colors: {},
      full: false,
      present: true,
      pose: "wave",
    });
    expect(legacy.look.pieces).toEqual({ hair: 11, top: 40 });
    expect(legacy.action).toBe("wave");
    expect(isDraft(manifest, legacy)).toBe(true);
    const full = createStudioState(manifest, saved, {
      ids: [40],
      colors: {},
      full: true,
      present: true,
      pose: null,
    });
    expect(full.look.pieces).toEqual({ top: 40 });
  });
});

describe("changes and history", () => {
  it("undoes and redoes look changes but not actions", () => {
    const worn = run(fresh(), { type: "wear", id: 40 }, { type: "action", id: "wave" });
    expect(worn.look.pieces).toEqual({ hat: 60, top: 40, bottom: 50 });
    expect(worn.past).toHaveLength(1);
    const undone = run(worn, { type: "undo" });
    expect(undone.look.pieces).toEqual({ dress: 30, hat: 60 });
    expect(undone.action).toBe("wave");
    expect(titleSource(manifest, undone)).toEqual({ kind: "set", slug: "gown" });
    const redone = run(undone, { type: "redo" });
    expect(redone.look.pieces).toEqual({ hat: 60, top: 40, bottom: 50 });
    expect(run(redone, { type: "redo" })).toBe(redone);
  });

  it("drops the redo list on a new change and caps history", () => {
    let state = run(fresh(), { type: "wear", id: 40 }, { type: "undo" }, { type: "wear", id: 41 });
    expect(state.future).toEqual([]);
    for (let at = 0; at < HISTORY_LIMIT + 10; at++) {
      state = run(state, { type: "wear", id: at % 2 ? 40 : 41 });
    }
    expect(state.past).toHaveLength(HISTORY_LIMIT);
  });

  it("records nothing when a change leaves the look as it was", () => {
    const state = run(fresh(), { type: "wear", id: 30 });
    expect(state.past).toHaveLength(0);
  });

  it("restores the half a dress displaced", () => {
    const state = run(
      fresh(),
      { type: "wearSet", slug: "casual", keepFeatures: true },
      { type: "wear", id: 31 },
      { type: "wear", id: 40 },
    );
    expect(state.look.pieces).toEqual({ top: 40, bottom: 50 });
  });

  it("adds the other half when a top or bottom replaces a one-piece", () => {
    expect(run(fresh(), { type: "wear", id: 50 }).look.pieces).toEqual({ hat: 60, bottom: 50, top: 41 });
    expect(run(fresh(), { type: "wearSet", slug: "plain", keepFeatures: true }, { type: "wear", id: 41 }).look.pieces).toEqual({
      top: 41,
      bottom: 50,
    });
  });

  it("leaves a deliberately bare half alone", () => {
    const state = run(
      fresh(),
      { type: "wearSet", slug: "casual", keepFeatures: true },
      { type: "takeOff", slot: "bottom" },
      { type: "wear", id: 40 },
    );
    expect(state.look.pieces).toEqual({ top: 40 });
  });

  it("takes a piece off", () => {
    expect(run(fresh(), { type: "takeOff", slot: "hat" }).look.pieces).toEqual({ dress: 30 });
  });

  it("paints colors and goes back to the own color", () => {
    const painted = run(fresh(), { type: "color", key: "hair_color", value: "1" });
    expect(painted.look.hair_color).toBe("1");
    expect(run(painted, { type: "color", key: "hair_color", value: null }).look.hair_color).toBe("0");
  });
});

describe("sets", () => {
  it("keeps or drops the visitor's features", () => {
    const styled = run(fresh(), { type: "wear", id: 11 }, { type: "color", key: "hair_color", value: "1" });
    const kept = run(styled, { type: "wearSet", slug: "casual", keepFeatures: true });
    expect(kept.look).toEqual({ pieces: { hair: 11, top: 41, bottom: 50 }, hair_color: "1" });
    expect(titleSource(manifest, kept)).toEqual({ kind: "set", slug: "casual" });
    const dropped = run(styled, { type: "wearSet", slug: "casual", keepFeatures: false });
    expect(dropped.look).toEqual({ pieces: { top: 41, bottom: 50 } });
  });

  it("picks a different random set from a seed", () => {
    const state = fresh();
    expect(pickRandomSet(manifest, state.look, 0)?.slug).toBe("casual");
    expect(pickRandomSet(manifest, state.look, 0.99)?.slug).toBe("plain");
    const shuffled = run(state, { type: "random", seed: 0.5 });
    expect(titleSource(manifest, shuffled)).toEqual({ kind: "set", slug: "plain" });
    expect(shuffled.past).toHaveLength(1);
  });

  it("names a custom look once it no longer matches its set", () => {
    const state = run(fresh(), { type: "wear", id: 11 }, { type: "takeOff", slot: "hat" });
    expect(titleSource(manifest, state)).toEqual({ kind: "custom" });
  });
});

describe("base, discard and apply", () => {
  it("discards back to the base and applies the look as the new base", () => {
    const changed = run(fresh(), { type: "wear", id: 41 });
    expect(isDraft(manifest, changed)).toBe(true);
    expect(isDraft(manifest, run(changed, { type: "discard" }))).toBe(false);
    const applied = run(changed, { type: "applied" });
    expect(isDraft(manifest, applied)).toBe(false);
    expect(applied.base).toEqual(changed.look);
    expect(isDraft(manifest, run(applied, { type: "reset" }))).toBe(false);
  });

  it("follows a new base when the look was not changed and keeps a draft otherwise", () => {
    const newBase: Look = { pieces: { top: 40 } };
    const followed = run(fresh(), { type: "rebase", base: newBase, source: { kind: "custom" } });
    expect(followed.look).toEqual(newBase);
    const drafted = run(fresh(), { type: "wear", id: 41 }, { type: "rebase", base: newBase, source: { kind: "custom" } });
    expect(drafted.look.pieces).toEqual({ hat: 60, top: 41, bottom: 50 });
    expect(drafted.base).toEqual(newBase);
  });

  it("enables apply only when the look differs from the saved character", () => {
    const look: Look = { pieces: { top: 40 } };
    expect(canApply(manifest, look, null)).toBe(true);
    expect(canApply(manifest, look, { pieces: { top: 40 } })).toBe(false);
    expect(canApply(manifest, look, { pieces: { top: 41 } })).toBe(true);
  });

  it("keeps a saved look's name while it is unchanged", () => {
    const look: Look = { pieces: { top: 41 } };
    const loaded = run(fresh(), { type: "load", look, source: { kind: "saved", id: "a" } });
    expect(titleSource(manifest, loaded, [{ id: "a", look }])).toEqual({ kind: "saved", id: "a" });
    const changed = run(loaded, { type: "wear", id: 50 });
    expect(titleSource(manifest, changed, [{ id: "a", look }])).toEqual({ kind: "set", slug: "casual" });
  });
});

describe("keyboard shortcuts", () => {
  const key = (k: string, mods: Partial<Record<"ctrlKey" | "metaKey" | "shiftKey" | "altKey", boolean>> = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  });

  it("maps undo and redo on both platforms", () => {
    expect(shortcutOf(key("z", { ctrlKey: true }))).toBe("undo");
    expect(shortcutOf(key("z", { metaKey: true }))).toBe("undo");
    expect(shortcutOf(key("Z", { ctrlKey: true, shiftKey: true }))).toBe("redo");
    expect(shortcutOf(key("y", { ctrlKey: true }))).toBe("redo");
    expect(shortcutOf(key("z"))).toBeNull();
    expect(shortcutOf(key("z", { ctrlKey: true, altKey: true }))).toBeNull();
  });

  it("ignores typing targets", () => {
    const inside = { closest: (selector: string) => (selector.includes("input") ? {} : null) };
    expect(isTypingTarget(inside as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ closest: () => null } as unknown as EventTarget)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
