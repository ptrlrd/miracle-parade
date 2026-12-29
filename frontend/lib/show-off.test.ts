import { describe, expect, it } from "vitest";
import { readManifest, type CharacterManifest } from "./character";
import { filterIndex, readAnimIndex, type AnimIndex } from "./character-actions";
import { dressedSlot, isQuickChange, showOffFor, showOffSeconds } from "./show-off";

function action(id: string, slots: string[], group = "display", duration = 2) {
  return {
    id,
    group,
    order: 10,
    menu: true,
    file: `anim/${id}--0123abcd.glb`,
    loop: true,
    duration,
    handheld: "hide",
    slots,
    official: false,
    names: { eng: id },
    still: null,
  };
}

const INDEX = readAnimIndex({
  version: 2,
  fps: 30,
  idle: "idle",
  handheldIdle: { default: null, pieces: {} },
  groups: ["display"],
  actions: [action("idle", [], "idle"), action("show-hat", ["hat"]), action("show-dress", ["dress"])],
}) as AnimIndex;

const MANIFEST = readManifest({
  body: { file: "b/11.glb" },
  slots: ["hat", "dress", "shoes"].map((id) => ({ id, label: { eng: id } })),
  pieces: Object.fromEntries(
    [["1", "hat"], ["2", "dress"], ["3", "shoes"]].map(([id, slot]) => [
      id,
      { file: `p/${id}.glb`, name: { eng: slot }, slot, hides: [], attach: null },
    ]),
  ),
  sets: [{ slug: "party", name: { eng: "Party" }, pieces: [1, 2, 3] }],
}) as CharacterManifest;

const calm = { index: INDEX, slot: "hat", pose: null, reduced: false, unavailable: new Set<string>() };

describe("what went on", () => {
  it("names the slot of a new piece and the main piece of a set", () => {
    expect(dressedSlot(MANIFEST, { type: "wear", id: 1 })).toBe("hat");
    expect(dressedSlot(MANIFEST, { type: "wearSet", slug: "party", keepFeatures: true })).toBe("dress");
  });

  it("is nothing when a piece comes off, a color changes or history moves", () => {
    expect(dressedSlot(MANIFEST, { type: "takeOff", slot: "hat" })).toBeNull();
    expect(dressedSlot(MANIFEST, { type: "color", key: "skin", value: null })).toBeNull();
    expect(dressedSlot(MANIFEST, { type: "undo" })).toBeNull();
    expect(dressedSlot(MANIFEST, { type: "wear", id: 999 })).toBeNull();
  });
});

describe("when the show-off plays", () => {
  it("plays the clip for the slot while nothing else is going on", () => {
    expect(showOffFor(calm)?.id).toBe("show-hat");
  });

  it("is skipped while the visitor has chosen a pose", () => {
    expect(showOffFor({ ...calm, pose: "wave" })).toBeNull();
  });

  it("is skipped when the visitor asks for reduced motion", () => {
    expect(showOffFor({ ...calm, reduced: true })).toBeNull();
  });

  it("is skipped without a clip for the slot, a loaded index or a working file", () => {
    expect(showOffFor({ ...calm, slot: "shoes" })).toBeNull();
    expect(showOffFor({ ...calm, slot: null })).toBeNull();
    expect(showOffFor({ ...calm, index: null })).toBeNull();
    expect(showOffFor({ ...calm, unavailable: new Set(["show-hat"]) })).toBeNull();
  });

  it("only uses clips the Neighbor may play", () => {
    expect(showOffFor({ ...calm, index: filterIndex(INDEX, ["idle", "show-dress"], { keepIdle: true }) })).toBeNull();
  });

  it("treats another change within a second as quick", () => {
    expect(isQuickChange(null, 5000)).toBe(false);
    expect(isQuickChange(5000, 5999)).toBe(true);
    expect(isQuickChange(5000, 6000)).toBe(false);
  });

  it("plays a clip once, and holds a very short one long enough to see", () => {
    expect(showOffSeconds({ duration: 2 })).toBe(2);
    expect(showOffSeconds({ duration: 0.1667 })).toBeGreaterThanOrEqual(1.4);
    expect(showOffSeconds({ duration: 0.1667 })).toBeLessThan(1.7);
  });
});
