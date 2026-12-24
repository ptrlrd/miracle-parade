import { describe, expect, it } from "vitest";
import {
  parseStoredPortrait,
  portraitKey,
  portraitRef,
  readNeighborPortrait,
  serializeStoredPortrait,
} from "./passport-neighbor";

const LOOK = { pieces: { top: 60372 }, hair_color: "4" };
const VIEW = { turn: 1.05, tilt: 1.4, zoom: 0.7, x: 0.02, y: -0.1, z: 0 };
const PORTRAIT = { who: "mobai", look: LOOK, pose: "wave", view: null, at: null };

describe("a neighbor portrait", () => {
  it("round trips through the browser's storage", () => {
    const raw = serializeStoredPortrait({ ...PORTRAIT, on: true });
    expect(parseStoredPortrait(raw)).toEqual({ ...PORTRAIT, on: true });
    expect(parseStoredPortrait(serializeStoredPortrait({ ...PORTRAIT, on: false }))?.on).toBe(false);
  });

  it("is dropped when the stored text is damaged or from another version", () => {
    expect(parseStoredPortrait(null)).toBeNull();
    expect(parseStoredPortrait("{")).toBeNull();
    expect(parseStoredPortrait(JSON.stringify({ v: 2, ...PORTRAIT }))).toBeNull();
    expect(parseStoredPortrait(JSON.stringify({ v: 1, ...PORTRAIT, who: "nobody" }))).toBeNull();
    expect(parseStoredPortrait(JSON.stringify({ v: 1, ...PORTRAIT, look: "naked" }))).toBeNull();
  });

  it("only knows the neighbors that can be dressed", () => {
    expect(readNeighborPortrait(PORTRAIT)).toEqual(PORTRAIT);
    expect(readNeighborPortrait({ ...PORTRAIT, who: "yuzu" })).toBeNull();
    expect(readNeighborPortrait({ ...PORTRAIT, pose: "bad pose!" })?.pose).toBeNull();
    expect(readNeighborPortrait({ who: "isaki", look: { pieces: {} } })).toEqual({
      who: "isaki",
      look: { pieces: {} },
      pose: null,
      view: null,
      at: null,
    });
  });

  it("points at the neighbor page entry", () => {
    expect(portraitRef("mobai")).toBe("neighbor.1007");
    expect(portraitRef("nobody")).toBeNull();
  });
});

describe("which picture the visitor's card is drawn from", () => {
  const OWN = { pieces: { top: 7 } };
  const STORED = { ...PORTRAIT, on: true };

  it("prefers the neighbor while it is switched on", () => {
    expect(portraitKey(STORED, OWN)).toBe(`n|mobai|wave|||${JSON.stringify(LOOK)}`);
    expect(portraitKey(STORED, null)).toBe(portraitKey(STORED, OWN));
  });

  it("falls back to the visitor's own character, then to nothing", () => {
    expect(portraitKey({ ...STORED, on: false }, OWN)).toBe(JSON.stringify(OWN));
    expect(portraitKey(null, OWN)).toBe(JSON.stringify(OWN));
    expect(portraitKey({ ...STORED, on: false }, null)).toBe("");
    expect(portraitKey(null, null)).toBe("");
  });

  it("changes whenever who, the outfit or the pose changes, so a saved picture never outlives them", () => {
    const keys = new Set([
      portraitKey(STORED, null),
      portraitKey({ ...STORED, who: "isaki" }, null),
      portraitKey({ ...STORED, pose: null }, null),
      portraitKey({ ...STORED, look: { pieces: { hat: 60318, top: 1 } } }, null),
    ]);
    expect(keys.size).toBe(4);
  });
});

describe("the camera and moment kept with a neighbor", () => {
  const LOOK_ONLY = { who: "mobai", look: LOOK, pose: "wave" };

  it("round trips a view and a frozen moment through storage", () => {
    const raw = serializeStoredPortrait({ ...PORTRAIT, view: VIEW, at: 1.25, on: true });
    expect(parseStoredPortrait(raw)).toMatchObject({ view: VIEW, at: 1.25 });
  });

  it("accepts entries saved before a view existed and falls back to the default", () => {
    const old = JSON.stringify({ v: 1, ...LOOK_ONLY, on: true });
    expect(parseStoredPortrait(old)).toMatchObject({ who: "mobai", view: null, at: null });
  });

  it("drops a broken or out of range view and moment but keeps the neighbor", () => {
    for (const view of [{ ...VIEW, zoom: 0 }, { ...VIEW, tilt: 4 }, { ...VIEW, x: "1" }, "front", [], { turn: 1 }]) {
      expect(readNeighborPortrait({ ...LOOK_ONLY, view })).toMatchObject({ who: "mobai", view: null });
    }
    for (const at of [-1, 601, Number.NaN, "2", null]) {
      expect(readNeighborPortrait({ ...LOOK_ONLY, at })).toMatchObject({ who: "mobai", at: null });
    }
  });

  it("changes the picture key with the view and the moment", () => {
    const base = { ...PORTRAIT, on: true };
    const keys = new Set([
      portraitKey(base, null),
      portraitKey({ ...base, view: VIEW }, null),
      portraitKey({ ...base, view: { ...VIEW, turn: 2 } }, null),
      portraitKey({ ...base, view: VIEW, at: 1 }, null),
      portraitKey({ ...base, view: VIEW, at: 2 }, null),
    ]);
    expect(keys.size).toBe(5);
  });
});
